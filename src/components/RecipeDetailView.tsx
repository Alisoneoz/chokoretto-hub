import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  CopyPlus,
  Edit3,
  Egg,
  Eye,
  Info,
  Package,
  Percent,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Thermometer,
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
import {
  formatCanonicalTemperaturePair,
  isMissingTempColumnError,
} from '../lib/temperature';
import type {
  Recipe,
  RecipeEditorItem,
  RecipeIngredientRow,
  RecipeInsert,
  UnifiedIngredient,
} from '../types/database';
import { NutritionPreview } from './NutritionPreview';

interface RecipeDetailViewProps {
  userId: string;
  recipe: Recipe;
  allIngredients: UnifiedIngredient[];
  onBack: () => void;
  onEditRecipe: (recipe: Recipe) => void;
  onCopyCreated: (newRecipe: Recipe, ingredientCount: number) => void;
  onOpenRecipe: (recipe: Recipe) => void;
}

/**
 * Recipe Detail & Non-Destructive Anchor-Ingredient Scaling View.
 * - Scales all ingredients dynamically against any chosen anchor ingredient (defaults to flour or heaviest).
 * - Preserves oven temperature (`temp_horno_c`) strictly unchanged when scaling or saving a copy.
 * - Optional Baker's Percentage (%) view and Production Checklist mode.
 * - Live read-only Nutrition Facts preview confirming per-100 g invariance.
 */
export function RecipeDetailView({
  userId,
  recipe,
  allIngredients,
  onBack,
  onEditRecipe,
  onCopyCreated,
  onOpenRecipe,
}: RecipeDetailViewProps) {
  const { language, t } = useLanguage();
  const { unit: preferredTempUnit, toggleUnit: toggleTempUnit } = useTemperatureUnit();

  const [items, setItems] = useState<RecipeEditorItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Non-destructive scaling state
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [targetWeightInput, setTargetWeightInput] = useState<string>('');

  // Optional view toggles
  const [showBakersPercent, setShowBakersPercent] = useState(false);
  const [checklistMode, setChecklistMode] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());

  // Mobile floating nutrition preview sheet
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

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
        peso_crudo_total_g: persistedRawWeight,
        peso_horneado_final_g: persistedBakedWeight,
        temp_horno_c: canonicalTempC,
        nombre_porcion: recipe.nombre_porcion,
        peso_porcion_g: Number(recipe.peso_porcion_g) || 100,
        formato_etiqueta: recipe.formato_etiqueta || 'covenin',
      };

      let usedMigrationFallback = false;
      let { data, error } = await supabase
        .from('recipes')
        .insert(insertPayload)
        .select('*')
        .single();

      if (error && isMissingTempColumnError(error)) {
        usedMigrationFallback = true;
        const { temp_horno_c: _omitted, ...fallbackPayload } = insertPayload;
        const retryRes = await supabase
          .from('recipes')
          .insert(fallbackPayload)
          .select('*')
          .single();
        data = retryRes.data;
        error = retryRes.error;
      }

      if (error) throw error;

      const rawSaved = data as Partial<Recipe>;
      const savedCopy: Recipe = {
        ...(rawSaved as Recipe),
        temp_horno_c: parseNullableNumber(rawSaved.temp_horno_c),
      };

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

      if (usedMigrationFallback) {
        setMigrationNotice(t.temperature.migrationPendingNotice);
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

  const checkedCount = checkedIds.size;

  return (
    <div className="pb-20 lg:pb-6">
      {/* Top action bar */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-sm font-medium text-[#1F2933] hover:bg-[#F7F9F7] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#2D6A4F]" />
            <span>{t.editor.backToRecipes}</span>
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[#1F2933] sm:text-2xl">
                {recipe.nombre}
              </h1>
              <span className="inline-flex items-center rounded-full bg-[#E9F2ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#2D6A4F]">
                {t.scaling.previewBadge}
              </span>
            </div>
            {recipe.descripcion && (
              <p className="mt-0.5 text-xs text-[#52606D] sm:text-sm">
                {recipe.descripcion}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onEditRecipe(recipe)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-sm font-semibold text-[#1F2933] transition-colors hover:border-[#2D6A4F] hover:bg-[#F7F9F7] cursor-pointer"
          >
            <Edit3 className="h-4 w-4 text-[#2D6A4F]" />
            <span>{t.common.edit}</span>
          </button>

          <button
            type="button"
            disabled={items.length === 0 || !scalingStatus.isValid}
            onClick={openSaveCopyModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <CopyPlus className="h-4 w-4 text-[#B7E4C7]" />
            <span>{t.scaling.saveAsNewCopy}</span>
          </button>
        </div>
      </div>

      {/* Summary chips row */}
      <div className="mb-6 flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#52606D] shadow-2xs">
          <Scale className="h-3.5 w-3.5 text-[#2D6A4F]" />
          <span>{t.scaling.baseWeightChip}:</span>
          <strong className="font-mono text-[#1F2933]">
            {formatGrams(baseRawWeightG, language)}
          </strong>
        </span>

        <span
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium shadow-2xs ${
            scalingStatus.isScaled
              ? 'border-[#2D6A4F] bg-[#E9F2ED] text-[#1B4332]'
              : 'border-[#DCE5DF] bg-white text-[#52606D]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#2D6A4F]" />
          <span>{t.scaling.scaledWeightChip}:</span>
          <strong className="font-mono text-[#1B4332]">
            {formatGrams(scaledRawWeightG, language)}
          </strong>
          {scalingStatus.isScaled && (
            <span className="rounded-full bg-[#1B4332] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
              {formatScaleFactor(scalingStatus.scaleFactor, language)}
            </span>
          )}
        </span>

        {baseBakedWeightG !== null && scaledBakedWeightG !== null && (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#52606D] shadow-2xs">
            <span>{t.scaling.bakedWeightChip}:</span>
            <strong className="font-mono text-[#1F2933]">
              {scalingStatus.isScaled
                ? `${formatGrams(baseBakedWeightG, language)} → ${formatGrams(
                    scaledBakedWeightG,
                    language
                  )}`
                : formatGrams(baseBakedWeightG, language)}
            </strong>
          </span>
        )}

        {tempDisplay && (
          <div className="inline-flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleTempUnit}
              title={`${tempDisplay.tooltip} — ${t.temperature.cardBadgeTooltip}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#1B4332] shadow-2xs transition-colors hover:border-[#2D6A4F] hover:bg-[#E9F2ED] cursor-pointer"
            >
              <Thermometer className="h-3.5 w-3.5 text-[#2D6A4F]" />
              <span className="font-mono font-semibold">{tempDisplay.primary}</span>
              <span className="text-[#616E7C]">·</span>
              <span className="font-mono text-[#52606D]">{tempDisplay.secondary}</span>
            </button>
            <span className="text-[11px] text-[#616E7C]">
              {t.scaling.tempUnchangedNote}
            </span>
          </div>
        )}
      </div>

      {/* Banners */}
      {loadError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{loadError}</span>
        </div>
      )}

      {createdCopy && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B7E4C7] bg-[#E9F2ED] px-4 py-3 text-sm text-[#1B4332]"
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
            className="rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer"
          >
            {t.scaling.openNewCopy}
          </button>
        </div>
      )}

      {migrationNotice && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{migrationNotice}</span>
        </div>
      )}

      {/* Split-screen layout: 7 cols scaling + ingredients (left), 5 cols sticky NutritionPreview (right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-7">
          {loadingItems ? (
            <div className="rounded-2xl border border-[#DCE5DF] bg-white p-10 text-center text-sm text-[#616E7C]">
              {t.common.loading}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD7D0] bg-white px-6 py-12 text-center shadow-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E9F2ED] text-[#1B4332]">
                <UtensilsCrossed className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-bold text-[#1F2933]">
                {t.scaling.noIngredientsTitle}
              </h2>
              <p className="mx-auto mt-1.5 max-w-sm text-xs text-[#616E7C]">
                {t.scaling.noIngredientsSubtitle}
              </p>
              <button
                type="button"
                onClick={() => onEditRecipe(recipe)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326] cursor-pointer"
              >
                <Edit3 className="h-4 w-4" />
                <span>{t.scaling.editToAddIngredients}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Anchor-Ingredient Scaling Controls Card */}
              <section className="rounded-2xl border border-[#DCE5DF] bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#2D6A4F]" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#2D6A4F]">
                      {t.scaling.controlsTitle}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#1B4332] px-3 py-1 font-mono text-xs font-bold text-white">
                      <span className="font-sans font-normal text-[#B7E4C7]">
                        {t.scaling.scaleFactorLabel}:
                      </span>
                      {scalingStatus.isValid
                        ? formatScaleFactor(scalingStatus.scaleFactor, language)
                        : '—'}
                    </span>

                    {(scalingStatus.isScaled || !scalingStatus.isValid) && (
                      <button
                        type="button"
                        onClick={handleResetToOneX}
                        className="inline-flex items-center gap-1 rounded-full border border-[#D4DFD8] bg-[#F7F9F7] px-2.5 py-1 text-xs font-semibold text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E9F2ED] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3 text-[#2D6A4F]" />
                        <span>{t.scaling.resetToOneX}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Anchor selector + Target grams input */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="anchor-ingredient-select"
                      className="block text-xs font-semibold text-[#1F2933]"
                    >
                      {t.scaling.anchorLabel}
                    </label>
                    <select
                      id="anchor-ingredient-select"
                      value={anchorId ?? ''}
                      onChange={(e) => handleAnchorChange(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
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

                  <div className="sm:col-span-5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="anchor-target-grams"
                        className="block text-xs font-semibold text-[#1F2933]"
                      >
                        {t.scaling.targetWeightLabel}
                      </label>
                      {activeAnchor && (
                        <span className="font-mono text-[11px] text-[#616E7C]">
                          {t.scaling.anchorBaseLabel}:{' '}
                          {formatGrams(activeAnchor.cantidad_g, language)}
                        </span>
                      )}
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="anchor-target-grams"
                        type="number"
                        step="any"
                        min="0.1"
                        inputMode="decimal"
                        value={targetWeightInput}
                        onChange={(e) => setTargetWeightInput(e.target.value)}
                        placeholder={t.scaling.targetWeightPlaceholder}
                        className={`w-full rounded-xl border bg-white py-2.5 pl-3.5 pr-9 font-mono text-sm font-bold text-[#1B4332] focus:outline-none focus:ring-2 ${
                          !scalingStatus.isValid
                            ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                            : 'border-[#D4DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#616E7C]">
                        g
                      </span>
                    </div>
                  </div>
                </div>

                {!scalingStatus.isValid && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {t.scaling.validationTargetPositive}
                  </p>
                )}

                {/* Quick multiplier chips */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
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
                        className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[#1B4332] bg-[#1B4332] text-white'
                            : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E9F2ED]'
                        }`}
                      >
                        {formatScaleFactor(mult, language)}
                      </button>
                    );
                  })}
                </div>

                <p className="flex items-start gap-1.5 border-t border-[#EDF2EE] pt-3 text-[11px] leading-relaxed text-[#616E7C]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                  <span>{t.scaling.nonDestructiveNote}</span>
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

              {/* Interactive Ingredients List */}
              <section className="rounded-2xl border border-[#DCE5DF] bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#2D6A4F]">
                      {t.scaling.ingredientsHeading}
                    </h2>
                    <span className="rounded-full bg-[#E9F2ED] px-2 py-0.5 text-xs font-semibold text-[#1B4332]">
                      {items.length}
                    </span>
                  </div>

                  {/* Baker's % & Production Checklist toggles */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBakersPercent((prev) => !prev)}
                      aria-pressed={showBakersPercent}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        showBakersPercent
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#1F2933] hover:border-[#2D6A4F]'
                      }`}
                    >
                      <Percent className="h-3.5 w-3.5" />
                      <span>{t.scaling.bakersPercentToggle}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setChecklistMode((prev) => !prev)}
                      aria-pressed={checklistMode}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        checklistMode
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#1F2933] hover:border-[#2D6A4F]'
                      }`}
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                      <span>{t.scaling.checklistToggle}</span>
                    </button>
                  </div>
                </div>

                {/* Production Checklist progress bar */}
                {checklistMode && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#1B4332]">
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

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#E4ECE7] text-[11px] font-bold uppercase tracking-wider text-[#52606D]">
                        {checklistMode && <th className="w-9 pb-2.5 pr-2" />}
                        <th className="pb-2.5 pr-3">{t.scaling.colIngredient}</th>
                        <th className="pb-2.5 px-2 text-right">{t.scaling.colBase}</th>
                        <th className="pb-2.5 px-2 text-right text-[#1B4332]">
                          {t.scaling.colScaled}
                        </th>
                        <th className="pb-2.5 px-2 text-right">{t.scaling.colDiff}</th>
                        {showBakersPercent && (
                          <th className="pb-2.5 pl-2 text-right">
                            {t.scaling.colBakersPercent}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2EE] text-sm">
                      {scaledItems.map((entry) => {
                        const { item, baseGrams, scaledGrams, deltaGrams } = entry;
                        const isAnchor = item.localId === anchorId;
                        const isChecked = checkedIds.has(item.localId);
                        const displayName = getIngredientDisplayName(
                          item.ingredient,
                          language
                        );
                        const isTca = item.source_type === 'tca';
                        const pct = bakersPercentages?.[item.localId] ?? null;

                        return (
                          <tr
                            key={item.localId}
                            onClick={
                              checklistMode
                                ? () => toggleChecked(item.localId)
                                : undefined
                            }
                            className={`transition-colors ${
                              checklistMode ? 'cursor-pointer' : ''
                            } ${
                              isAnchor
                                ? 'bg-[#E9F2ED]/50'
                                : 'hover:bg-[#F7F9F7]/70'
                            } ${isChecked ? 'opacity-60' : ''}`}
                          >
                            {checklistMode && (
                              <td className="py-3 pr-2 align-middle">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleChecked(item.localId);
                                  }}
                                  aria-pressed={isChecked}
                                  aria-label={displayName}
                                  className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                                    isChecked
                                      ? 'border-[#1B4332] bg-[#1B4332] text-white'
                                      : 'border-[#BCC8C0] bg-white hover:border-[#2D6A4F]'
                                  }`}
                                >
                                  {isChecked && <Check className="h-3.5 w-3.5" />}
                                </button>
                              </td>
                            )}

                            <td className="py-3 pr-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`font-semibold text-[#1F2933] ${
                                    isChecked ? 'line-through' : ''
                                  }`}
                                >
                                  {displayName}
                                </span>
                                {isAnchor && (
                                  <span className="rounded-full bg-[#1B4332] px-2 py-0.5 text-[10px] font-semibold text-white">
                                    {t.scaling.anchorBadge}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    isTca
                                      ? 'bg-[#E9F2ED] text-[#2D6A4F]'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                  }`}
                                >
                                  {isTca ? (
                                    <BookOpen className="h-2.5 w-2.5" />
                                  ) : (
                                    <Package className="h-2.5 w-2.5" />
                                  )}
                                  {isTca ? t.common.tcaSource : t.common.customSource}
                                </span>
                                {item.ingredient.marca_proveedor && (
                                  <span className="text-[11px] text-[#616E7C]">
                                    {item.ingredient.marca_proveedor}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-2 text-right font-mono tabular-nums text-[#52606D]">
                              {formatGrams(baseGrams, language)}
                            </td>

                            <td className="py-3 px-2 text-right font-mono tabular-nums font-bold text-[#1B4332]">
                              {formatGrams(scaledGrams, language)}
                            </td>

                            <td
                              className={`py-3 px-2 text-right font-mono tabular-nums text-xs font-semibold ${
                                deltaGrams > 0.05
                                  ? 'text-[#2D6A4F]'
                                  : deltaGrams < -0.05
                                    ? 'text-amber-700'
                                    : 'text-[#829AB1]'
                              }`}
                            >
                              {formatSignedGrams(deltaGrams, language)}
                            </td>

                            {showBakersPercent && (
                              <td className="py-3 pl-2 text-right font-mono tabular-nums text-xs font-semibold text-[#1F2933]">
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
                <div className="space-y-2.5 md:hidden">
                  {scaledItems.map((entry) => {
                    const { item, baseGrams, scaledGrams, deltaGrams } = entry;
                    const isAnchor = item.localId === anchorId;
                    const isChecked = checkedIds.has(item.localId);
                    const displayName = getIngredientDisplayName(
                      item.ingredient,
                      language
                    );
                    const isTca = item.source_type === 'tca';
                    const pct = bakersPercentages?.[item.localId] ?? null;

                    return (
                      <div
                        key={item.localId}
                        onClick={
                          checklistMode ? () => toggleChecked(item.localId) : undefined
                        }
                        className={`rounded-xl border p-3.5 transition-colors ${
                          checklistMode ? 'cursor-pointer' : ''
                        } ${
                          isAnchor
                            ? 'border-[#2D6A4F]/50 bg-[#E9F2ED]/50'
                            : 'border-[#E4ECE7] bg-[#F7F9F7]/50'
                        } ${isChecked ? 'opacity-60' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {checklistMode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleChecked(item.localId);
                                }}
                                aria-pressed={isChecked}
                                aria-label={displayName}
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border cursor-pointer ${
                                  isChecked
                                    ? 'border-[#1B4332] bg-[#1B4332] text-white'
                                    : 'border-[#BCC8C0] bg-white'
                                }`}
                              >
                                {isChecked && <Check className="h-3.5 w-3.5" />}
                              </button>
                            )}
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-semibold text-[#1F2933] leading-snug ${
                                  isChecked ? 'line-through' : ''
                                }`}
                              >
                                {displayName}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {isAnchor && (
                                  <span className="rounded-full bg-[#1B4332] px-2 py-0.5 text-[10px] font-semibold text-white">
                                    {t.scaling.anchorBadge}
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    isTca
                                      ? 'bg-[#E9F2ED] text-[#2D6A4F]'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                  }`}
                                >
                                  {isTca ? t.common.tcaSource : t.common.customSource}
                                </span>
                                {showBakersPercent && pct !== null && (
                                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1F2933] border border-[#DCE5DF]">
                                    {formatPercent(pct, language)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="font-mono text-base font-bold text-[#1B4332]">
                              {formatGrams(scaledGrams, language)}
                            </p>
                            <p className="font-mono text-[11px] text-[#616E7C]">
                              {t.scaling.anchorBaseLabel}: {formatGrams(baseGrams, language)}
                            </p>
                            <p
                              className={`font-mono text-[11px] font-semibold ${
                                deltaGrams > 0.05
                                  ? 'text-[#2D6A4F]'
                                  : deltaGrams < -0.05
                                    ? 'text-amber-700'
                                    : 'text-[#829AB1]'
                              }`}
                            >
                              {formatSignedGrams(deltaGrams, language)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>

        {/* RIGHT COLUMN (Desktop): Sticky Live Locked Nutrition Preview */}
        <div className="hidden lg:sticky lg:top-6 lg:block lg:col-span-5 space-y-3">
          <NutritionPreview
            result={nutritionResult}
            recipeName={
              scalingStatus.isScaled
                ? `${recipe.nombre} (${formatScaleFactor(
                    scalingStatus.scaleFactor,
                    language
                  )})`
                : recipe.nombre
            }
            servingName={recipe.nombre_porcion}
          />
          {items.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-[#52606D]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
              <span>{t.scaling.nutritionInvariantNote}</span>
            </p>
          )}
        </div>
      </div>

      {/* MOBILE FLOATING CTA: "View Label" / "Ver etiqueta" */}
      <div className="fixed bottom-5 right-5 z-30 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePreviewOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#1B4332] px-5 py-3 text-sm font-semibold text-white shadow-lg ring-2 ring-white transition-transform active:scale-95 cursor-pointer"
        >
          <Eye className="h-4 w-4 text-[#B7E4C7]" />
          <span>{t.editor.viewLabelMobile}</span>
        </button>
      </div>

      {/* MOBILE NUTRITION PREVIEW DRAWER */}
      {mobilePreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.preview.title}
          className="fixed inset-0 z-50 flex flex-col justify-end bg-[#1F2933]/55 backdrop-blur-[1px] lg:hidden"
        >
          <div className="max-h-[90vh] overflow-y-auto rounded-t-2xl bg-[#F7F9F7] p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#52606D]">
                {t.preview.subtitle}
              </span>
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(false)}
                className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2933] shadow-xs cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                {t.common.close}
              </button>
            </div>
            <NutritionPreview
              result={nutritionResult}
              recipeName={
                scalingStatus.isScaled
                  ? `${recipe.nombre} (${formatScaleFactor(
                      scalingStatus.scaleFactor,
                      language
                    )})`
                  : recipe.nombre
              }
              servingName={recipe.nombre_porcion}
            />
            {items.length > 0 && (
              <p className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-[#52606D]">
                {t.scaling.nutritionInvariantNote}
              </p>
            )}
          </div>
        </div>
      )}

      {/* SAVE AS NEW RECIPE COPY MODAL */}
      {saveCopyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-copy-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F2933]/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E4ECE7] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E9F2ED] text-[#1B4332]">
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
                className="rounded-lg p-1.5 text-[#616E7C] hover:bg-[#F7F9F7] hover:text-[#1F2933] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCopy} className="p-5 space-y-4">
              <p className="text-xs leading-relaxed text-[#52606D]">
                {t.scaling.saveCopyModalSubtitle}
              </p>

              {copyError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{copyError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="copy-recipe-name"
                  className="block text-sm font-medium text-[#1F2933]"
                >
                  {t.scaling.saveCopyNameLabel} *
                </label>
                <input
                  id="copy-recipe-name"
                  type="text"
                  required
                  value={copyName}
                  onChange={(e) => setCopyName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-sm text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>

              <div className="rounded-xl border border-[#E4ECE7] bg-[#F7F9F7] p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#52606D]">{t.scaling.saveCopySummaryWeight}</span>
                  <span className="font-mono font-semibold text-[#1F2933]">
                    {formatGrams(scaledRawWeightG, language)} (
                    {formatScaleFactor(scalingStatus.scaleFactor, language)})
                  </span>
                </div>

                {scaledBakedWeightG !== null && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#52606D]">{t.scaling.saveCopySummaryBaked}</span>
                    <span className="font-mono font-semibold text-[#1F2933]">
                      {formatGrams(scaledBakedWeightG, language)}
                    </span>
                  </div>
                )}

                {tempDisplay && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#52606D]">{t.scaling.saveCopySummaryTemp}</span>
                    <span className="font-mono font-semibold text-[#1B4332]">
                      {tempDisplay.primary} · {tempDisplay.secondary}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSaveCopyOpen(false)}
                  className="rounded-xl border border-[#D4DFD8] bg-white px-4 py-2 text-sm font-medium text-[#52606D] hover:bg-[#F7F9F7] cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingCopy}
                  className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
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
