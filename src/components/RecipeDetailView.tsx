import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  CopyPlus,
  Edit3,
  Egg,
  Flame,
  FlaskConical,
  GitBranch,
  Package,
  Percent,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Tag,
  Thermometer,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import {
  calculateRecipeNutrition,
  getIngredientDisplayName,
  parseNullableNumber,
} from '../lib/nutrition';
import {
  getRecipeFamily,
  isLabRecipe,
  normalizeRecipeRow,
  persistRecipeWithFallback,
} from '../lib/recipeOrganization';
import {
  QUICK_SCALE_MULTIPLIERS,
  computeBakersPercentages,
  computeScaleFactor,
  formatGrams,
  formatPercent,
  formatScaleFactor,
  formatSignedGrams,
  isDiscreteEggIngredient,
  parsePositiveGramsInput,
  roundPersistedGrams,
  scaleRecipeItems,
  selectDefaultAnchorId,
} from '../lib/scaling';
import { supabase } from '../lib/supabase';
import { formatCanonicalTemperaturePair } from '../lib/temperature';
import type {
  Recipe,
  RecipeEditorItem,
  RecipeIngredientRow,
  RecipeInsert,
  UnifiedIngredient,
} from '../types/database';
import { SidebarContextPortal } from './AppLayout';
import { NutritionPreview } from './NutritionPreview';

type DetailTab = 'recipe' | 'scale' | 'nutrition';

interface RecipeDetailViewProps {
  userId: string;
  recipe: Recipe;
  allRecipes: Recipe[];
  allIngredients: UnifiedIngredient[];
  onBack: () => void;
  onEditRecipe: (recipe: Recipe) => void;
  onCreateVariation: (sourceRecipe: Recipe, sourceItems: RecipeEditorItem[]) => void;
  onPromoteRecipe: (recipe: Recipe) => Promise<void>;
  onDuplicateRecipe: (recipe: Recipe) => Promise<void>;
  onDeleteRecipe: (recipe: Recipe) => Promise<boolean>;
  onCopyCreated: (newRecipe: Recipe, ingredientCount: number) => void;
  onOpenRecipe: (recipe: Recipe) => void;
}

/**
 * Calm 3-Tab Recipe Detail Workspace living directly beneath the persistent global top navbar.
 * Uses a slim contextual left rail (~224px on desktop, compact horizontal pill tabs on mobile)
 * to isolate ONE focused task per view:
 * 1. Recipe (default calm kitchen-reading view + optional production checklist)
 * 2. Scale Batch (anchor-ingredient scaling + Baker's % + Save as New Copy)
 * 3. Nutrition (spacious full-width NutritionPreview with Hero KPIs & collapsed NULL bar)
 */
export function RecipeDetailView({
  userId,
  recipe,
  allRecipes,
  allIngredients,
  onBack,
  onEditRecipe,
  onCreateVariation,
  onPromoteRecipe,
  onDuplicateRecipe,
  onDeleteRecipe,
  onCopyCreated,
  onOpenRecipe,
}: RecipeDetailViewProps) {
  const { language, t } = useLanguage();
  const { unit: preferredTempUnit, toggleUnit: toggleTempUnit } = useTemperatureUnit();

  const [activeTab, setActiveTab] = useState<DetailTab>('recipe');
  const [items, setItems] = useState<RecipeEditorItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Non-destructive scaling state
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [targetWeightInput, setTargetWeightInput] = useState<string>('');

  // Optional calm view toggles
  const [showBakersPercent, setShowBakersPercent] = useState(false);
  const [checklistMode, setChecklistMode] = useState(false);
  const [showTechnicalCodes, setShowTechnicalCodes] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());

  // Rail quick actions state
  const [duplicating, setDuplicating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [promoting, setPromoting] = useState(false);

  const family = useMemo(
    () => getRecipeFamily(recipe, allRecipes),
    [recipe, allRecipes]
  );
  const recipeInLab = isLabRecipe(recipe);

  // "Save as New Copy" modal state
  const [saveCopyOpen, setSaveCopyOpen] = useState(false);
  const [copyName, setCopyName] = useState('');
  const [savingCopy, setSavingCopy] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [createdCopy, setCreatedCopy] = useState<Recipe | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);

  const ingredientLookup = useMemo(() => {
    const map = new Map<string, UnifiedIngredient>();
    for (const ing of allIngredients) {
      map.set(`${ing.source_type}:${ing.id}`, ing);
    }
    return map;
  }, [allIngredients]);

  // Hydrate recipe ingredients when recipe changes
  useEffect(() => {
    let cancelled = false;

    async function loadIngredients() {
      if (!supabase) {
        setLoadingItems(false);
        return;
      }

      setLoadingItems(true);
      setLoadError(null);
      setCheckedIds(new Set());
      setCreatedCopy(null);
      setMigrationNotice(null);
      setActiveTab('recipe');

      const { data, error } = await supabase
        .from('recipe_ingredients')
        .select('*')
        .eq('recipe_id', recipe.id)
        .eq('user_id', userId);

      if (cancelled) return;

      if (error) {
        setLoadError(error.message);
        setLoadingItems(false);
        return;
      }

      const rows = (data ?? []) as RecipeIngredientRow[];
      const hydrated: RecipeEditorItem[] = [];

      for (const row of rows) {
        const found = ingredientLookup.get(`${row.source_type}:${row.ingredient_id}`);
        if (found) {
          hydrated.push({
            localId: row.id,
            source_type: row.source_type,
            ingredient_id: row.ingredient_id,
            cantidad_g: Number(row.cantidad_g) || 0,
            ingredient: found,
          });
        }
      }

      setItems(hydrated);
      const defaultAnchor = selectDefaultAnchorId(hydrated);
      setAnchorId(defaultAnchor);
      const anchorItem = hydrated.find((item) => item.localId === defaultAnchor);
      setTargetWeightInput(anchorItem ? String(anchorItem.cantidad_g) : '');
      setLoadingItems(false);
    }

    void loadIngredients();

    return () => {
      cancelled = true;
    };
  }, [recipe.id, userId, ingredientLookup]);

  const activeAnchor = useMemo(
    () => items.find((item) => item.localId === anchorId) ?? null,
    [items, anchorId]
  );

  // Parse target weight and compute live scaleFactor with safe validation
  const scalingStatus = useMemo(() => {
    if (!activeAnchor || activeAnchor.cantidad_g <= 0) {
      return {
        isValid: true,
        scaleFactor: 1,
        isScaled: false,
      };
    }

    const parsed = parsePositiveGramsInput(targetWeightInput);
    if (parsed.isEmpty || parsed.value === null) {
      return {
        isValid: false,
        scaleFactor: 1,
        isScaled: false,
      };
    }

    const factor = computeScaleFactor(activeAnchor.cantidad_g, parsed.value);
    if (factor === null) {
      return {
        isValid: false,
        scaleFactor: 1,
        isScaled: false,
      };
    }

    return {
      isValid: true,
      scaleFactor: factor,
      isScaled: Math.abs(factor - 1) > 1e-4,
    };
  }, [activeAnchor, targetWeightInput]);

  const scaledItems = useMemo(
    () => scaleRecipeItems(items, scalingStatus.scaleFactor),
    [items, scalingStatus.scaleFactor]
  );

  const bakersPercentages = useMemo(
    () => computeBakersPercentages(items, anchorId),
    [items, anchorId]
  );

  const baseRawWeightG = useMemo(
    () => scaledItems.reduce((sum, entry) => sum + entry.baseGrams, 0),
    [scaledItems]
  );

  const scaledRawWeightG = useMemo(
    () => scaledItems.reduce((sum, entry) => sum + entry.scaledGrams, 0),
    [scaledItems]
  );

  const baseBakedWeightG = useMemo(() => {
    const val = parseNullableNumber(recipe.peso_horneado_final_g);
    return val !== null && val > 0 ? val : null;
  }, [recipe.peso_horneado_final_g]);

  const scaledBakedWeightG = useMemo(
    () =>
      baseBakedWeightG !== null
        ? baseBakedWeightG * scalingStatus.scaleFactor
        : null,
    [baseBakedWeightG, scalingStatus.scaleFactor]
  );

  // Canonical baking temperature stays STRICTLY UNCHANGED when scaling
  const canonicalTempC = useMemo(
    () => parseNullableNumber(recipe.temp_horno_c),
    [recipe.temp_horno_c]
  );

  const tempDisplay = useMemo(
    () =>
      canonicalTempC !== null
        ? formatCanonicalTemperaturePair(canonicalTempC, preferredTempUnit, language)
        : null,
    [canonicalTempC, preferredTempUnit, language]
  );

  // Detect discrete egg ingredients for practical pastry weighing tip
  const eggIngredientsInBatch = useMemo(() => {
    return scaledItems.filter((entry) =>
      isDiscreteEggIngredient(
        entry.item.ingredient.nombre_es,
        entry.item.ingredient.nombre_en
      )
    );
  }, [scaledItems]);

  const showEggWeighingTip = useMemo(() => {
    if (eggIngredientsInBatch.length === 0) return false;
    if (scalingStatus.isScaled) return true;
    return eggIngredientsInBatch.some((entry) => {
      const fractional = Math.abs(entry.scaledGrams - Math.round(entry.scaledGrams)) > 1e-4;
      return fractional;
    });
  }, [eggIngredientsInBatch, scalingStatus.isScaled]);

  // Exact unrounded nutrition calculation on the scaled batch (invariant per 100 g)
  const nutritionResult = useMemo(() => {
    const scaledEditorItems: RecipeEditorItem[] = scaledItems.map((entry) => ({
      ...entry.item,
      cantidad_g: entry.scaledGrams,
    }));

    return calculateRecipeNutrition({
      items: scaledEditorItems,
      bakedWeightG: scaledBakedWeightG,
      servingWeightG: Number(recipe.peso_porcion_g) || 100,
    });
  }, [scaledItems, scaledBakedWeightG, recipe.peso_porcion_g]);

  function handleAnchorChange(nextAnchorId: string) {
    setAnchorId(nextAnchorId);
    const nextAnchor = items.find((item) => item.localId === nextAnchorId);
    if (!nextAnchor) {
      setTargetWeightInput('');
      return;
    }
    const targetForCurrentScale = roundPersistedGrams(
      nextAnchor.cantidad_g * scalingStatus.scaleFactor
    );
    setTargetWeightInput(String(targetForCurrentScale));
  }

  function handleQuickMultiplier(multiplier: number) {
    if (!activeAnchor) return;
    const nextTarget = roundPersistedGrams(activeAnchor.cantidad_g * multiplier);
    setTargetWeightInput(String(nextTarget));
  }

  function handleResetToOneX() {
    if (!activeAnchor) return;
    setTargetWeightInput(String(activeAnchor.cantidad_g));
  }

  function toggleChecked(localId: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(localId)) {
        next.delete(localId);
      } else {
        next.add(localId);
      }
      return next;
    });
  }

  async function handleRailDuplicate() {
    setDuplicating(true);
    try {
      await onDuplicateRecipe(recipe);
    } finally {
      setDuplicating(false);
    }
  }

  async function handleRailDelete() {
    if (!window.confirm(t.recipes.deleteConfirm)) return;
    setDeleting(true);
    try {
      await onDeleteRecipe(recipe);
    } finally {
      setDeleting(false);
    }
  }

  function openSaveCopyModal() {
    setCopyError(null);
    const suffix = scalingStatus.isScaled
      ? formatScaleFactor(scalingStatus.scaleFactor, language)
      : t.recipes.duplicateSuffix;
    setCopyName(`${recipe.nombre} (${suffix})`);
    setSaveCopyOpen(true);
  }

  async function handleSaveCopy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;

    const trimmedName = copyName.trim();
    if (!trimmedName) {
      setCopyError(t.scaling.validationCopyNameRequired);
      return;
    }

    if (!scalingStatus.isValid) {
      setCopyError(t.scaling.validationTargetPositive);
      return;
    }

    setSavingCopy(true);
    setCopyError(null);
    setMigrationNotice(null);

    try {
      const persistedScaledItems = scaledItems.map((entry) => ({
        source_type: entry.item.source_type,
        ingredient_id: entry.item.ingredient_id,
        cantidad_g: roundPersistedGrams(entry.scaledGrams),
      }));

      const persistedRawWeight = roundPersistedGrams(
        persistedScaledItems.reduce((sum, item) => sum + item.cantidad_g, 0)
      );

      const persistedBakedWeight =
        scaledBakedWeightG !== null ? roundPersistedGrams(scaledBakedWeightG) : null;

      // CRITICAL: temp_horno_c is copied UNCHANGED (never multiplied by scaleFactor)
      const insertPayload: RecipeInsert = {
        user_id: userId,
        nombre: trimmedName,
        descripcion: recipe.descripcion ?? null,
        categoria: recipe.categoria,
        estado: recipe.estado,
        parent_recipe_id: recipe.id,
        etiqueta_version: formatScaleFactor(scalingStatus.scaleFactor, language),
        notas_variacion: null,
        peso_crudo_total_g: persistedRawWeight,
        peso_horneado_final_g: persistedBakedWeight,
        temp_horno_c: canonicalTempC,
        nombre_porcion: recipe.nombre_porcion,
        peso_porcion_g: Number(recipe.peso_porcion_g) || 100,
        formato_etiqueta: recipe.formato_etiqueta || 'covenin',
      };

      const { data, error, missingTempColumn, missingOrgColumns } =
        await persistRecipeWithFallback(insertPayload, async (payload) =>
          supabase!.from('recipes').insert(payload).select('*').single()
        );

      if (error) throw error;

      const savedCopy = normalizeRecipeRow((data ?? {}) as Partial<Recipe>);

      if (persistedScaledItems.length > 0) {
        const rowsToInsert = persistedScaledItems.map((row) => ({
          recipe_id: savedCopy.id,
          user_id: userId,
          source_type: row.source_type,
          ingredient_id: row.ingredient_id,
          cantidad_g: row.cantidad_g,
        }));

        const { error: ingErr } = await supabase
          .from('recipe_ingredients')
          .insert(rowsToInsert);

        if (ingErr) throw ingErr;
      }

      const notices: string[] = [];
      if (missingTempColumn) notices.push(t.temperature.migrationPendingNotice);
      if (missingOrgColumns) notices.push(t.organization.migrationPendingNotice);
      if (notices.length > 0) {
        setMigrationNotice(notices.join(' '));
      }

      setCreatedCopy(savedCopy);
      setSaveCopyOpen(false);
      onCopyCreated(savedCopy, persistedScaledItems.length);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Error saving copy');
    } finally {
      setSavingCopy(false);
    }
  }

  const tabs: Array<{
    id: DetailTab;
    label: string;
    icon: typeof UtensilsCrossed;
  }> = [
    { id: 'recipe', label: t.scaling.tabRecipe, icon: UtensilsCrossed },
    { id: 'scale', label: t.scaling.tabScale, icon: SlidersHorizontal },
    { id: 'nutrition', label: t.scaling.tabNutrition, icon: Flame },
  ];

  const checkedCount = checkedIds.size;
  const formattedScaleFactor = formatScaleFactor(scalingStatus.scaleFactor, language);
  const displayRawWeightG = scalingStatus.isScaled ? scaledRawWeightG : baseRawWeightG;
  const displayBakedWeightG = scalingStatus.isScaled
    ? scaledBakedWeightG
    : baseBakedWeightG;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-10">
      {/* Desktop: Portal contextual 3-tab controls directly into the permanent Forest Green sidebar */}
      <SidebarContextPortal>
        <div className="border-t border-white/15 pt-5 space-y-4">
          <div className="space-y-2 px-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B7E4C7]/70">
              {t.scaling.tabRecipe}
            </p>
            <h2 className="text-sm font-bold leading-snug text-white">
              {recipe.nombre}
            </h2>
            {scalingStatus.isScaled && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tabular-nums text-[#D8F3DC]">
                <SlidersHorizontal className="h-3 w-3 text-[#B7E4C7]" />
                <span>
                  {t.scaling.activeScaleChip}: {formattedScaleFactor}
                </span>
              </span>
            )}
          </div>

          <nav aria-label="Recipe views" className="flex flex-col gap-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white font-semibold text-[#1B4332] shadow-sm'
                      : 'font-medium text-white/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#2D6A4F]' : 'text-[#B7E4C7]'
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Quiet Action Group */}
          <div className="space-y-1 border-t border-white/12 pt-3">
            <button
              type="button"
              onClick={() => onEditRecipe(recipe)}
              className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Edit3 className="h-4 w-4 text-[#B7E4C7]" />
              <span>{t.common.edit}</span>
            </button>

            <button
              type="button"
              onClick={() => onCreateVariation(recipe, items)}
              className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <GitBranch className="h-4 w-4 text-[#B7E4C7]" />
              <span className="truncate">{t.organization.createVariation}</span>
            </button>

            <button
              type="button"
              disabled={duplicating}
              onClick={() => void handleRailDuplicate()}
              className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <Copy className="h-4 w-4 text-[#B7E4C7]" />
              <span>{duplicating ? t.recipes.duplicating : t.recipes.duplicate}</span>
            </button>

            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleRailDelete()}
              className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-medium text-white/70 transition-colors hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t.common.delete}</span>
            </button>
          </div>
        </div>
      </SidebarContextPortal>

      {/* Mobile / Tablet (< lg): Back + quick actions and compact Forest Green 3-tab pill capsule */}
      <div className="space-y-3 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-semibold text-[#52606D] transition-colors hover:bg-white/80 hover:text-[#1B4332] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#2D6A4F]" />
            <span>{t.editor.backToRecipes}</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEditRecipe(recipe)}
              title={t.common.edit}
              aria-label={t.common.edit}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#E3E8E2] bg-white text-[#1F2933] hover:border-[#2D6A4F]/50 cursor-pointer"
            >
              <Edit3 className="h-4 w-4 text-[#2D6A4F]" />
            </button>
            <button
              type="button"
              onClick={() => onCreateVariation(recipe, items)}
              title={t.organization.createVariation}
              aria-label={t.organization.createVariation}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#E3E8E2] bg-white text-[#1F2933] hover:border-[#2D6A4F]/50 cursor-pointer"
            >
              <GitBranch className="h-4 w-4 text-[#2D6A4F]" />
            </button>
            <button
              type="button"
              disabled={duplicating}
              onClick={() => void handleRailDuplicate()}
              title={t.recipes.duplicate}
              aria-label={t.recipes.duplicate}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#E3E8E2] bg-white text-[#1F2933] hover:border-[#2D6A4F]/50 disabled:opacity-50 cursor-pointer"
            >
              <Copy className="h-4 w-4 text-[#52606D]" />
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleRailDelete()}
              title={t.common.delete}
              aria-label={t.common.delete}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#E3E8E2] bg-white text-[#7B8794] hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav
          aria-label="Recipe views"
          className="flex items-center gap-1 overflow-x-auto rounded-full bg-[#1B4332] p-1 shadow-sm"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex min-h-[38px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white font-semibold text-[#1B4332] shadow-sm'
                    : 'font-medium text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? 'text-[#2D6A4F]' : 'text-[#B7E4C7]'
                  }`}
                />
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ==================== FOCUSED SINGLE-TASK MAIN PANEL ==================== */}
      <div className="min-w-0 space-y-6">
        {/* Global detail banners */}
        {loadError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{loadError}</span>
          </div>
        )}

        {createdCopy && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B7E4C7] bg-[#E7F0EA] px-4 py-3.5 text-sm text-[#1B4332]"
          >
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2D6A4F]" />
              <span>
                {t.scaling.saveCopySuccess} <strong>{createdCopy.nombre}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenRecipe(createdCopy)}
              className="rounded-full bg-[#1B4332] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer"
            >
              {t.scaling.openNewCopy}
            </button>
          </div>
        )}

        {migrationNotice && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{migrationNotice}</span>
          </div>
        )}

        {loadingItems ? (
          <div className="rounded-2xl border border-[#E3E8E2] bg-white p-12 text-center text-sm text-[#616E7C] shadow-xs">
            {t.common.loading}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD7D0] bg-white px-6 py-14 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
              <UtensilsCrossed className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#1F2933]">
              {t.scaling.noIngredientsTitle}
            </h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-[#616E7C]">
              {t.scaling.noIngredientsSubtitle}
            </p>
            <button
              type="button"
              onClick={() => onEditRecipe(recipe)}
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] cursor-pointer"
            >
              <Edit3 className="h-4 w-4" />
              <span>{t.scaling.editToAddIngredients}</span>
            </button>
          </div>
        ) : activeTab === 'recipe' ? (
          /* ==================== SUB-VIEW 1: RECIPE (CALM KITCHEN READING) ==================== */
          <div className="space-y-6">
            {/* Clean White Card Header */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              {/* Optional Lab status + Category + 1-click Promote */}
              {(recipeInLab || recipe.categoria) && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {recipeInLab && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                          recipe.estado === 'testing'
                            ? 'border border-amber-200/80 bg-amber-50 text-amber-900'
                            : 'border border-sky-200/80 bg-sky-50 text-sky-900'
                        }`}
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        <span>{t.organization.statuses[recipe.estado]}</span>
                      </span>
                    )}

                    {recipe.categoria && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F5F1] px-3 py-1 text-xs font-medium text-[#52606D]">
                        <Tag className="h-3.5 w-3.5 text-[#2D6A4F]" />
                        <span>{t.organization.categories[recipe.categoria]}</span>
                      </span>
                    )}
                  </div>

                  {recipeInLab && (
                    <button
                      type="button"
                      disabled={promoting}
                      onClick={async () => {
                        setPromoting(true);
                        try {
                          await onPromoteRecipe(recipe);
                        } finally {
                          setPromoting(false);
                        }
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#2D6A4F]/40 bg-[#E7F0EA] px-3.5 py-1 text-xs font-semibold text-[#1B4332] transition-colors hover:bg-[#D7E8DD] disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2D6A4F]" />
                      <span>{t.organization.promoteToApproved}</span>
                    </button>
                  )}
                </div>
              )}

              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
                  {recipe.nombre}
                </h1>
                {recipe.etiqueta_version && (
                  <p className="mt-1 text-sm font-semibold text-[#2D6A4F]">
                    {recipe.etiqueta_version}
                  </p>
                )}
                {recipe.descripcion && (
                  <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#52606D]">
                    {recipe.descripcion}
                  </p>
                )}
              </div>

              {recipe.notas_variacion && (
                <div className="rounded-xl border border-[#E3E8E2] bg-[#F7F8F5] px-4 py-3 text-sm leading-relaxed text-[#52606D]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
                    {t.organization.variationNotesLabel.replace(/\s*\([^)]*\)$/, '')}
                  </p>
                  <p className="mt-1 text-[#1F2933]">{recipe.notas_variacion}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E3E8E2] bg-[#F7F8F5] px-3.5 py-1.5 text-xs font-medium text-[#1F2933]">
                  <Scale className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span>{t.recipes.rawWeight}:</span>
                  <strong className="font-mono tabular-nums">
                    {formatGrams(displayRawWeightG, language)}
                  </strong>
                </span>

                {displayBakedWeightG !== null && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F0EA] px-3.5 py-1.5 text-xs font-semibold text-[#1B4332]">
                    <span>{t.recipes.bakedWeight}:</span>
                    <strong className="font-mono tabular-nums">
                      {formatGrams(displayBakedWeightG, language)}
                    </strong>
                  </span>
                )}

                {tempDisplay && (
                  <button
                    type="button"
                    onClick={toggleTempUnit}
                    title={`${tempDisplay.tooltip} — ${t.temperature.cardBadgeTooltip}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-[#F7F8F5] px-3.5 py-1.5 text-xs font-medium text-[#1B4332] transition-colors hover:border-[#2D6A4F] hover:bg-[#E7F0EA] cursor-pointer"
                  >
                    <Thermometer className="h-3.5 w-3.5 text-[#2D6A4F]" />
                    <span className="font-mono font-semibold tabular-nums">
                      {tempDisplay.primary}
                    </span>
                    <span className="text-[#616E7C]">·</span>
                    <span className="font-mono tabular-nums text-[#52606D]">
                      {tempDisplay.secondary}
                    </span>
                  </button>
                )}
              </div>
            </section>

            {/* Single calm banner if batch is currently scaled */}
            {scalingStatus.isScaled && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B7E4C7] bg-[#E7F0EA] px-4 py-3 text-sm text-[#1B4332]">
                <span className="font-medium">
                  {t.scaling.showingScaledBanner} ({formattedScaleFactor})
                </span>
                <button
                  type="button"
                  onClick={handleResetToOneX}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-[#1B4332] shadow-2xs transition-colors hover:bg-[#F7F8F5] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span>{t.scaling.returnToOneX}</span>
                </button>
              </div>
            )}

            {/* Calm Single-Column Ingredients Card */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-bold text-[#1F2933]">
                    {language === 'es' ? 'Ingredientes' : 'Ingredients'}
                  </h2>
                  <span className="rounded-full bg-[#E7F0EA] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#1B4332]">
                    {items.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowTechnicalCodes((prev) => !prev)}
                    className="text-xs font-medium text-[#52606D] underline decoration-[#CBD5CE] underline-offset-2 hover:text-[#1B4332] cursor-pointer"
                  >
                    {showTechnicalCodes
                      ? t.editor.hideTechnicalCodes
                      : t.editor.showTechnicalCodes}
                  </button>

                  <button
                    type="button"
                    onClick={() => setChecklistMode((prev) => !prev)}
                    aria-pressed={checklistMode}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      checklistMode
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-[#DCE5DF] bg-[#F7F8F5] text-[#1F2933] hover:border-[#2D6A4F]'
                    }`}
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    <span>{t.scaling.checklistToggle}</span>
                  </button>
                </div>
              </div>

              {/* Checklist progress bar */}
              {checklistMode && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3E8E2] bg-[#F7F8F5] px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold tabular-nums text-[#1B4332]">
                      {checkedCount} / {scaledItems.length}
                    </span>
                    <span className="text-[#52606D]">
                      {t.scaling.checklistProgress}
                    </span>
                  </div>
                  {checkedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCheckedIds(new Set())}
                      className="font-semibold text-[#2D6A4F] hover:text-[#1B4332] cursor-pointer"
                    >
                      {t.scaling.clearChecks}
                    </button>
                  )}
                </div>
              )}

              {/* Clean ingredient rows */}
              <ul className="divide-y divide-[#EDF1EC]">
                {scaledItems.map((entry) => {
                  const { item, baseGrams, scaledGrams } = entry;
                  const displayName = getIngredientDisplayName(item.ingredient, language);
                  const isTca = item.source_type === 'tca';
                  const isChecked = checkedIds.has(item.localId);
                  const activeGrams = scalingStatus.isScaled ? scaledGrams : baseGrams;

                  return (
                    <li
                      key={item.localId}
                      onClick={
                        checklistMode ? () => toggleChecked(item.localId) : undefined
                      }
                      className={`flex items-center justify-between gap-4 py-3.5 transition-opacity ${
                        checklistMode ? 'cursor-pointer' : ''
                      } ${isChecked ? 'opacity-55' : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {checklistMode && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleChecked(item.localId);
                            }}
                            aria-pressed={isChecked}
                            aria-label={displayName}
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                              isChecked
                                ? 'border-[#1B4332] bg-[#1B4332] text-white'
                                : 'border-[#BCC8C0] bg-white hover:border-[#2D6A4F]'
                            }`}
                          >
                            {isChecked && <Check className="h-3.5 w-3.5" />}
                          </button>
                        )}

                        <div className="min-w-0">
                          <p
                            className={`text-sm sm:text-base font-medium text-[#1F2933] ${
                              isChecked ? 'line-through' : ''
                            }`}
                          >
                            {displayName}
                          </p>

                          {(showTechnicalCodes || item.ingredient.marca_proveedor) && (
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {showTechnicalCodes && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    isTca
                                      ? 'bg-[#E7F0EA] text-[#2D6A4F]'
                                      : 'border border-amber-200/80 bg-amber-50 text-amber-900'
                                  }`}
                                >
                                  {isTca ? (
                                    <BookOpen className="h-3 w-3" />
                                  ) : (
                                    <Package className="h-3 w-3" />
                                  )}
                                  {isTca
                                    ? `${t.common.tcaSource}${
                                        item.ingredient.codigo_inn
                                          ? ` #${item.ingredient.codigo_inn}`
                                          : ''
                                      }`
                                    : t.common.customSource}
                                </span>
                              )}
                              {item.ingredient.marca_proveedor && (
                                <span className="text-xs text-[#616E7C]">
                                  {item.ingredient.marca_proveedor}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="shrink-0 font-mono text-sm sm:text-base font-semibold tabular-nums text-[#1F2933]">
                        {formatGrams(activeGrams, language)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Recipe Variations & Family Card */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-[#2D6A4F]" />
                  <h2 className="text-base sm:text-lg font-bold text-[#1F2933]">
                    {t.organization.familySectionTitle}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => onCreateVariation(recipe, items)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#2D6A4F]/40 bg-[#E7F0EA] px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#1B4332] transition-colors hover:bg-[#D7E8DD] cursor-pointer"
                >
                  <GitBranch className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span>{t.organization.createVariation}</span>
                </button>
              </div>

              {family.relatedCount > 0 && (
                <div className="space-y-3">
                  {family.parentRecipe && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#616E7C]">
                        {t.organization.familyParentLabel}
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenRecipe(family.parentRecipe!)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E3E8E2] bg-[#F7F8F5] px-4 py-3 text-left transition-colors hover:border-[#2D6A4F]/50 hover:bg-[#E7F0EA]/60 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#1F2933]">
                            {family.parentRecipe.nombre}
                          </p>
                          {family.parentRecipe.etiqueta_version && (
                            <p className="text-xs text-[#2D6A4F]">
                              {family.parentRecipe.etiqueta_version}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#52606D]">
                          {formatGrams(
                            Number(family.parentRecipe.peso_crudo_total_g) || 0,
                            language
                          )}
                        </span>
                      </button>
                    </div>
                  )}

                  {family.siblings.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#616E7C]">
                        {t.organization.familySiblingsLabel}
                      </p>
                      <div className="space-y-2">
                        {family.siblings.map((sib) => (
                          <button
                            key={sib.id}
                            type="button"
                            onClick={() => onOpenRecipe(sib)}
                            className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E3E8E2] bg-[#F7F8F5] px-4 py-3 text-left transition-colors hover:border-[#2D6A4F]/50 hover:bg-[#E7F0EA]/60 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#1F2933]">
                                {sib.nombre}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                                {sib.etiqueta_version && (
                                  <span className="font-medium text-[#2D6A4F]">
                                    {sib.etiqueta_version}
                                  </span>
                                )}
                                {isLabRecipe(sib) && (
                                  <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                                    {t.organization.statuses[sib.estado]}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#52606D]">
                              {formatGrams(Number(sib.peso_crudo_total_g) || 0, language)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {family.children.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#616E7C]">
                        {t.organization.familyChildrenLabel}
                      </p>
                      <div className="space-y-2">
                        {family.children.map((child) => (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => onOpenRecipe(child)}
                            className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E3E8E2] bg-[#F7F8F5] px-4 py-3 text-left transition-colors hover:border-[#2D6A4F]/50 hover:bg-[#E7F0EA]/60 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#1F2933]">
                                {child.nombre}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                                {child.etiqueta_version && (
                                  <span className="font-medium text-[#2D6A4F]">
                                    {child.etiqueta_version}
                                  </span>
                                )}
                                {isLabRecipe(child) && (
                                  <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                                    {t.organization.statuses[child.estado]}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#52606D]">
                              {formatGrams(Number(child.peso_crudo_total_g) || 0, language)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        ) : activeTab === 'scale' ? (
          /* ==================== SUB-VIEW 2: SCALE BATCH ==================== */
          <div className="space-y-6">
            {/* Card 1: Scaling Controls */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#2D6A4F]" />
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#1F2933]">
                    {t.scaling.controlsTitle}
                  </h1>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1B4332] px-3.5 py-1 font-mono text-xs font-bold tabular-nums text-white">
                    <span className="font-sans font-normal text-[#B7E4C7]">
                      {t.scaling.scaleFactorLabel}:
                    </span>
                    {scalingStatus.isValid ? formattedScaleFactor : '—'}
                  </span>

                  {(scalingStatus.isScaled || !scalingStatus.isValid) && (
                    <button
                      type="button"
                      onClick={handleResetToOneX}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#D6DFD8] bg-[#F7F8F5] px-3 py-1 text-xs font-semibold text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E7F0EA] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#2D6A4F]" />
                      <span>{t.scaling.resetToOneX}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Clean 2-column grid (no label wrapping) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                <div>
                  <label
                    htmlFor="anchor-ingredient-select"
                    className="block text-sm font-semibold text-[#1F2933]"
                  >
                    {t.scaling.anchorLabel}
                  </label>
                  <select
                    id="anchor-ingredient-select"
                    value={anchorId ?? ''}
                    onChange={(e) => handleAnchorChange(e.target.value)}
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                  >
                    {items
                      .filter((item) => item.cantidad_g > 0)
                      .map((item) => {
                        const label = getIngredientDisplayName(item.ingredient, language);
                        return (
                          <option key={item.localId} value={item.localId}>
                            {label} ({formatGrams(item.cantidad_g, language)})
                          </option>
                        );
                      })}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="anchor-target-grams"
                      className="text-sm font-semibold text-[#1F2933]"
                    >
                      {t.scaling.targetWeightShortLabel}
                    </label>
                    {activeAnchor && (
                      <span className="shrink-0 rounded-full bg-[#F3F5F1] px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums text-[#52606D]">
                        {t.scaling.anchorBaseLabel}:{' '}
                        {formatGrams(activeAnchor.cantidad_g, language)}
                      </span>
                    )}
                  </div>
                  <div className="relative mt-2">
                    <input
                      id="anchor-target-grams"
                      type="number"
                      step="any"
                      min="0.1"
                      inputMode="decimal"
                      value={targetWeightInput}
                      onChange={(e) => setTargetWeightInput(e.target.value)}
                      placeholder={t.scaling.targetWeightPlaceholder}
                      className={`min-h-[44px] w-full rounded-xl border bg-white py-2.5 pl-4 pr-10 font-mono text-base font-bold tabular-nums text-[#1B4332] focus:outline-none focus:ring-2 ${
                        !scalingStatus.isValid
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                          : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#616E7C]">
                      g
                    </span>
                  </div>
                </div>
              </div>

              {!scalingStatus.isValid && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {t.scaling.validationTargetPositive}
                </p>
              )}

              {/* Quick multiplier chips */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#52606D]">
                  {t.scaling.quickMultipliersLabel}:
                </span>
                {QUICK_SCALE_MULTIPLIERS.map((mult) => {
                  const isActive =
                    scalingStatus.isValid &&
                    Math.abs(scalingStatus.scaleFactor - mult) < 0.005;
                  return (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => handleQuickMultiplier(mult)}
                      className={`min-h-[38px] rounded-full border px-3.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#DCE5DF] bg-[#F7F8F5] text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E7F0EA]'
                      }`}
                    >
                      {formatScaleFactor(mult, language)}
                    </button>
                  );
                })}
              </div>

              {/* Single concise non-destructive & oven-temperature helper */}
              <p className="border-t border-[#EDF1EC] pt-3.5 text-xs leading-relaxed text-[#616E7C]">
                {t.scaling.controlsHelperConcise}
              </p>
            </section>

            {/* Discrete Egg Weighing Tip */}
            {showEggWeighingTip && (
              <div
                role="note"
                className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/75 p-4 text-xs text-amber-950"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Egg className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-amber-900">
                    {t.scaling.eggTipTitle}
                  </p>
                  <p className="mt-0.5 leading-relaxed text-amber-800">
                    {t.scaling.eggTipBody}
                  </p>
                </div>
              </div>
            )}

            {/* Card 2: Batch Ingredients Table */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-bold text-[#1F2933]">
                    {t.scaling.ingredientsHeading}
                  </h2>
                  <span className="rounded-full bg-[#E7F0EA] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#1B4332]">
                    {formatGrams(scaledRawWeightG, language)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowBakersPercent((prev) => !prev)}
                  aria-pressed={showBakersPercent}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    showBakersPercent
                      ? 'border-[#1B4332] bg-[#1B4332] text-white'
                      : 'border-[#DCE5DF] bg-[#F7F8F5] text-[#1F2933] hover:border-[#2D6A4F]'
                  }`}
                >
                  <Percent className="h-3.5 w-3.5" />
                  <span>{t.scaling.bakersPercentToggle}</span>
                </button>
              </div>

              {/* Desktop Smart Table (hides redundant Scaled & Diff columns at 1x) */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E3E8E2] text-xs font-semibold uppercase tracking-wider text-[#52606D]">
                      <th className="pb-3 pr-3">{t.scaling.colIngredient}</th>
                      <th className="pb-3 px-2 text-right">
                        {scalingStatus.isScaled
                          ? t.scaling.colBase
                          : t.scaling.colBaseWeight}
                      </th>
                      {scalingStatus.isScaled && (
                        <>
                          <th className="pb-3 px-2 text-right text-[#1B4332]">
                            {t.scaling.colScaled}
                          </th>
                          <th className="pb-3 px-2 text-right">
                            {t.scaling.colDiff}
                          </th>
                        </>
                      )}
                      {showBakersPercent && (
                        <th className="pb-3 pl-2 text-right">
                          {t.scaling.colBakersPercent}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1EC] text-sm sm:text-base">
                    {scaledItems.map((entry) => {
                      const { item, baseGrams, scaledGrams, deltaGrams } = entry;
                      const isAnchor = item.localId === anchorId;
                      const displayName = getIngredientDisplayName(
                        item.ingredient,
                        language
                      );
                      const pct = bakersPercentages?.[item.localId] ?? null;

                      return (
                        <tr
                          key={item.localId}
                          className={
                            isAnchor && scalingStatus.isScaled
                              ? 'bg-[#E7F0EA]/45'
                              : 'hover:bg-[#F7F8F5]/80'
                          }
                        >
                          <td className="py-3.5 pr-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-[#1F2933]">
                                {displayName}
                              </span>
                              {isAnchor && (
                                <span className="rounded-full bg-[#E7F0EA] px-2.5 py-0.5 text-xs font-semibold text-[#1B4332]">
                                  {t.scaling.anchorBadge}
                                </span>
                              )}
                            </div>
                          </td>

                          <td
                            className={`py-3.5 px-2 text-right font-mono tabular-nums ${
                              scalingStatus.isScaled
                                ? 'text-sm text-[#52606D]'
                                : 'font-semibold text-[#1F2933]'
                            }`}
                          >
                            {formatGrams(baseGrams, language)}
                          </td>

                          {scalingStatus.isScaled && (
                            <>
                              <td className="py-3.5 px-2 text-right font-mono font-bold tabular-nums text-[#1B4332]">
                                {formatGrams(scaledGrams, language)}
                              </td>

                              <td
                                className={`py-3.5 px-2 text-right font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                                  deltaGrams > 0.05
                                    ? 'text-[#2D6A4F]'
                                    : deltaGrams < -0.05
                                      ? 'text-amber-700'
                                      : 'text-[#616E7C]'
                                }`}
                              >
                                {formatSignedGrams(deltaGrams, language)}
                              </td>
                            </>
                          )}

                          {showBakersPercent && (
                            <td className="py-3.5 pl-2 text-right font-mono text-sm font-semibold tabular-nums text-[#1F2933]">
                              {pct !== null ? formatPercent(pct, language) : '—'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="space-y-2.5 sm:hidden">
                {scaledItems.map((entry) => {
                  const { item, baseGrams, scaledGrams, deltaGrams } = entry;
                  const isAnchor = item.localId === anchorId;
                  const displayName = getIngredientDisplayName(
                    item.ingredient,
                    language
                  );
                  const pct = bakersPercentages?.[item.localId] ?? null;

                  return (
                    <div
                      key={item.localId}
                      className={`rounded-xl border p-3.5 ${
                        isAnchor && scalingStatus.isScaled
                          ? 'border-[#2D6A4F]/40 bg-[#E7F0EA]/45'
                          : 'border-[#E3E8E2] bg-[#F7F8F5]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1F2933]">
                            {displayName}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {isAnchor && (
                              <span className="rounded-full bg-[#E7F0EA] px-2.5 py-0.5 text-xs font-semibold text-[#1B4332]">
                                {t.scaling.anchorBadge}
                              </span>
                            )}
                            {showBakersPercent && pct !== null && (
                              <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[#1F2933]">
                                {formatPercent(pct, language)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          {scalingStatus.isScaled ? (
                            <>
                              <p className="font-mono text-base font-bold tabular-nums text-[#1B4332]">
                                {formatGrams(scaledGrams, language)}
                              </p>
                              <p className="font-mono text-xs tabular-nums text-[#616E7C]">
                                {t.scaling.anchorBaseLabel}:{' '}
                                {formatGrams(baseGrams, language)}
                              </p>
                              <p
                                className={`font-mono text-xs font-semibold tabular-nums ${
                                  deltaGrams > 0.05
                                    ? 'text-[#2D6A4F]'
                                    : deltaGrams < -0.05
                                      ? 'text-amber-700'
                                      : 'text-[#616E7C]'
                                }`}
                              >
                                {formatSignedGrams(deltaGrams, language)}
                              </p>
                            </>
                          ) : (
                            <p className="font-mono text-base font-semibold tabular-nums text-[#1F2933]">
                              {formatGrams(baseGrams, language)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Clean Save as New Copy Primary CTA */}
              <div className="flex justify-end border-t border-[#EDF1EC] pt-4">
                <button
                  type="button"
                  disabled={!scalingStatus.isValid}
                  onClick={openSaveCopyModal}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1B4332] px-5 py-2.5 text-sm sm:text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <CopyPlus className="h-4 w-4 text-[#B7E4C7]" />
                  <span>{t.scaling.saveAsNewCopy}</span>
                </button>
              </div>
            </section>
          </div>
        ) : (
          /* ==================== SUB-VIEW 3: NUTRITION (SPACIOUS FULL-WIDTH) ==================== */
          <div className="space-y-5">
            {scalingStatus.isScaled && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B7E4C7] bg-[#E7F0EA] px-4 py-3 text-sm text-[#1B4332]">
                <span className="font-medium">
                  {t.scaling.scaledNutritionBanner} ({formattedScaleFactor})
                </span>
                <button
                  type="button"
                  onClick={handleResetToOneX}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-[#1B4332] shadow-2xs transition-colors hover:bg-[#F7F8F5] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span>{t.scaling.returnToOneX}</span>
                </button>
              </div>
            )}

            <NutritionPreview
              layout="full"
              result={nutritionResult}
              recipeName={
                scalingStatus.isScaled
                  ? `${recipe.nombre} (${formattedScaleFactor})`
                  : recipe.nombre
              }
              servingName={recipe.nombre_porcion}
              extraMathNote={t.scaling.nutritionInvariantNote}
            />
          </div>
        )}
      </div>

      {/* SAVE AS NEW RECIPE COPY MODAL */}
      {saveCopyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-copy-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F2933]/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[#E3E8E2] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F0EA] text-[#1B4332]">
                  <CopyPlus className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="save-copy-modal-title"
                    className="text-base font-bold text-[#1F2933]"
                  >
                    {t.scaling.saveCopyModalTitle}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSaveCopyOpen(false)}
                aria-label={t.common.close}
                className="rounded-lg p-1.5 text-[#616E7C] hover:bg-[#F3F5F1] hover:text-[#1F2933] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCopy} className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-[#52606D]">
                {t.scaling.saveCopyModalSubtitle}
              </p>

              {copyError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{copyError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="copy-recipe-name"
                  className="block text-sm font-semibold text-[#1F2933]"
                >
                  {t.scaling.saveCopyNameLabel}{' '}
                  <span className="text-rose-600" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id="copy-recipe-name"
                  type="text"
                  required
                  value={copyName}
                  onChange={(e) => setCopyName(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2.5 text-sm text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#E3E8E2] bg-[#F7F8F5] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#52606D]">
                    {t.scaling.saveCopySummaryWeight}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#1F2933]">
                    {formatGrams(scaledRawWeightG, language)} ({formattedScaleFactor})
                  </span>
                </div>

                {scaledBakedWeightG !== null && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#52606D]">
                      {t.scaling.saveCopySummaryBaked}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#1F2933]">
                      {formatGrams(scaledBakedWeightG, language)}
                    </span>
                  </div>
                )}

                {tempDisplay && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#52606D]">
                      {t.scaling.saveCopySummaryTemp}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#1B4332]">
                      {tempDisplay.primary} · {tempDisplay.secondary}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSaveCopyOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#D6DFD8] bg-white px-4 py-2 text-sm font-medium text-[#52606D] hover:bg-[#F7F8F5] cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingCopy}
                  className="min-h-[44px] rounded-xl bg-[#1B4332] px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {savingCopy ? t.scaling.saveCopySaving : t.scaling.saveCopySubmit}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
