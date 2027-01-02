import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FileText,
  FileUp,
  FlaskConical,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  AiExtractionError,
  extractRecipesWithAi,
} from '../lib/aiRecipeExtractor';
import { normalizeSearchText } from '../lib/ingredients';
import { formatNumberDisplay, getIngredientDisplayName } from '../lib/nutrition';
import { extractTextFromPdfFile } from '../lib/pdfExtractor';
import {
  compressImageFileToJpeg,
  getPdfPageCount,
  parsePageRangeInput,
  renderPdfPagesToJpeg,
} from '../lib/pdfPageRenderer';
import {
  RECIPE_CATEGORIES,
  RECIPE_STATUSES,
  normalizeRecipeRow,
  persistRecipeWithFallback,
} from '../lib/recipeOrganization';
import {
  parseRecipesFromText,
  type ParsedIngredientDraft,
  type ParsedRecipeDraft,
} from '../lib/recipePdfParser';
import { supabase } from '../lib/supabase';
import type {
  CustomIngredient,
  Recipe,
  RecipeCategory,
  RecipeInsert,
  RecipeStatus,
  UnifiedIngredient,
} from '../types/database';
import { CustomIngredientModal } from './CustomIngredientModal';
import { UnifiedIngredientSearch } from './UnifiedIngredientSearch';

type ImporterStage = 'upload' | 'review' | 'done';
type ExtractionEngine = 'local' | 'ai';
type InputTab = 'pdf' | 'photos' | 'paste';

interface BulkPdfImporterProps {
  userId: string;
  allIngredients: UnifiedIngredient[];
  defaultStatus?: RecipeStatus;
  onBack: () => void;
  onImported: (imported: Array<{ recipe: Recipe; ingredientCount: number }>) => void;
  onGoToLab: () => void;
  onGoToRecipes: () => void;
  onCustomIngredientCreated: (
    saved: CustomIngredient,
    unified: UnifiedIngredient
  ) => void;
}

/**
 * Hybrid All-Terrain Bulk Recipe Importer (Block F):
 * - Local Mode (Free): Instant client-side extraction via lazy-loaded `pdfjs-dist` + local parser.
 * - AI Mode (Gemini 2.5 Flash): Multimodal extraction via authenticated Supabase Edge Function
 *   supporting complex PDF layouts, scanned PDFs, and recipe photos/screenshots, with a smart
 *   page-range selector to save quota and skip covers/indexes.
 * - Always keeps TCA/Pantry catalog matching & nutrition math 100% deterministic.
 */
export function BulkPdfImporter({
  userId,
  allIngredients,
  defaultStatus = 'to_try',
  onBack,
  onImported,
  onGoToLab,
  onGoToRecipes,
  onCustomIngredientCreated,
}: BulkPdfImporterProps) {
  const { language, t } = useLanguage();

  const [stage, setStage] = useState<ImporterStage>('upload');
  const [engine, setEngine] = useState<ExtractionEngine>('local');
  const [inputTab, setInputTab] = useState<InputTab>('pdf');
  const [dragActive, setDragActive] = useState(false);

  // Selected PDF + Page Range staging (before extraction starts)
  const [selectedPdfFile, setSelectedPdfFile] = useState<File | null>(null);
  const [selectedPdfPageCount, setSelectedPdfPageCount] = useState<number | null>(null);
  const [pageRangeInput, setPageRangeInput] = useState('');

  // Selected Photo files (AI mode)
  const [selectedPhotos, setSelectedPhotos] = useState<File[]>([]);

  // Extraction progress state
  const [extracting, setExtracting] = useState(false);
  const [progressPhase, setProgressPhase] = useState<'local' | 'render' | 'ai'>('local');
  const [extractProgress, setExtractProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [sourceFileName, setSourceFileName] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [scannedWarning, setScannedWarning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showFallbackToLocal, setShowFallbackToLocal] = useState(false);

  // Review staging state
  const [drafts, setDrafts] = useState<ParsedRecipeDraft[]>([]);
  const [expandedDraftIds, setExpandedDraftIds] = useState<Set<string>>(() => new Set());
  const [batchStatus, setBatchStatus] = useState<RecipeStatus>(defaultStatus);
  const [batchOriginTag, setBatchOriginTag] = useState('');

  // Inline ingredient picker state (`draftId:ingId`)
  const [pickingTarget, setPickingTarget] = useState<{
    draftId: string;
    ingId: string;
  } | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');

  // Quick-add supplier ingredient modal state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddSeed, setQuickAddSeed] = useState('');
  const [quickAddContext, setQuickAddContext] = useState<{
    draftId: string;
    ingId?: string;
  } | null>(null);

  // Batch save state
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [importedSummary, setImportedSummary] = useState<{
    recipeCount: number;
    ingredientCount: number;
    migrationNotice: string | null;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const extractAbortRef = useRef<AbortController | null>(null);
  const cancelImportRef = useRef(false);

  const pageRangeState = useMemo(() => {
    if (!selectedPdfPageCount) return { pages: [] as number[], isValid: true };
    return parsePageRangeInput(pageRangeInput, selectedPdfPageCount);
  }, [pageRangeInput, selectedPdfPageCount]);

  const selectedDrafts = useMemo(
    () => drafts.filter((d) => d.selected && d.title.trim().length > 0),
    [drafts]
  );

  const pickerResults = useMemo(() => {
    if (!pickingTarget) return [];
    const q = normalizeSearchText(pickerQuery);
    if (!q) return allIngredients.slice(0, 12);
    return allIngredients
      .filter((item) => {
        const es = normalizeSearchText(item.nombre_es);
        const en = item.nombre_en ? normalizeSearchText(item.nombre_en) : '';
        const brand = item.marca_proveedor
          ? normalizeSearchText(item.marca_proveedor)
          : '';
        const code = item.codigo_inn !== null ? String(item.codigo_inn) : '';
        return es.includes(q) || en.includes(q) || brand.includes(q) || code.includes(q);
      })
      .slice(0, 18);
  }, [pickingTarget, pickerQuery, allIngredients]);

  function handleSwitchEngine(nextEngine: ExtractionEngine) {
    setEngine(nextEngine);
    setErrorMessage(null);
    setShowFallbackToLocal(false);
    setScannedWarning(false);

    if (nextEngine === 'ai' && inputTab === 'paste') {
      setInputTab('pdf');
    } else if (nextEngine === 'local' && inputTab === 'photos') {
      setInputTab('pdf');
    }
  }

  function transitionToReview(parsed: ParsedRecipeDraft[]) {
    if (parsed.length === 0) {
      setErrorMessage(t.pdfImport.noRecipesDetected);
      return;
    }
    setErrorMessage(null);
    setShowFallbackToLocal(false);
    setDrafts(parsed);
    setExpandedDraftIds(new Set([parsed[0].localId]));
    setStage('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSelectPdfFile(file: File) {
    setErrorMessage(null);
    setScannedWarning(false);
    setShowFallbackToLocal(false);
    setSelectedPdfFile(file);
    setSourceFileName(file.name);
    setPageRangeInput('');

    try {
      const count = await getPdfPageCount(file);
      setSelectedPdfPageCount(count);
    } catch (err) {
      setSelectedPdfFile(null);
      setSelectedPdfPageCount(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'Error reading PDF metadata'
      );
    }
  }

  function handlePdfInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      void handleSelectPdfFile(file);
    }
    event.target.value = '';
  }

  function handlePhotosInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).filter((f) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
    );
    if (files.length > 0) {
      setErrorMessage(null);
      setShowFallbackToLocal(false);
      setSelectedPhotos((prev) => [...prev, ...files].slice(0, 12));
    }
    event.target.value = '';
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length === 0) return;

    if (inputTab === 'photos') {
      const imgs = files.filter((f) =>
        ['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
      );
      if (imgs.length > 0) {
        setSelectedPhotos((prev) => [...prev, ...imgs].slice(0, 12));
      }
      return;
    }

    const pdf = files.find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdf) {
      void handleSelectPdfFile(pdf);
    }
  }

  async function handleStartPdfExtraction(engineOverride?: ExtractionEngine) {
    if (!selectedPdfFile || !pageRangeState.isValid || pageRangeState.pages.length === 0) {
      return;
    }

    const activeEngine = engineOverride ?? engine;

    extractAbortRef.current?.abort();
    const controller = new AbortController();
    extractAbortRef.current = controller;

    setErrorMessage(null);
    setScannedWarning(false);
    setShowFallbackToLocal(false);
    setExtracting(true);
    setSourceFileName(selectedPdfFile.name);

    try {
      if (activeEngine === 'local') {
        setProgressPhase('local');
        setExtractProgress({ current: 1, total: pageRangeState.pages.length });

        const extracted = await extractTextFromPdfFile(
          selectedPdfFile,
          (current, total) => setExtractProgress({ current, total }),
          controller.signal,
          pageRangeState.pages
        );

        if (controller.signal.aborted) return;

        if (extracted.likelyScanned) {
          setScannedWarning(true);
          return;
        }

        const parsed = parseRecipesFromText(extracted.text, allIngredients);
        if (parsed.length === 0) {
          setPastedText(extracted.text);
          setErrorMessage(t.pdfImport.noRecipesDetected);
        } else {
          transitionToReview(parsed);
        }
      } else {
        // AI Mode: render selected PDF pages to lightweight JPEGs, then invoke Edge Function
        setProgressPhase('render');
        setExtractProgress({ current: 1, total: pageRangeState.pages.length });

        const renderedPages = await renderPdfPagesToJpeg(
          selectedPdfFile,
          pageRangeState.pages,
          (current, total) => setExtractProgress({ current, total }),
          controller.signal
        );

        if (controller.signal.aborted) return;

        setProgressPhase('ai');
        setExtractProgress({ current: 1, total: renderedPages.length });

        const draftsFromAi = await extractRecipesWithAi({
          pages: renderedPages,
          catalog: allIngredients,
          language,
          onProgress: (current, total) => setExtractProgress({ current, total }),
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;
        transitionToReview(draftsFromAi);
      }
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof AiExtractionError && err.code === 'ABORTED')
      ) {
        return;
      }

      if (err instanceof AiExtractionError) {
        if (err.code === 'AI_NOT_CONFIGURED') {
          setErrorMessage(t.pdfImport.aiNotConfiguredError);
          setShowFallbackToLocal(true);
        } else if (err.code === 'FUNCTION_UNAVAILABLE') {
          setErrorMessage(t.pdfImport.aiFunctionMissingError);
          setShowFallbackToLocal(true);
        } else if (err.code === 'AI_RATE_LIMITED') {
          setErrorMessage(t.pdfImport.aiRateLimitedError);
        } else {
          setErrorMessage(err.message);
        }
        return;
      }

      setErrorMessage(err instanceof Error ? err.message : 'Error reading PDF file');
    } finally {
      if (extractAbortRef.current === controller) {
        extractAbortRef.current = null;
      }
      setExtracting(false);
      setExtractProgress(null);
    }
  }

  async function handleStartPhotosExtraction() {
    if (selectedPhotos.length === 0) return;

    extractAbortRef.current?.abort();
    const controller = new AbortController();
    extractAbortRef.current = controller;

    setErrorMessage(null);
    setShowFallbackToLocal(false);
    setExtracting(true);
    setSourceFileName(
      selectedPhotos.length === 1
        ? selectedPhotos[0].name
        : `${selectedPhotos.length} fotos`
    );

    try {
      setProgressPhase('render');
      setExtractProgress({ current: 1, total: selectedPhotos.length });

      const compressed = [];
      for (let i = 0; i < selectedPhotos.length; i++) {
        if (controller.signal.aborted) return;
        setExtractProgress({ current: i + 1, total: selectedPhotos.length });
        compressed.push(await compressImageFileToJpeg(selectedPhotos[i], i + 1));
      }

      setProgressPhase('ai');
      setExtractProgress({ current: 1, total: compressed.length });

      const draftsFromAi = await extractRecipesWithAi({
        pages: compressed,
        catalog: allIngredients,
        language,
        onProgress: (current, total) => setExtractProgress({ current, total }),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      transitionToReview(draftsFromAi);
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof AiExtractionError && err.code === 'ABORTED')
      ) {
        return;
      }

      if (err instanceof AiExtractionError) {
        if (err.code === 'AI_NOT_CONFIGURED') {
          setErrorMessage(t.pdfImport.aiNotConfiguredError);
        } else if (err.code === 'FUNCTION_UNAVAILABLE') {
          setErrorMessage(t.pdfImport.aiFunctionMissingError);
        } else if (err.code === 'AI_RATE_LIMITED') {
          setErrorMessage(t.pdfImport.aiRateLimitedError);
        } else {
          setErrorMessage(err.message);
        }
        return;
      }

      setErrorMessage(err instanceof Error ? err.message : 'Error reading photos');
    } finally {
      if (extractAbortRef.current === controller) {
        extractAbortRef.current = null;
      }
      setExtracting(false);
      setExtractProgress(null);
    }
  }

  function handleCancelExtraction() {
    extractAbortRef.current?.abort();
    extractAbortRef.current = null;
    setExtracting(false);
    setExtractProgress(null);
  }

  function handleAnalyzePastedText() {
    setErrorMessage(null);
    setScannedWarning(false);
    setSourceFileName(null);
    const parsed = parseRecipesFromText(pastedText, allIngredients);
    transitionToReview(parsed);
  }

  function toggleExpanded(draftId: string) {
    setExpandedDraftIds((prev) => {
      const next = new Set(prev);
      if (next.has(draftId)) next.delete(draftId);
      else next.add(draftId);
      return next;
    });
  }

  function updateDraft(
    draftId: string,
    updater: (draft: ParsedRecipeDraft) => ParsedRecipeDraft
  ) {
    setDrafts((prev) => prev.map((d) => (d.localId === draftId ? updater(d) : d)));
  }

  function updateIngredient(
    draftId: string,
    ingId: string,
    updater: (ing: ParsedIngredientDraft) => ParsedIngredientDraft
  ) {
    updateDraft(draftId, (draft) => ({
      ...draft,
      ingredients: draft.ingredients.map((ing) =>
        ing.localId === ingId ? updater(ing) : ing
      ),
    }));
  }

  function removeIngredient(draftId: string, ingId: string) {
    updateDraft(draftId, (draft) => ({
      ...draft,
      ingredients: draft.ingredients.filter((ing) => ing.localId !== ingId),
    }));
  }

  function addExtraIngredient(draftId: string, ingredient: UnifiedIngredient) {
    updateDraft(draftId, (draft) => ({
      ...draft,
      ingredients: [
        ...draft.ingredients,
        {
          localId: `extra-${ingredient.id}-${Date.now()}`,
          rawLine: getIngredientDisplayName(ingredient, language),
          extractedName: getIngredientDisplayName(ingredient, language),
          cantidad_g: 100,
          originalMeasureNote: null,
          needsGramReview: false,
          matchedIngredient: ingredient,
          confidence: 'high',
        },
      ],
    }));
  }

  async function handleBatchImport() {
    if (!supabase || selectedDrafts.length === 0) return;

    cancelImportRef.current = false;
    setImporting(true);
    setErrorMessage(null);
    setImportProgress({ current: 0, total: selectedDrafts.length });

    const createdResults: Array<{ recipe: Recipe; ingredientCount: number }> = [];
    let totalIngredientsSaved = 0;
    let sawMissingTemp = false;
    let sawMissingOrg = false;
    let wasCancelled = false;

    try {
      for (let idx = 0; idx < selectedDrafts.length; idx++) {
        if (cancelImportRef.current) {
          wasCancelled = true;
          break;
        }
        const draft = selectedDrafts[idx];
        setImportProgress({ current: idx + 1, total: selectedDrafts.length });

        const validLines = draft.ingredients.filter(
          (line) =>
            line.matchedIngredient !== null &&
            Number.isFinite(line.cantidad_g) &&
            line.cantidad_g > 0
        );

        const rawWeightG = validLines.reduce((sum, line) => sum + line.cantidad_g, 0);

        const payload: RecipeInsert = {
          user_id: userId,
          nombre: draft.title.trim(),
          descripcion: draft.description.trim() || null,
          categoria: draft.categoria,
          estado: batchStatus,
          parent_recipe_id: null,
          etiqueta_version: batchOriginTag.trim() || null,
          notas_variacion: null,
          peso_crudo_total_g: rawWeightG,
          peso_horneado_final_g: null,
          temp_horno_c: draft.tempHornoC,
          nombre_porcion: language === 'es' ? '1 porción' : '1 serving',
          peso_porcion_g: 100,
          formato_etiqueta: 'covenin',
        };

        const { data, error, missingTempColumn, missingOrgColumns } =
          await persistRecipeWithFallback(payload, async (nextPayload) =>
            supabase!.from('recipes').insert(nextPayload).select('*').single()
          );

        if (error) throw error;
        if (missingTempColumn) sawMissingTemp = true;
        if (missingOrgColumns) sawMissingOrg = true;

        const savedRecipe = normalizeRecipeRow((data ?? {}) as Partial<Recipe>);

        if (validLines.length > 0) {
          const rows = validLines.map((line) => ({
            recipe_id: savedRecipe.id,
            user_id: userId,
            source_type: line.matchedIngredient!.source_type,
            ingredient_id: line.matchedIngredient!.id,
            cantidad_g: line.cantidad_g,
          }));

          const { error: ingErr } = await supabase
            .from('recipe_ingredients')
            .insert(rows);

          if (ingErr) throw ingErr;
          totalIngredientsSaved += rows.length;
        }

        createdResults.push({
          recipe: savedRecipe,
          ingredientCount: validLines.length,
        });
      }

      const notices: string[] = [];
      if (wasCancelled) notices.push(t.pdfImport.cancelledNotice);
      if (sawMissingTemp) notices.push(t.temperature.migrationPendingNotice);
      if (sawMissingOrg) notices.push(t.organization.migrationPendingNotice);

      if (createdResults.length > 0) {
        onImported(createdResults);
        setImportedSummary({
          recipeCount: createdResults.length,
          ingredientCount: totalIngredientsSaved,
          migrationNotice: notices.length > 0 ? notices.join(' ') : null,
        });
        setStage('done');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (wasCancelled) {
        setErrorMessage(t.pdfImport.cancelledNotice);
      }
    } catch (err) {
      if (createdResults.length > 0) {
        onImported(createdResults);
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Error importing recipes'
      );
    } finally {
      cancelImportRef.current = false;
      setImporting(false);
      setImportProgress(null);
    }
  }

  function handleCancelAll() {
    extractAbortRef.current?.abort();
    cancelImportRef.current = true;
    onBack();
  }

  function resetToUpload() {
    setStage('upload');
    setDrafts([]);
    setExpandedDraftIds(new Set());
    setPickingTarget(null);
    setErrorMessage(null);
    setShowFallbackToLocal(false);
    setScannedWarning(false);
    setImportedSummary(null);
  }

  const progressLabel =
    progressPhase === 'render'
      ? t.pdfImport.renderingProgress
      : progressPhase === 'ai'
        ? t.pdfImport.aiExtractingProgress
        : t.pdfImport.extractingProgress;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={handleCancelAll}
            className="mb-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-2 py-1 text-sm font-semibold text-[#52606D] transition-colors hover:bg-white/80 hover:text-[#1B4332] lg:hidden cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#2D6A4F]" />
            <span>{t.common.back}</span>
          </button>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
            {t.pdfImport.title}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#52606D]">
            {t.pdfImport.subtitle}
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#E7F0EA] px-3.5 py-1.5 text-xs font-semibold text-[#1B4332]">
          {engine === 'ai' ? (
            <Sparkles className="h-3.5 w-3.5 text-[#2D6A4F]" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 text-[#2D6A4F]" />
          )}
          <span>
            {engine === 'ai' ? t.pdfImport.engineAiTitle : t.pdfImport.privacyBadge}
          </span>
        </span>
      </div>

      {/* Global error banner (+ optional 1-click fallback to Local Mode) */}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
          {showFallbackToLocal && selectedPdfFile && (
            <button
              type="button"
              onClick={() => {
                handleSwitchEngine('local');
                void handleStartPdfExtraction('local');
              }}
              className="shrink-0 rounded-full bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer"
            >
              {t.pdfImport.switchToLocalButton}
            </button>
          )}
        </div>
      )}

      {/* ==================== STAGE 1: ENGINE + UPLOAD ==================== */}
      {stage === 'upload' && (
        <div className="space-y-5">
          {/* Hybrid Engine Mode Selector (Local Free vs AI Gemini Flash) */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={extracting}
              onClick={() => handleSwitchEngine('local')}
              aria-pressed={engine === 'local'}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all cursor-pointer disabled:opacity-60 ${
                engine === 'local'
                  ? 'border-[#1B4332] bg-[#E7F0EA]/65 shadow-xs'
                  : 'border-[#E3E8E2] bg-white hover:border-[#2D6A4F]/50'
              }`}
            >
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  engine === 'local'
                    ? 'bg-[#1B4332] text-white'
                    : 'bg-[#F3F5F1] text-[#2D6A4F]'
                }`}
              >
                <Cpu className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#1F2933]">
                  {t.pdfImport.engineLocalTitle}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#52606D]">
                  {t.pdfImport.engineLocalDesc}
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={extracting}
              onClick={() => handleSwitchEngine('ai')}
              aria-pressed={engine === 'ai'}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all cursor-pointer disabled:opacity-60 ${
                engine === 'ai'
                  ? 'border-[#1B4332] bg-[#E7F0EA]/65 shadow-xs'
                  : 'border-[#E3E8E2] bg-white hover:border-[#2D6A4F]/50'
              }`}
            >
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  engine === 'ai'
                    ? 'bg-[#1B4332] text-white'
                    : 'bg-[#F3F5F1] text-[#2D6A4F]'
                }`}
              >
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#1F2933]">
                  {t.pdfImport.engineAiTitle}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#52606D]">
                  {t.pdfImport.engineAiDesc}
                </p>
              </div>
            </button>
          </div>

          <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            {/* Input method segmented pill */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                className="inline-flex items-center rounded-full border border-[#DCE5DF] bg-[#F3F5F1] p-1"
              >
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => {
                    setInputTab('pdf');
                    setErrorMessage(null);
                  }}
                  aria-pressed={inputTab === 'pdf'}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
                    inputTab === 'pdf'
                      ? 'bg-[#1B4332] text-white shadow-xs'
                      : 'text-[#52606D] hover:text-[#1B4332]'
                  }`}
                >
                  <FileUp className="h-4 w-4" />
                  <span>{t.pdfImport.tabUploadPdf}</span>
                </button>

                {engine === 'ai' ? (
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => {
                      setInputTab('photos');
                      setErrorMessage(null);
                    }}
                    aria-pressed={inputTab === 'photos'}
                    className={`inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
                      inputTab === 'photos'
                        ? 'bg-[#1B4332] text-white shadow-xs'
                        : 'text-[#52606D] hover:text-[#1B4332]'
                    }`}
                  >
                    <Camera className="h-4 w-4" />
                    <span>{t.pdfImport.tabUploadPhotos}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => {
                      setInputTab('paste');
                      setErrorMessage(null);
                    }}
                    aria-pressed={inputTab === 'paste'}
                    className={`inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
                      inputTab === 'paste'
                        ? 'bg-[#1B4332] text-white shadow-xs'
                        : 'text-[#52606D] hover:text-[#1B4332]'
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                    <span>{t.pdfImport.tabPasteText}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleCancelAll}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E3E8E2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#52606D] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t.common.cancel}</span>
              </button>
            </div>

            {/* Active Extraction Progress Panel */}
            {extracting && extractProgress ? (
              <div className="rounded-2xl border border-[#DCE5DF] bg-[#F7F8F5] px-6 py-12 text-center space-y-3.5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
                  {engine === 'ai' ? (
                    <Sparkles className="h-6 w-6 animate-pulse" />
                  ) : (
                    <FileUp className="h-6 w-6 animate-pulse" />
                  )}
                </div>
                <p className="text-base font-bold text-[#1B4332]">
                  {progressLabel} {extractProgress.current} / {extractProgress.total}…
                </p>
                <div className="mx-auto h-2 w-72 max-w-full overflow-hidden rounded-full bg-[#DCE5DF]">
                  <div
                    className="h-full rounded-full bg-[#1B4332] transition-all"
                    style={{
                      width: `${Math.round(
                        (extractProgress.current / Math.max(extractProgress.total, 1)) * 100
                      )}%`,
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCancelExtraction}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#D6DFD8] bg-white px-4 py-1.5 text-xs font-semibold text-[#52606D] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t.pdfImport.cancelExtractionButton}</span>
                </button>
              </div>
            ) : inputTab === 'pdf' ? (
              <div className="space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handlePdfInputChange}
                  className="hidden"
                />

                {!selectedPdfFile ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors cursor-pointer ${
                      dragActive
                        ? 'border-[#1B4332] bg-[#E7F0EA]/60'
                        : 'border-[#CBD7D0] bg-[#F7F8F5] hover:border-[#2D6A4F] hover:bg-[#E7F0EA]/35'
                    }`}
                  >
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
                      <FileUp className="h-7 w-7" />
                    </div>
                    <h2 className="mt-4 text-lg font-bold text-[#1F2933]">
                      {t.pdfImport.dropzoneTitle}
                    </h2>
                    <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52606D]">
                      {t.pdfImport.dropzoneSubtitle}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
                    >
                      <FileUp className="h-4 w-4" />
                      <span>{t.pdfImport.selectFileButton}</span>
                    </button>
                  </div>
                ) : (
                  /* Selected PDF Card + Smart Page Range Selector */
                  <div className="rounded-2xl border border-[#DCE5DF] bg-[#F7F8F5] p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] text-white">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm sm:text-base font-bold text-[#1F2933]">
                            {selectedPdfFile.name}
                          </p>
                          {selectedPdfPageCount !== null && (
                            <p className="text-xs font-semibold tabular-nums text-[#2D6A4F]">
                              {selectedPdfPageCount} {t.pdfImport.pageCountBadge}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-full border border-[#D6DFD8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#52606D] hover:border-[#2D6A4F] hover:text-[#1B4332] cursor-pointer"
                      >
                        {t.pdfImport.changeFileButton}
                      </button>
                    </div>

                    {/* Page range selector */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="pdf-page-range"
                          className="text-sm font-semibold text-[#1F2933]"
                        >
                          {t.pdfImport.pageRangeLabel}
                        </label>
                        {pageRangeState.isValid && selectedPdfPageCount !== null && (
                          <span className="rounded-full bg-[#E7F0EA] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#1B4332]">
                            {pageRangeState.pages.length} {t.pdfImport.selectedPagesSummary}
                          </span>
                        )}
                      </div>
                      <input
                        id="pdf-page-range"
                        type="text"
                        value={pageRangeInput}
                        onChange={(e) => setPageRangeInput(e.target.value)}
                        placeholder={t.pdfImport.pageRangePlaceholder}
                        className={`mt-2 min-h-[44px] w-full rounded-xl border bg-white px-4 py-2.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:outline-none focus:ring-2 ${
                          !pageRangeState.isValid
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                            : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                        }`}
                      />
                      {!pageRangeState.isValid ? (
                        <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                          {t.pdfImport.pageRangeInvalid}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs text-[#616E7C]">
                          {t.pdfImport.pageRangeHelper}
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!pageRangeState.isValid || pageRangeState.pages.length === 0}
                        onClick={() => void handleStartPdfExtraction()}
                        className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        {engine === 'ai' ? (
                          <Sparkles className="h-4 w-4 text-[#B7E4C7]" />
                        ) : (
                          <FileUp className="h-4 w-4 text-[#B7E4C7]" />
                        )}
                        <span>
                          {t.pdfImport.startExtractionButton} ({pageRangeState.pages.length})
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {scannedWarning && (
                  <div
                    role="alert"
                    className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-bold text-amber-900">
                          {t.pdfImport.scannedWarningTitle}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
                          {t.pdfImport.scannedWarningBody}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          handleSwitchEngine('ai');
                          void handleStartPdfExtraction('ai');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#B7E4C7]" />
                        <span>{t.pdfImport.switchToAiButton}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputTab('paste')}
                        className="rounded-full bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 cursor-pointer"
                      >
                        {t.pdfImport.switchToPasteButton}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : inputTab === 'photos' ? (
              <div className="space-y-4">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handlePhotosInputChange}
                  className="hidden"
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  onClick={() => photoInputRef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors cursor-pointer ${
                    dragActive
                      ? 'border-[#1B4332] bg-[#E7F0EA]/60'
                      : 'border-[#CBD7D0] bg-[#F7F8F5] hover:border-[#2D6A4F] hover:bg-[#E7F0EA]/35'
                  }`}
                >
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
                    <Camera className="h-7 w-7" />
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-[#1F2933]">
                    {t.pdfImport.photosDropzoneTitle}
                  </h2>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52606D]">
                    {t.pdfImport.photosDropzoneSubtitle}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      photoInputRef.current?.click();
                    }}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#143326] cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                    <span>{t.pdfImport.selectPhotosButton}</span>
                  </button>
                </div>

                {selectedPhotos.length > 0 && (
                  <div className="space-y-3">
                    <ul className="divide-y divide-[#EDF1EC] rounded-2xl border border-[#E3E8E2] bg-white">
                      {selectedPhotos.map((photo, idx) => (
                        <li
                          key={`${photo.name}-${idx}`}
                          className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                        >
                          <span className="truncate font-medium text-[#1F2933]">
                            {idx + 1}. {photo.name}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPhotos((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label={t.common.delete}
                            className="rounded-lg p-1.5 text-[#7B8794] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleStartPhotosExtraction()}
                        className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#143326] cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4 text-[#B7E4C7]" />
                        <span>
                          {t.pdfImport.startExtractionButton} ({selectedPhotos.length})
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="paste-recipes-textarea"
                    className="block text-sm font-semibold text-[#1F2933]"
                  >
                    {t.pdfImport.pasteLabel}
                  </label>
                  <textarea
                    id="paste-recipes-textarea"
                    rows={10}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={t.pdfImport.pastePlaceholder}
                    className="mt-2 w-full rounded-2xl border border-[#D6DFD8] bg-white p-4 font-mono text-sm leading-relaxed text-[#1F2933] placeholder:font-sans placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!pastedText.trim()}
                    onClick={handleAnalyzePastedText}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <FileText className="h-4 w-4" />
                    <span>{t.pdfImport.analyzeTextButton}</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== STAGE 2: REVIEW & MATCH STAGING QUEUE ==================== */}
      {stage === 'review' && (
        <div className="space-y-5">
          {/* Batch Settings Card */}
          <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#1F2933]">
                  {t.pdfImport.batchSettingsTitle}
                </h2>
                {sourceFileName && (
                  <p className="text-xs text-[#616E7C]">{sourceFileName}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#E7F0EA] px-3 py-1 text-xs font-semibold tabular-nums text-[#1B4332]">
                  {drafts.length} {t.pdfImport.detectedSummary} · {selectedDrafts.length}{' '}
                  {t.pdfImport.selectedSummary}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    const allSelected = drafts.every((d) => d.selected);
                    setDrafts((prev) =>
                      prev.map((d) => ({ ...d, selected: !allSelected }))
                    );
                  }}
                  className="text-xs font-semibold text-[#2D6A4F] hover:text-[#1B4332] cursor-pointer"
                >
                  {drafts.every((d) => d.selected)
                    ? t.pdfImport.deselectAll
                    : t.pdfImport.selectAll}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (importing) {
                      cancelImportRef.current = true;
                    } else {
                      handleCancelAll();
                    }
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#E3E8E2] bg-white px-3 py-1 text-xs font-semibold text-[#52606D] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t.pdfImport.cancelImportButton}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
              <div>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F2933]">
                  <FlaskConical className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span>{t.pdfImport.defaultStatusLabel}</span>
                </span>
                <div
                  role="group"
                  className="mt-2 grid min-h-[44px] grid-cols-3 rounded-xl border border-[#DCE5DF] bg-[#F3F5F1] p-1"
                >
                  {RECIPE_STATUSES.map((st) => {
                    const isActive = batchStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setBatchStatus(st)}
                        aria-pressed={isActive}
                        className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                          isActive
                            ? st === 'approved'
                              ? 'bg-[#1B4332] text-white shadow-xs'
                              : st === 'testing'
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'bg-sky-700 text-white shadow-xs'
                            : 'text-[#52606D] hover:text-[#1F2933]'
                        }`}
                      >
                        {t.organization.statuses[st]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="batch-origin-tag"
                  className="block text-sm font-semibold text-[#1F2933]"
                >
                  {t.pdfImport.originTagLabel}
                </label>
                <input
                  id="batch-origin-tag"
                  type="text"
                  value={batchOriginTag}
                  onChange={(e) => setBatchOriginTag(e.target.value)}
                  placeholder={t.pdfImport.originTagPlaceholder}
                  className="mt-2 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#616E7C]">
              {t.pdfImport.unmatchedSkipNote}
            </p>
          </section>

          {/* Detected Recipe Draft Cards */}
          <div className="space-y-3.5">
            {drafts.map((draft) => {
              const isExpanded = expandedDraftIds.has(draft.localId);
              const matchedCount = draft.ingredients.filter(
                (i) => i.matchedIngredient !== null && i.cantidad_g > 0
              ).length;
              const reviewCount = draft.ingredients.filter(
                (i) =>
                  i.matchedIngredient === null ||
                  i.needsGramReview ||
                  i.cantidad_g <= 0
              ).length;

              return (
                <article
                  key={draft.localId}
                  className={`rounded-2xl border bg-white shadow-xs transition-opacity ${
                    draft.selected
                      ? 'border-[#E3E8E2]'
                      : 'border-[#E3E8E2]/70 opacity-60'
                  }`}
                >
                  {/* Card summary bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(draft.localId, (d) => ({
                            ...d,
                            selected: !d.selected,
                          }))
                        }
                        aria-pressed={draft.selected}
                        aria-label={draft.title}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                          draft.selected
                            ? 'border-[#1B4332] bg-[#1B4332] text-white'
                            : 'border-[#BCC8C0] bg-white hover:border-[#2D6A4F]'
                        }`}
                      >
                        {draft.selected && <Check className="h-3.5 w-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleExpanded(draft.localId)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="truncate text-base font-bold text-[#1F2933]">
                          {draft.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          {draft.sourcePage !== null && (
                            <span className="rounded-full bg-[#F3F5F1] px-2.5 py-0.5 font-medium text-[#52606D]">
                              {t.pdfImport.pageBadge} {draft.sourcePage}
                            </span>
                          )}
                          {draft.categoria && (
                            <span className="rounded-full bg-[#F3F5F1] px-2.5 py-0.5 font-medium text-[#52606D]">
                              {t.organization.categories[draft.categoria]}
                            </span>
                          )}
                          {draft.tempHornoC !== null && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F5F1] px-2.5 py-0.5 font-mono font-semibold text-[#1B4332]">
                              <Thermometer className="h-3 w-3 text-[#2D6A4F]" />
                              {formatNumberDisplay(draft.tempHornoC, 0, language)} °C
                            </span>
                          )}
                          <span className="rounded-full bg-[#E7F0EA] px-2.5 py-0.5 font-semibold text-[#1B4332]">
                            {matchedCount}/{draft.ingredients.length}{' '}
                            {t.pdfImport.matchedCount}
                          </span>
                          {reviewCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-900">
                              <AlertTriangle className="h-3 w-3 text-amber-600" />
                              {reviewCount} {t.pdfImport.needsReviewCount}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpanded(draft.localId)}
                      aria-expanded={isExpanded}
                      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#E3E8E2] bg-[#F7F8F5] text-[#52606D] hover:bg-[#E7F0EA] hover:text-[#1B4332] cursor-pointer"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>

                  {/* Expanded editable staging body */}
                  {isExpanded && (
                    <div className="border-t border-[#EDF1EC] p-4 sm:p-5 space-y-5">
                      {/* Title, Category & Temp row */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                        <div className="sm:col-span-6">
                          <label className="block text-xs font-semibold text-[#52606D]">
                            {t.editor.recipeNameLabel}
                          </label>
                          <input
                            type="text"
                            value={draft.title}
                            onChange={(e) =>
                              updateDraft(draft.localId, (d) => ({
                                ...d,
                                title: e.target.value,
                              }))
                            }
                            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2 text-sm font-semibold text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-xs font-semibold text-[#52606D]">
                            {t.organization.categoryLabel}
                          </label>
                          <select
                            value={draft.categoria ?? ''}
                            onChange={(e) =>
                              updateDraft(draft.localId, (d) => ({
                                ...d,
                                categoria:
                                  e.target.value === ''
                                    ? null
                                    : (e.target.value as RecipeCategory),
                              }))
                            }
                            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3 py-2 text-sm text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                          >
                            <option value="">{t.organization.noCategory}</option>
                            {RECIPE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {t.organization.categories[cat]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[#52606D]">
                            °C
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={draft.tempHornoC ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              const val = raw === '' ? null : Number(raw);
                              updateDraft(draft.localId, (d) => ({
                                ...d,
                                tempHornoC:
                                  val !== null && Number.isFinite(val) ? val : null,
                              }));
                            }}
                            placeholder="180"
                            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                          />
                        </div>
                      </div>

                      {/* Ingredient lines review list */}
                      <div className="divide-y divide-[#EDF1EC] rounded-2xl border border-[#E3E8E2]">
                        {draft.ingredients.map((ing) => {
                          const isPicking =
                            pickingTarget?.draftId === draft.localId &&
                            pickingTarget?.ingId === ing.localId;
                          const isUnmatched = ing.matchedIngredient === null;
                          const isGramWarning = ing.needsGramReview || ing.cantidad_g <= 0;

                          return (
                            <div key={ing.localId} className="p-3.5 sm:p-4 space-y-2.5">
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#616E7C]">
                                    <span className="truncate">
                                      {t.pdfImport.originalLineLabel}: “{ing.rawLine}”
                                    </span>
                                    {ing.originalMeasureNote && (
                                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                                        {ing.originalMeasureNote} ·{' '}
                                        {t.pdfImport.confirmGramsTag}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isPicking) {
                                          setPickingTarget(null);
                                        } else {
                                          setPickingTarget({
                                            draftId: draft.localId,
                                            ingId: ing.localId,
                                          });
                                          setPickerQuery(ing.extractedName);
                                        }
                                      }}
                                      className={`inline-flex min-h-[38px] max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                                        isUnmatched
                                          ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100/70'
                                          : 'border-[#DCE5DF] bg-[#F7F8F5] text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E7F0EA]/60'
                                      }`}
                                    >
                                      {ing.matchedIngredient ? (
                                        <>
                                          {ing.matchedIngredient.source_type === 'tca' ? (
                                            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                                          ) : (
                                            <Package className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                                          )}
                                          <span className="truncate">
                                            {getIngredientDisplayName(
                                              ing.matchedIngredient,
                                              language
                                            )}
                                          </span>
                                          <span className="shrink-0 text-xs font-semibold text-[#2D6A4F]">
                                            · {t.pdfImport.changeIngredient}
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <Search className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                                          <span>{t.pdfImport.unmatchedPlaceholder}</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 sm:justify-end">
                                  <div className="relative w-28 sm:w-32">
                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                      inputMode="decimal"
                                      value={
                                        ing.cantidad_g === 0 ? '' : String(ing.cantidad_g)
                                      }
                                      onChange={(e) => {
                                        const cleaned = e.target.value.replace(',', '.');
                                        const num = cleaned === '' ? 0 : Number(cleaned);
                                        updateIngredient(
                                          draft.localId,
                                          ing.localId,
                                          (row) => ({
                                            ...row,
                                            cantidad_g:
                                              Number.isFinite(num) && num >= 0 ? num : 0,
                                            needsGramReview: false,
                                          })
                                        );
                                      }}
                                      placeholder="0"
                                      className={`min-h-[44px] w-full rounded-xl border bg-white py-2 pl-3 pr-8 text-right font-mono text-sm font-semibold tabular-nums text-[#1F2933] focus:outline-none focus:ring-2 ${
                                        isGramWarning
                                          ? 'border-amber-400 focus:border-amber-500 focus:ring-amber-200'
                                          : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                                      }`}
                                    />
                                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#616E7C]">
                                      g
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeIngredient(draft.localId, ing.localId)
                                    }
                                    title={t.pdfImport.removeLine}
                                    aria-label={t.pdfImport.removeLine}
                                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#7B8794] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>

                              {/* Inline searchable TCA/Pantry picker */}
                              {isPicking && (
                                <div className="rounded-xl border border-[#2D6A4F]/40 bg-[#F7F8F5] p-3 space-y-2.5">
                                  <div className="flex items-center gap-2">
                                    <div className="relative flex-1">
                                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
                                      <input
                                        type="text"
                                        autoFocus
                                        value={pickerQuery}
                                        onChange={(e) => setPickerQuery(e.target.value)}
                                        placeholder={t.pdfImport.searchCatalogPlaceholder}
                                        className="min-h-[40px] w-full rounded-xl border border-[#D6DFD8] bg-white py-2 pl-9 pr-3 text-sm text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setQuickAddSeed(
                                          pickerQuery.trim() || ing.extractedName
                                        );
                                        setQuickAddContext({
                                          draftId: draft.localId,
                                          ingId: ing.localId,
                                        });
                                        setQuickAddOpen(true);
                                      }}
                                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[#2D6A4F]/40 bg-[#E7F0EA] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#D7E8DD] cursor-pointer"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      <span>{t.common.customSource}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPickingTarget(null)}
                                      aria-label={t.common.close}
                                      className="rounded-lg p-2 text-[#616E7C] hover:bg-white cursor-pointer"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  </div>

                                  <ul className="max-h-52 divide-y divide-[#EDF1EC] overflow-y-auto rounded-xl border border-[#E3E8E2] bg-white">
                                    {pickerResults.length === 0 ? (
                                      <li className="p-3 text-center text-xs text-[#616E7C]">
                                        {t.editor.searchNoResults}
                                      </li>
                                    ) : (
                                      pickerResults.map((candidate) => (
                                        <li key={`${candidate.source_type}-${candidate.id}`}>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              updateIngredient(
                                                draft.localId,
                                                ing.localId,
                                                (row) => ({
                                                  ...row,
                                                  matchedIngredient: candidate,
                                                  confidence: 'high',
                                                })
                                              );
                                              setPickingTarget(null);
                                            }}
                                            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm hover:bg-[#F7F8F5] cursor-pointer"
                                          >
                                            <span className="truncate font-medium text-[#1F2933]">
                                              {getIngredientDisplayName(
                                                candidate,
                                                language
                                              )}
                                            </span>
                                            <span className="shrink-0 rounded-full bg-[#E7F0EA] px-2 py-0.5 text-xs font-semibold text-[#2D6A4F]">
                                              {candidate.source_type === 'tca'
                                                ? `${t.common.tcaSource}${
                                                    candidate.codigo_inn
                                                      ? ` #${candidate.codigo_inn}`
                                                      : ''
                                                  }`
                                                : t.common.customSource}
                                            </span>
                                          </button>
                                        </li>
                                      ))
                                    )}
                                  </ul>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Add extra ingredient directly inside staging */}
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#52606D]">
                          {t.pdfImport.addExtraIngredient}
                        </p>
                        <UnifiedIngredientSearch
                          ingredients={allIngredients}
                          onSelect={(ingredient) =>
                            addExtraIngredient(draft.localId, ingredient)
                          }
                          onRequestQuickAdd={(seed) => {
                            setQuickAddSeed(seed);
                            setQuickAddContext({ draftId: draft.localId });
                            setQuickAddOpen(true);
                          }}
                        />
                      </div>

                      {/* Detected method / description notes */}
                      <div>
                        <label className="block text-xs font-semibold text-[#52606D]">
                          {t.pdfImport.methodNotesLabel}
                        </label>
                        <textarea
                          rows={3}
                          value={draft.description}
                          onChange={(e) =>
                            updateDraft(draft.localId, (d) => ({
                              ...d,
                              description: e.target.value,
                            }))
                          }
                          className="mt-1.5 w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2 text-sm text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                        />
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Bottom Review Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={importing}
                onClick={resetToUpload}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#D6DFD8] bg-white px-5 py-2.5 text-sm font-semibold text-[#1F2933] hover:bg-[#F7F8F5] disabled:opacity-50 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 text-[#2D6A4F]" />
                <span>{t.pdfImport.uploadAnotherButton}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (importing) {
                    cancelImportRef.current = true;
                  } else {
                    handleCancelAll();
                  }
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#E3E8E2] bg-white px-5 py-2.5 text-sm font-semibold text-[#52606D] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>{t.pdfImport.cancelImportButton}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={importing || selectedDrafts.length === 0}
              onClick={() => void handleBatchImport()}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm sm:text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4 text-[#B7E4C7]" />
              <span>
                {importing && importProgress
                  ? `${t.pdfImport.importingProgress} ${importProgress.current}/${importProgress.total}…`
                  : `${t.pdfImport.importSelectedButton} (${selectedDrafts.length})`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== STAGE 3: IMPORT COMPLETE ==================== */}
      {stage === 'done' && importedSummary && (
        <section className="rounded-2xl border border-[#E3E8E2] bg-white px-6 py-12 text-center shadow-xs space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
            <CheckCircle2 className="h-8 w-8 text-[#2D6A4F]" />
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#1F2933]">
              {t.pdfImport.doneTitle}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm sm:text-base text-[#52606D]">
              {t.pdfImport.doneSubtitle}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
            <span className="rounded-full bg-[#E7F0EA] px-4 py-1.5 text-sm font-bold tabular-nums text-[#1B4332]">
              {importedSummary.recipeCount} {t.recipes.countLabel}
            </span>
            <span className="rounded-full border border-[#E3E8E2] bg-[#F7F8F5] px-4 py-1.5 text-sm font-semibold tabular-nums text-[#52606D]">
              {importedSummary.ingredientCount} {t.recipes.ingredientPlural}
            </span>
          </div>

          {importedSummary.migrationNotice && (
            <p className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              {importedSummary.migrationNotice}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {batchStatus !== 'approved' && (
              <button
                type="button"
                onClick={onGoToLab}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#143326] cursor-pointer"
              >
                <FlaskConical className="h-4 w-4 text-[#B7E4C7]" />
                <span>{t.pdfImport.goToLabButton}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGoToRecipes}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold cursor-pointer ${
                batchStatus === 'approved'
                  ? 'bg-[#1B4332] text-white shadow-xs hover:bg-[#143326]'
                  : 'border border-[#D6DFD8] bg-white text-[#1F2933] hover:bg-[#F7F8F5]'
              }`}
            >
              <span>{t.pdfImport.goToRecipesButton}</span>
            </button>
            <button
              type="button"
              onClick={resetToUpload}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-[#2D6A4F] hover:bg-[#E7F0EA] cursor-pointer"
            >
              <span>{t.pdfImport.importMoreButton}</span>
            </button>
          </div>
        </section>
      )}

      {/* QUICK-ADD SUPPLIER INGREDIENT MODAL */}
      <CustomIngredientModal
        isOpen={quickAddOpen}
        userId={userId}
        initialName={quickAddSeed}
        submitLabelOverride={t.pantry.saveAndAddToRecipe}
        onClose={() => {
          setQuickAddOpen(false);
          setQuickAddContext(null);
        }}
        onSaved={(saved, unified) => {
          onCustomIngredientCreated(saved, unified);
          if (quickAddContext) {
            if (quickAddContext.ingId) {
              updateIngredient(quickAddContext.draftId, quickAddContext.ingId, (row) => ({
                ...row,
                matchedIngredient: unified,
                confidence: 'high',
              }));
              setPickingTarget(null);
            } else {
              addExtraIngredient(quickAddContext.draftId, unified);
            }
          }
        }}
      />
    </div>
  );
}
