import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Eye,
  HelpCircle,
  Package,
  Save,
  Thermometer,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import {
  calculateRecipeNutrition,
  formatNumberDisplay,
  getIngredientDisplayName,
  parseNullableNumber,
} from '../lib/nutrition';
import { supabase } from '../lib/supabase';
import {
  celsiusToFahrenheit,
  fahrenheitToCelsius,
  formatConversionSummary,
  formatTemperatureInputString,
  isMissingTempColumnError,
  isValidTemperature,
  parseTemperatureInput,
  roundCanonicalCelsius,
  type TemperatureUnit,
} from '../lib/temperature';
import type {
  CustomIngredient,
  Recipe,
  RecipeEditorItem,
  RecipeIngredientRow,
  RecipeInsert,
  UnifiedIngredient,
} from '../types/database';
import { CustomIngredientModal } from './CustomIngredientModal';
import { NutritionPreview, type ApplyFractionServingPayload } from './NutritionPreview';
import { UnifiedIngredientSearch } from './UnifiedIngredientSearch';

interface RecipeEditorProps {
  userId: string;
  recipe: Recipe | null;
  allIngredients: UnifiedIngredient[];
  onBack: () => void;
  onSaved: (savedRecipe: Recipe, ingredientCount?: number) => void;
  onCustomIngredientCreated: (
    saved: CustomIngredient,
    unified: UnifiedIngredient
  ) => void;
}

/**
 * Split-screen Recipe Editor:
 * - Left column: formulation metadata, baking yield & serving inputs, unified ingredient search, gram quantities.
 * - Right column (desktop): sticky live locked NutritionPreview.
 * - Mobile (< lg): floating "View Label" / "Ver etiqueta" button opening a full preview drawer.
 */
export function RecipeEditor({
  userId,
  recipe,
  allIngredients,
  onBack,
  onSaved,
  onCustomIngredientCreated,
}: RecipeEditorProps) {
  const { language, t } = useLanguage();
  const { unit: preferredTempUnit } = useTemperatureUnit();

  const initialTempC = parseNullableNumber(recipe?.temp_horno_c);

  const [nombre, setNombre] = useState(recipe?.nombre ?? '');
  const [descripcion, setDescripcion] = useState(recipe?.descripcion ?? '');
  const [bakedWeightInput, setBakedWeightInput] = useState(
    recipe?.peso_horneado_final_g !== null && recipe?.peso_horneado_final_g !== undefined
      ? String(recipe.peso_horneado_final_g)
      : ''
  );
  const [tempInputUnit, setTempInputUnit] = useState<TemperatureUnit>(preferredTempUnit);
  const [tempInput, setTempInput] = useState<string>(() => {
    if (initialTempC === null) return '';
    return preferredTempUnit === 'C'
      ? String(initialTempC)
      : formatTemperatureInputString(celsiusToFahrenheit(initialTempC));
  });
  const [nombrePorcion, setNombrePorcion] = useState(
    recipe?.nombre_porcion || (language === 'es' ? '1 porción' : '1 serving')
  );
  const [servingWeightInput, setServingWeightInput] = useState(
    recipe?.peso_porcion_g ? String(recipe.peso_porcion_g) : '100'
  );

  const [items, setItems] = useState<RecipeEditorItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(Boolean(recipe?.id));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  // Mobile floating "View Label" drawer state
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  // Quick-add commercial supplier ingredient modal state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddSeed, setQuickAddSeed] = useState('');

  // Index all ingredients by source_type + id for fast lookup when hydrating recipe_ingredients
  const ingredientLookup = useMemo(() => {
    const map = new Map<string, UnifiedIngredient>();
    for (const ing of allIngredients) {
      map.set(`${ing.source_type}:${ing.id}`, ing);
    }
    return map;
  }, [allIngredients]);

  // Load persisted recipe_ingredients when editing an existing recipe
  useEffect(() => {
    let cancelled = false;

    async function loadIngredients() {
      if (!recipe?.id || !supabase) {
        setLoadingItems(false);
        return;
      }

      setLoadingItems(true);
      const { data, error } = await supabase
        .from('recipe_ingredients')
        .select('*')
        .eq('recipe_id', recipe.id)
        .eq('user_id', userId);

      if (cancelled) return;

      if (error) {
        setErrorMessage(error.message);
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
      setLoadingItems(false);
    }

    void loadIngredients();

    return () => {
      cancelled = true;
    };
  }, [recipe?.id, userId, ingredientLookup]);

  // Keep item ingredient snapshots refreshed if user edits a custom ingredient elsewhere
  useEffect(() => {
    setItems((prev) =>
      prev.map((item) => {
        const latest = ingredientLookup.get(`${item.source_type}:${item.ingredient_id}`);
        return latest ? { ...item, ingredient: latest } : item;
      })
    );
  }, [ingredientLookup]);

  const parsedBakedWeight = useMemo(() => {
    const cleaned = bakedWeightInput.trim().replace(',', '.');
    if (cleaned === '') return null;
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : NaN;
  }, [bakedWeightInput]);

  const parsedServingWeight = useMemo(() => {
    const cleaned = servingWeightInput.trim().replace(',', '.');
    if (cleaned === '') return 0;
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : 0;
  }, [servingWeightInput]);

  // Parse and validate optional baking temperature; convert to canonical Celsius
  const tempState = useMemo(() => {
    const parsed = parseTemperatureInput(tempInput);
    if (parsed.isEmpty) {
      return {
        isEmpty: true,
        isValid: true,
        canonicalC: null as number | null,
        summary: null as string | null,
      };
    }

    if (parsed.value === null || !isValidTemperature(parsed.value, tempInputUnit)) {
      return {
        isEmpty: false,
        isValid: false,
        canonicalC: null as number | null,
        summary: null as string | null,
      };
    }

    const canonicalC =
      tempInputUnit === 'C'
        ? parsed.value
        : roundCanonicalCelsius(fahrenheitToCelsius(parsed.value));

    return {
      isEmpty: false,
      isValid: true,
      canonicalC,
      summary: formatConversionSummary(parsed.value, tempInputUnit, language),
    };
  }, [tempInput, tempInputUnit, language]);

  function handleSwitchTempInputUnit(nextUnit: TemperatureUnit) {
    if (nextUnit === tempInputUnit) return;

    const parsed = parseTemperatureInput(tempInput);
    if (!parsed.isEmpty && parsed.value !== null) {
      const converted =
        nextUnit === 'F'
          ? celsiusToFahrenheit(parsed.value)
          : fahrenheitToCelsius(parsed.value);
      setTempInput(formatTemperatureInputString(converted));
    }
    setTempInputUnit(nextUnit);
  }

  // Live exact unrounded nutrition calculation
  const nutritionResult = useMemo(
    () =>
      calculateRecipeNutrition({
        items,
        bakedWeightG:
          parsedBakedWeight !== null && Number.isFinite(parsedBakedWeight) && parsedBakedWeight > 0
            ? parsedBakedWeight
            : null,
        servingWeightG: parsedServingWeight,
      }),
    [items, parsedBakedWeight, parsedServingWeight]
  );

  function handleAddIngredient(ingredient: UnifiedIngredient) {
    setErrorMessage(null);
    setSavedBanner(false);

    const alreadyExists = items.some(
      (item) =>
        item.source_type === ingredient.source_type &&
        item.ingredient_id === ingredient.id
    );

    if (alreadyExists) {
      setInfoNotice(t.editor.duplicateIngredientNotice);
      return;
    }

    setInfoNotice(null);
    const newItem: RecipeEditorItem = {
      localId: `${ingredient.source_type}-${ingredient.id}-${Date.now()}`,
      source_type: ingredient.source_type,
      ingredient_id: ingredient.id,
      cantidad_g: 100,
      ingredient,
    };
    setItems((prev) => [...prev, newItem]);
  }

  function handleQuantityChange(localId: string, raw: string) {
    setSavedBanner(false);
    const cleaned = raw.replace(',', '.');
    const numeric = cleaned === '' ? 0 : Number(cleaned);
    setItems((prev) =>
      prev.map((item) =>
        item.localId === localId
          ? {
              ...item,
              cantidad_g: Number.isFinite(numeric) && numeric >= 0 ? numeric : 0,
            }
          : item
      )
    );
  }

  function handleRemoveItem(localId: string) {
    setSavedBanner(false);
    setItems((prev) => prev.filter((item) => item.localId !== localId));
  }

  async function handleSaveRecipe() {
    if (!supabase) return;
    setErrorMessage(null);
    setInfoNotice(null);
    setMigrationNotice(null);
    setSavedBanner(false);

    if (!nombre.trim()) {
      setErrorMessage(t.editor.validationNameRequired);
      return;
    }

    if (!Number.isFinite(parsedServingWeight) || parsedServingWeight <= 0) {
      setErrorMessage(t.editor.validationServingWeight);
      return;
    }

    if (
      bakedWeightInput.trim() !== '' &&
      (parsedBakedWeight === null || Number.isNaN(parsedBakedWeight) || parsedBakedWeight <= 0)
    ) {
      setErrorMessage(t.editor.validationBakedWeight);
      return;
    }

    if (!tempState.isValid) {
      setErrorMessage(t.temperature.rangeValidationError);
      return;
    }

    setSaving(true);
    try {
      const recipePayload: RecipeInsert = {
        user_id: userId,
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        peso_crudo_total_g: nutritionResult.rawWeightG,
        peso_horneado_final_g:
          parsedBakedWeight !== null && Number.isFinite(parsedBakedWeight) && parsedBakedWeight > 0
            ? parsedBakedWeight
            : null,
        temp_horno_c: tempState.canonicalC,
        nombre_porcion:
          nombrePorcion.trim() || (language === 'es' ? '1 porción' : '1 serving'),
        peso_porcion_g: parsedServingWeight,
        formato_etiqueta: recipe?.formato_etiqueta ?? 'covenin',
      };

      const persistRecipeRow = async (payload: RecipeInsert) => {
        if (recipe?.id) {
          return supabase!
            .from('recipes')
            .update(payload)
            .eq('id', recipe.id)
            .eq('user_id', userId)
            .select('*')
            .single();
        }
        return supabase!.from('recipes').insert(payload).select('*').single();
      };

      let usedMigrationFallback = false;
      let { data, error } = await persistRecipeRow(recipePayload);

      // Graceful fallback if temp_horno_c migration has not yet been applied in Supabase
      if (error && isMissingTempColumnError(error)) {
        usedMigrationFallback = true;
        const { temp_horno_c: _omitted, ...fallbackPayload } = recipePayload;
        const retryRes = await persistRecipeRow(fallbackPayload);
        data = retryRes.data;
        error = retryRes.error;
      }

      if (error) throw error;

      const rawSaved = data as Partial<Recipe>;
      const savedRecipe: Recipe = {
        ...(rawSaved as Recipe),
        temp_horno_c: parseNullableNumber(rawSaved.temp_horno_c),
      };

      if (recipe?.id) {
        // Replace recipe_ingredients rows atomically for this user's recipe
        const { error: deleteErr } = await supabase
          .from('recipe_ingredients')
          .delete()
          .eq('recipe_id', savedRecipe.id)
          .eq('user_id', userId);

        if (deleteErr) throw deleteErr;
      }

      if (items.length > 0) {
        const rowsToInsert = items.map((item) => ({
          recipe_id: savedRecipe.id,
          user_id: userId,
          source_type: item.source_type,
          ingredient_id: item.ingredient_id,
          cantidad_g: item.cantidad_g,
        }));

        const { error: insertErr } = await supabase
          .from('recipe_ingredients')
          .insert(rowsToInsert);

        if (insertErr) throw insertErr;
      }

      if (usedMigrationFallback) {
        setMigrationNotice(t.temperature.migrationPendingNotice);
      }

      setSavedBanner(true);
      onSaved(savedRecipe, items.length);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error saving recipe');
    } finally {
      setSaving(false);
    }
  }

  function handleApplyFractionServing(payload: ApplyFractionServingPayload) {
    setNombrePorcion(payload.suggestedServingName);
    setServingWeightInput(String(payload.suggestedServingWeightG));
    setSavedBanner(false);
  }

  return (
    <div className="pb-20 lg:pb-6">
      {/* Top action bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-sm font-medium text-[#1F2933] hover:bg-[#F7F9F7] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#2D6A4F]" />
            <span>{t.editor.backToRecipes}</span>
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1F2933] sm:text-2xl">
              {recipe ? t.editor.editRecipeTitle : t.editor.newRecipeTitle}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveRecipe}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? t.editor.savingRecipe : t.editor.saveRecipe}</span>
        </button>
      </div>

      {/* Feedback alerts */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {savedBanner && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-[#B7E4C7] bg-[#E9F2ED] px-4 py-3 text-sm font-medium text-[#1B4332]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2D6A4F]" />
          <span>{t.editor.savedSuccess}</span>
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

      {/* Split-screen layout: 7 cols builder (left) + 5 cols sticky read-only preview (right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Recipe Builder */}
        <div className="space-y-6 lg:col-span-7">
          {/* Card 1: Recipe details */}
          <section className="rounded-2xl border border-[#DCE5DF] bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#2D6A4F]">
              {t.editor.recipeDetailsTitle}
            </h2>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="recipe-name"
                  className="block text-sm font-medium text-[#1F2933]"
                >
                  {t.editor.recipeNameLabel} *
                </label>
                <input
                  id="recipe-name"
                  type="text"
                  value={nombre}
                  onChange={(e) => {
                    setNombre(e.target.value);
                    setSavedBanner(false);
                  }}
                  placeholder={t.editor.recipeNamePlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="recipe-description"
                  className="block text-sm font-medium text-[#1F2933]"
                >
                  {t.editor.descriptionLabel}
                </label>
                <textarea
                  id="recipe-description"
                  rows={2}
                  value={descripcion}
                  onChange={(e) => {
                    setDescripcion(e.target.value);
                    setSavedBanner(false);
                  }}
                  placeholder={t.editor.descriptionPlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Ingredients builder + unified instant search */}
          <section className="rounded-2xl border border-[#DCE5DF] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#2D6A4F]">
                {t.editor.ingredientsSectionTitle}
              </h2>
              <span className="rounded-full bg-[#E9F2ED] px-2.5 py-0.5 text-xs font-semibold text-[#1B4332]">
                {items.length}
              </span>
            </div>

            <UnifiedIngredientSearch
              ingredients={allIngredients}
              onSelect={handleAddIngredient}
              onRequestQuickAdd={(seed) => {
                setQuickAddSeed(seed);
                setQuickAddOpen(true);
              }}
            />

            {infoNotice && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {infoNotice}
              </p>
            )}

            {loadingItems ? (
              <div className="py-8 text-center text-sm text-[#616E7C]">
                {t.common.loading}
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD7D0] bg-[#F7F9F7] px-4 py-8 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#2D6A4F] shadow-xs">
                  <UtensilsCrossed className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#1F2933]">
                  {t.editor.emptyIngredientsTitle}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs text-[#616E7C]">
                  {t.editor.emptyIngredientsSubtitle}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EDF2EE] rounded-xl border border-[#E4ECE7]">
                {items.map((item) => {
                  const displayName = getIngredientDisplayName(item.ingredient, language);
                  const isTca = item.source_type === 'tca';

                  return (
                    <div
                      key={item.localId}
                      className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#1F2933] leading-snug">
                          {displayName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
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
                            {isTca
                              ? `${t.common.tcaSource}${item.ingredient.codigo_inn ? ` #${item.ingredient.codigo_inn}` : ''}`
                              : t.common.customSource}
                          </span>
                          {item.ingredient.marca_proveedor && (
                            <span className="text-xs text-[#616E7C]">
                              {item.ingredient.marca_proveedor}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2.5 sm:justify-end">
                        <div className="relative w-32">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            inputMode="decimal"
                            aria-label={`${t.editor.quantityColumn} - ${displayName}`}
                            value={item.cantidad_g === 0 ? '' : String(item.cantidad_g)}
                            onChange={(e) =>
                              handleQuantityChange(item.localId, e.target.value)
                            }
                            placeholder="0"
                            className="w-full rounded-lg border border-[#D4DFD8] bg-[#F7F9F7] py-2 pl-3 pr-8 text-right font-mono text-sm font-semibold text-[#1F2933] focus:border-[#2D6A4F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                          />
                          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#616E7C]">
                            g
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.localId)}
                          title={t.editor.removeIngredient}
                          aria-label={t.editor.removeIngredient}
                          className="rounded-lg p-2 text-[#7B8794] transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Card 3: Baking yield & serving size controls */}
          <section className="rounded-2xl border border-[#DCE5DF] bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#2D6A4F]">
              {t.editor.yieldAndServingTitle}
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Auto-computed raw total weight (read-only) */}
              <div className="rounded-xl border border-[#E4ECE7] bg-[#F7F9F7] p-3.5">
                <p className="text-xs font-medium text-[#52606D]">
                  {t.editor.rawWeightLabel}
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-[#1F2933]">
                  {formatNumberDisplay(nutritionResult.rawWeightG, 1, language)}{' '}
                  <span className="text-sm font-sans font-normal text-[#616E7C]">g</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#616E7C]">
                  {t.editor.rawWeightHelper}
                </p>
              </div>

              {/* Optional Final Baked Weight (g) */}
              <div>
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="baked-weight"
                    className="block text-sm font-medium text-[#1F2933]"
                  >
                    {t.editor.bakedWeightLabel}
                  </label>
                  <span title={t.editor.bakedWeightTooltip} className="text-[#7B8794]">
                    <HelpCircle className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="relative mt-1.5">
                  <input
                    id="baked-weight"
                    type="number"
                    min="0.1"
                    step="any"
                    inputMode="decimal"
                    value={bakedWeightInput}
                    onChange={(e) => {
                      setBakedWeightInput(e.target.value);
                      setSavedBanner(false);
                    }}
                    placeholder={t.editor.bakedWeightPlaceholder}
                    className="w-full rounded-xl border border-[#D4DFD8] bg-white py-2.5 pl-3.5 pr-9 font-mono text-sm text-[#1F2933] placeholder:font-sans placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#616E7C]">
                    g
                  </span>
                </div>
                {nutritionResult.weightChangePercent !== null && (
                  <p className="mt-1.5 inline-flex items-center rounded-full bg-[#E9F2ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#2D6A4F]">
                    {nutritionResult.weightChangePercent >= 0
                      ? `${t.editor.moistureLossBadge}: ${formatNumberDisplay(
                          nutritionResult.weightChangePercent,
                          1,
                          language
                        )}%`
                      : `${t.editor.weightGainBadge}: +${formatNumberDisplay(
                          Math.abs(nutritionResult.weightChangePercent),
                          1,
                          language
                        )}%`}
                  </p>
                )}
              </div>

              {/* Household serving name */}
              <div>
                <label
                  htmlFor="serving-name"
                  className="block text-sm font-medium text-[#1F2933]"
                >
                  {t.editor.servingNameLabel}
                </label>
                <input
                  id="serving-name"
                  type="text"
                  value={nombrePorcion}
                  onChange={(e) => {
                    setNombrePorcion(e.target.value);
                    setSavedBanner(false);
                  }}
                  placeholder={t.editor.servingNamePlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>

              {/* Serving size in grams */}
              <div>
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="serving-weight"
                    className="block text-sm font-medium text-[#1F2933]"
                  >
                    {t.editor.servingWeightLabel} *
                  </label>
                  <span title={t.editor.servingWeightTooltip} className="text-[#7B8794]">
                    <HelpCircle className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="relative mt-1.5">
                  <input
                    id="serving-weight"
                    type="number"
                    min="0.1"
                    step="any"
                    inputMode="decimal"
                    value={servingWeightInput}
                    onChange={(e) => {
                      setServingWeightInput(e.target.value);
                      setSavedBanner(false);
                    }}
                    className="w-full rounded-xl border border-[#D4DFD8] bg-white py-2.5 pl-3.5 pr-9 font-mono text-sm text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#616E7C]">
                    g
                  </span>
                </div>
                {nutritionResult.servingsPerRecipe !== null && (
                  <p className="mt-1 text-xs text-[#52606D]">
                    ≈{' '}
                    <span className="font-semibold text-[#1B4332]">
                      {formatNumberDisplay(nutritionResult.servingsPerRecipe, 1, language)}
                    </span>{' '}
                    {t.editor.servingsYieldSummary}
                  </p>
                )}
              </div>

              {/* Optional Baking Temperature (°C or °F input, stored canonically in temp_horno_c) */}
              <div className="sm:col-span-2 border-t border-[#EDF2EE] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Thermometer className="h-4 w-4 text-[#2D6A4F]" />
                    <label
                      htmlFor="recipe-baking-temp"
                      className="block text-sm font-medium text-[#1F2933]"
                    >
                      {t.temperature.recipeFieldLabel}
                    </label>
                    <span title={t.temperature.recipeFieldTooltip} className="text-[#7B8794]">
                      <HelpCircle className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  {/* Inline unit toggle for typing in °C or °F */}
                  <div
                    role="group"
                    aria-label={t.temperature.toggleUnitHint}
                    className="inline-flex items-center rounded-full border border-[#DCE5DF] bg-[#F7F9F7] p-0.5 text-xs font-semibold"
                  >
                    <button
                      type="button"
                      onClick={() => handleSwitchTempInputUnit('C')}
                      aria-pressed={tempInputUnit === 'C'}
                      className={`rounded-full px-2.5 py-0.5 transition-all cursor-pointer ${
                        tempInputUnit === 'C'
                          ? 'bg-[#1B4332] text-white shadow-xs'
                          : 'text-[#52606D] hover:text-[#1B4332]'
                      }`}
                    >
                      °C
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchTempInputUnit('F')}
                      aria-pressed={tempInputUnit === 'F'}
                      className={`rounded-full px-2.5 py-0.5 transition-all cursor-pointer ${
                        tempInputUnit === 'F'
                          ? 'bg-[#1B4332] text-white shadow-xs'
                          : 'text-[#52606D] hover:text-[#1B4332]'
                      }`}
                    >
                      °F
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative w-full sm:max-w-[200px]">
                    <input
                      id="recipe-baking-temp"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={tempInput}
                      onChange={(e) => {
                        setTempInput(e.target.value);
                        setSavedBanner(false);
                      }}
                      placeholder={
                        tempInputUnit === 'C'
                          ? t.temperature.recipeFieldPlaceholderC
                          : t.temperature.recipeFieldPlaceholderF
                      }
                      className={`w-full rounded-xl border bg-white py-2.5 pl-3.5 pr-10 font-mono text-sm text-[#1F2933] placeholder:font-sans placeholder:text-[#9AA5B1] focus:outline-none focus:ring-2 ${
                        !tempState.isValid
                          ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                          : 'border-[#D4DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#616E7C]">
                      °{tempInputUnit}
                    </span>
                  </div>

                  {!tempState.isValid ? (
                    <p role="alert" className="text-xs font-medium text-red-600">
                      {t.temperature.rangeValidationError}
                    </p>
                  ) : tempState.summary ? (
                    <span className="inline-flex w-fit items-center rounded-full bg-[#E9F2ED] px-3 py-1 font-mono text-xs font-semibold text-[#1B4332]">
                      {tempState.summary}
                    </span>
                  ) : (
                    <span className="text-xs text-[#616E7C]">
                      {t.temperature.storedInCelsiusHint}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (Desktop): Sticky Live Locked Nutrition Preview */}
        <div className="hidden lg:sticky lg:top-6 lg:block lg:col-span-5">
          <NutritionPreview
            result={nutritionResult}
            recipeName={nombre}
            servingName={nombrePorcion}
            onApplyFractionServing={handleApplyFractionServing}
          />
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

      {/* MOBILE PREVIEW DRAWER / MODAL */}
      {mobilePreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.preview.title}
          className="fixed inset-0 z-50 flex flex-col justify-end bg-[#1F2933]/55 backdrop-blur-[1px] lg:hidden"
        >
          <div className="max-h-[90vh] overflow-y-auto rounded-t-2xl bg-[#F7F9F7] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#52606D]">
                {t.preview.subtitle}
              </span>
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(false)}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2933] shadow-xs border border-[#DCE5DF] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                {t.common.close}
              </button>
            </div>
            <NutritionPreview
              result={nutritionResult}
              recipeName={nombre}
              servingName={nombrePorcion}
              onApplyFractionServing={handleApplyFractionServing}
            />
          </div>
        </div>
      )}

      {/* QUICK-ADD SUPPLIER INGREDIENT MODAL */}
      <CustomIngredientModal
        isOpen={quickAddOpen}
        userId={userId}
        initialName={quickAddSeed}
        submitLabelOverride={t.pantry.saveAndAddToRecipe}
        onClose={() => setQuickAddOpen(false)}
        onSaved={(saved, unified) => {
          onCustomIngredientCreated(saved, unified);
          handleAddIngredient(unified);
        }}
      />
    </div>
  );
}
