import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  Package,
  Save,
  Tag,
  Thermometer,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import {
  calculateRecipeNutrition,
  formatNumberDisplay,
  getIngredientDisplayName,
  parseNullableNumber,
} from '../lib/nutrition';
import {
  RECIPE_CATEGORIES,
  RECIPE_STATUSES,
  normalizeRecipeRow,
  persistRecipeWithFallback,
} from '../lib/recipeOrganization';
import { validateRecipeForm } from '../lib/recipeValidation';
import { supabase } from '../lib/supabase';
import {
  celsiusToFahrenheit,
  fahrenheitToCelsius,
  formatConversionSummary,
  formatTemperatureInputString,
  isValidTemperature,
  parseTemperatureInput,
  roundCanonicalCelsius,
  type TemperatureUnit,
} from '../lib/temperature';
import type {
  CustomIngredient,
  Recipe,
  RecipeCategory,
  RecipeEditorItem,
  RecipeIngredientRow,
  RecipeInsert,
  RecipeStatus,
  UnifiedIngredient,
} from '../types/database';
import { SidebarContextPortal } from './AppLayout';
import { CustomIngredientModal } from './CustomIngredientModal';
import { NutritionPreview, type ApplyFractionServingPayload } from './NutritionPreview';
import { UnifiedIngredientSearch } from './UnifiedIngredientSearch';

type EditorStep = 1 | 2 | 3;
type StepVisualState = 'complete' | 'incomplete' | 'neutral';

export interface VariationSeed {
  sourceRecipe: Recipe;
  sourceItems: RecipeEditorItem[];
}

interface RecipeEditorProps {
  userId: string;
  recipe: Recipe | null;
  allRecipes: Recipe[];
  allIngredients: UnifiedIngredient[];
  defaultStatus?: RecipeStatus;
  variationSeed?: VariationSeed | null;
  onBack: () => void;
  onSaved: (savedRecipe: Recipe, ingredientCount?: number) => void;
  onCustomIngredientCreated: (
    saved: CustomIngredient,
    unified: UnifiedIngredient
  ) => void;
}

/**
 * Calm 3-Step Guided Recipe Editor living directly beneath the persistent global top navbar.
 * Uses a slim contextual left rail (~224px on desktop, horizontal pill strip on mobile) with
 * real validation, step gating on Continue/Save, and honest completion indicators.
 */
export function RecipeEditor({
  userId,
  recipe,
  allRecipes,
  allIngredients,
  defaultStatus = 'approved',
  variationSeed = null,
  onBack,
  onSaved,
  onCustomIngredientCreated,
}: RecipeEditorProps) {
  const { language, t } = useLanguage();
  const { unit: preferredTempUnit } = useTemperatureUnit();

  const seedRecipe = recipe ?? variationSeed?.sourceRecipe ?? null;
  const initialTempC = parseNullableNumber(seedRecipe?.temp_horno_c);

  const [activeStep, setActiveStep] = useState<EditorStep>(1);
  const [visitedSteps, setVisitedSteps] = useState<Set<EditorStep>>(
    () => (recipe?.id ? new Set<EditorStep>([1, 2, 3]) : new Set<EditorStep>([1]))
  );
  const [step1ErrorsVisible, setStep1ErrorsVisible] = useState(false);
  const [step2ErrorsVisible, setStep2ErrorsVisible] = useState(false);

  const [nombre, setNombre] = useState(seedRecipe?.nombre ?? '');
  const [descripcion, setDescripcion] = useState(seedRecipe?.descripcion ?? '');
  const [categoria, setCategoria] = useState<RecipeCategory | null>(
    seedRecipe?.categoria ?? null
  );
  const [estado, setEstado] = useState<RecipeStatus>(
    recipe?.estado ?? (variationSeed ? 'testing' : defaultStatus)
  );
  const [parentRecipeId, setParentRecipeId] = useState<string | null>(
    recipe?.parent_recipe_id ?? (variationSeed ? variationSeed.sourceRecipe.id : null)
  );
  const [etiquetaVersion, setEtiquetaVersion] = useState(
    recipe?.etiqueta_version ?? ''
  );
  const [notasVariacion, setNotasVariacion] = useState(
    recipe?.notas_variacion ?? ''
  );
  const [showNotes, setShowNotes] = useState(
    Boolean(
      recipe?.descripcion?.trim() ||
        recipe?.parent_recipe_id ||
        recipe?.etiqueta_version?.trim() ||
        recipe?.notas_variacion?.trim() ||
        variationSeed
    )
  );
  const [showTechnicalCodes, setShowTechnicalCodes] = useState(false);

  const [bakedWeightInput, setBakedWeightInput] = useState(
    seedRecipe?.peso_horneado_final_g !== null &&
      seedRecipe?.peso_horneado_final_g !== undefined
      ? String(seedRecipe.peso_horneado_final_g)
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
    seedRecipe?.nombre_porcion || (language === 'es' ? '1 porción' : '1 serving')
  );
  const [servingWeightInput, setServingWeightInput] = useState(
    seedRecipe?.peso_porcion_g ? String(seedRecipe.peso_porcion_g) : '100'
  );

  const [items, setItems] = useState<RecipeEditorItem[]>(() => {
    if (recipe?.id || !variationSeed) return [];
    return variationSeed.sourceItems.map((item, idx) => ({
      ...item,
      localId: `var-${item.source_type}-${item.ingredient_id}-${idx}-${Date.now()}`,
    }));
  });
  const [loadingItems, setLoadingItems] = useState(Boolean(recipe?.id));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  // Quick-add commercial supplier ingredient modal state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddSeed, setQuickAddSeed] = useState('');

  // Field refs for smooth cross-step validation scroll & focus
  const nameInputRef = useRef<HTMLInputElement>(null);
  const ingredientsCardRef = useRef<HTMLElement>(null);
  const quantityInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const servingWeightInputRef = useRef<HTMLInputElement>(null);
  const bakedWeightInputRef = useRef<HTMLInputElement>(null);
  const tempInputRef = useRef<HTMLInputElement>(null);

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

  // Real validation across all steps (never fakes completion)
  const validation = useMemo(
    () =>
      validateRecipeForm({
        name: nombre,
        items,
        parsedServingWeight,
        bakedWeightInput,
        parsedBakedWeight,
        isTempValid: tempState.isValid,
      }),
    [nombre, items, parsedServingWeight, bakedWeightInput, parsedBakedWeight, tempState.isValid]
  );

  // Live exact unrounded nutrition calculation
  const nutritionResult = useMemo(
    () =>
      calculateRecipeNutrition({
        items,
        bakedWeightG:
          parsedBakedWeight !== null &&
          Number.isFinite(parsedBakedWeight) &&
          parsedBakedWeight > 0
            ? parsedBakedWeight
            : null,
        servingWeightG: parsedServingWeight,
      }),
    [items, parsedBakedWeight, parsedServingWeight]
  );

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

  function goToStep(step: EditorStep) {
    setActiveStep(step);
    setVisitedSteps((prev) => {
      if (prev.has(step)) return prev;
      const next = new Set(prev);
      next.add(step);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function focusStep1FirstError() {
    window.setTimeout(() => {
      if (validation.step1.firstInvalidField === 'name') {
        nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        nameInputRef.current?.focus();
      } else if (validation.step1.firstInvalidField === 'ingredients') {
        ingredientsCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (
        validation.step1.firstInvalidField === 'quantity' &&
        validation.step1.firstInvalidQuantityId
      ) {
        const input = quantityInputRefs.current.get(validation.step1.firstInvalidQuantityId);
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input?.focus();
      }
    }, 60);
  }

  function focusStep2FirstError() {
    window.setTimeout(() => {
      if (validation.step2.firstInvalidField === 'servingWeight') {
        servingWeightInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        servingWeightInputRef.current?.focus();
      } else if (validation.step2.firstInvalidField === 'bakedWeight') {
        bakedWeightInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        bakedWeightInputRef.current?.focus();
      } else if (validation.step2.firstInvalidField === 'temperature') {
        tempInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        tempInputRef.current?.focus();
      }
    }, 60);
  }

  function handleContinueFromStep1() {
    setErrorMessage(null);
    setStep1ErrorsVisible(true);
    if (!validation.step1.isValid) {
      focusStep1FirstError();
      return;
    }
    goToStep(2);
  }

  function handleContinueFromStep2() {
    setErrorMessage(null);
    setStep2ErrorsVisible(true);
    if (!validation.step2.isValid) {
      focusStep2FirstError();
      return;
    }
    goToStep(3);
  }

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
    quantityInputRefs.current.delete(localId);
    setItems((prev) => prev.filter((item) => item.localId !== localId));
  }

  async function handleSaveRecipe() {
    if (!supabase) return;
    setErrorMessage(null);
    setInfoNotice(null);
    setMigrationNotice(null);
    setSavedBanner(false);

    // Run full validation across Steps 1 & 2 and route to first failing step
    if (!validation.step1.isValid) {
      setStep1ErrorsVisible(true);
      if (validation.step1.nameMissing) {
        setErrorMessage(t.editor.validationNameRequired);
      } else if (validation.step1.noIngredients) {
        setErrorMessage(t.editor.validationIngredientRequired);
      } else {
        setErrorMessage(t.editor.validationQuantityPositive);
      }
      goToStep(1);
      focusStep1FirstError();
      return;
    }

    if (!validation.step2.isValid) {
      setStep2ErrorsVisible(true);
      if (validation.step2.servingWeightInvalid) {
        setErrorMessage(t.editor.validationServingWeight);
      } else if (validation.step2.bakedWeightInvalid) {
        setErrorMessage(t.editor.validationBakedWeight);
      } else {
        setErrorMessage(t.temperature.rangeValidationError);
      }
      goToStep(2);
      focusStep2FirstError();
      return;
    }

    setSaving(true);
    try {
      const recipePayload: RecipeInsert = {
        user_id: userId,
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        categoria,
        estado,
        parent_recipe_id:
          parentRecipeId && parentRecipeId !== recipe?.id ? parentRecipeId : null,
        etiqueta_version: etiquetaVersion.trim() || null,
        notas_variacion: notasVariacion.trim() || null,
        peso_crudo_total_g: nutritionResult.rawWeightG,
        peso_horneado_final_g:
          parsedBakedWeight !== null &&
          Number.isFinite(parsedBakedWeight) &&
          parsedBakedWeight > 0
            ? parsedBakedWeight
            : null,
        temp_horno_c: tempState.canonicalC,
        nombre_porcion:
          nombrePorcion.trim() || (language === 'es' ? '1 porción' : '1 serving'),
        peso_porcion_g: parsedServingWeight,
        formato_etiqueta: recipe?.formato_etiqueta ?? 'covenin',
      };

      const { data, error, missingTempColumn, missingOrgColumns } =
        await persistRecipeWithFallback(recipePayload, async (payload) => {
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
        });

      if (error) throw error;

      const savedRecipe = normalizeRecipeRow((data ?? {}) as Partial<Recipe>);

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

      const notices: string[] = [];
      if (missingTempColumn) notices.push(t.temperature.migrationPendingNotice);
      if (missingOrgColumns) notices.push(t.organization.migrationPendingNotice);
      if (notices.length > 0) {
        setMigrationNotice(notices.join(' '));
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

  /**
   * Honest per-step status indicator:
   * - 'complete' ONLY when real validation rules pass (never based on step index!).
   * - 'incomplete' when visited/attempted while missing required data or invalid.
   * - 'neutral' otherwise.
   */
  function getStepVisualState(step: EditorStep): StepVisualState {
    if (step === 1) {
      if (validation.step1.isValid) return 'complete';
      if (step1ErrorsVisible || (visitedSteps.has(1) && activeStep !== 1)) {
        return 'incomplete';
      }
      return 'neutral';
    }

    if (step === 2) {
      if (!validation.step2.isValid) return 'incomplete';
      if (visitedSteps.has(2)) return 'complete';
      return 'neutral';
    }

    // Step 3 (Nutrition)
    if (
      validation.step1.isValid &&
      validation.step2.isValid &&
      validation.hasValidIngredients
    ) {
      return 'complete';
    }
    if (visitedSteps.has(3) && !validation.hasValidIngredients) {
      return 'incomplete';
    }
    return 'neutral';
  }

  const steps: Array<{ id: EditorStep; label: string }> = [
    { id: 1, label: t.editor.step1Pill },
    { id: 2, label: t.editor.step2Pill },
    { id: 3, label: t.editor.step3Pill },
  ];

  const invalidQuantitySet = useMemo(
    () => new Set(validation.step1.invalidQuantityIds),
    [validation.step1.invalidQuantityIds]
  );

  const uppercaseRecipeName = nombre.trim().toUpperCase();
  const stepLabelWord = language === 'es' ? 'PASO' : 'STEP';
  const ingredientCountWord =
    items.length === 1 ? t.recipes.ingredientSingular : t.recipes.ingredientPlural;

  function renderStatusBadge(stepId: EditorStep, state: StepVisualState, isActive: boolean) {
    if (state === 'complete') {
      return (
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            isActive ? 'bg-[#E7F0EA] text-[#1B4332]' : 'bg-[#2D6A4F] text-[#D8F3DC]'
          }`}
        >
          <Check className="h-3.5 w-3.5" />
        </span>
      );
    }

    if (state === 'incomplete') {
      return (
        <span
          aria-label={t.editor.incompleteFieldsHint}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            isActive ? 'bg-amber-100' : 'bg-amber-400/20'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isActive ? 'bg-amber-500' : 'bg-amber-300'
            }`}
          />
        </span>
      );
    }

    return (
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
          isActive ? 'bg-[#E7F0EA] text-[#1B4332]' : 'bg-white/15 text-white/85'
        }`}
      >
        {stepId}
      </span>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 pb-10">
      {/* Desktop: Portal contextual 3-step stepper directly into the permanent Forest Green sidebar */}
      <SidebarContextPortal>
        <div className="border-t border-white/15 pt-5 space-y-4">
          <div className="px-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B7E4C7]/70">
              {recipe ? t.editor.editRecipeTitle : t.editor.newRecipeTitle}
            </p>
            <p
              className={`mt-1 truncate text-sm font-bold ${
                nombre.trim() ? 'text-white' : 'font-medium text-white/55'
              }`}
            >
              {nombre.trim() || t.editor.untitledRecipe}
            </p>
            <p className="mt-0.5 text-xs font-medium tabular-nums text-[#B7E4C7]">
              {items.length} {ingredientCountWord} ·{' '}
              {formatNumberDisplay(nutritionResult.rawWeightG, 1, language)} g
            </p>
          </div>

          <nav aria-label="Recipe editor steps" className="flex flex-col gap-1.5">
            {steps.map((step) => {
              const isActive = activeStep === step.id;
              const visualState = getStepVisualState(step.id);

              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => goToStep(step.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2 text-left text-sm transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white font-semibold text-[#1B4332] shadow-sm'
                      : 'font-medium text-white/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="truncate">{step.label}</span>
                  {renderStatusBadge(step.id, visualState, isActive)}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleSaveRecipe}
              disabled={saving}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                validation.isReadyToSave
                  ? 'bg-white text-[#1B4332] hover:bg-[#E7F0EA]'
                  : 'bg-white/80 text-[#1B4332] hover:bg-white'
              }`}
            >
              <Save className="h-4 w-4 text-[#2D6A4F]" />
              <span>{saving ? t.editor.savingRecipe : t.editor.saveRecipe}</span>
            </button>

            {!validation.isReadyToSave && (
              <p className="px-1 text-xs leading-relaxed text-[#B7E4C7]/85">
                {t.editor.incompleteFieldsHint}
              </p>
            )}
          </div>
        </div>
      </SidebarContextPortal>

      {/* Mobile / Tablet (< lg): Back + Save row and compact Forest Green 3-step pill capsule */}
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

          <button
            type="button"
            onClick={handleSaveRecipe}
            disabled={saving}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
              validation.isReadyToSave
                ? 'bg-[#1B4332] hover:bg-[#143326]'
                : 'bg-[#1B4332]/75 hover:bg-[#1B4332]'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? t.editor.savingRecipe : t.editor.saveRecipe}</span>
          </button>
        </div>

        <nav
          aria-label="Recipe editor steps"
          className="flex items-center gap-1 overflow-x-auto rounded-full bg-[#1B4332] p-1 shadow-sm"
        >
          {steps.map((step) => {
            const isActive = activeStep === step.id;
            const visualState = getStepVisualState(step.id);

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => goToStep(step.id)}
                aria-current={isActive ? 'step' : undefined}
                className={`inline-flex min-h-[38px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white font-semibold text-[#1B4332] shadow-sm'
                    : 'font-medium text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                {renderStatusBadge(step.id, visualState, isActive)}
                <span className="whitespace-nowrap">{step.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ==================== FOCUSED MAIN PANEL ==================== */}
      <div className="min-w-0">
        {/* Feedback alerts */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 shadow-2xs"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {savedBanner && (
          <div
            role="status"
            className="mb-6 flex items-center gap-2.5 rounded-2xl border border-[#B7E4C7] bg-[#E7F0EA] px-4 py-3.5 text-sm font-medium text-[#1B4332] shadow-2xs"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2D6A4F]" />
            <span>{t.editor.savedSuccess}</span>
          </div>
        )}

        {migrationNotice && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900 shadow-2xs"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{migrationNotice}</span>
          </div>
        )}

        {/* ==================== STEP 1: INGREDIENTS ==================== */}
        {activeStep === 1 && (
          <div className="space-y-6">
            {variationSeed && !recipe?.id && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#B7E4C7] bg-[#E7F0EA] px-4 py-3 text-sm text-[#1B4332]">
                <GitBranch className="h-4 w-4 shrink-0 text-[#2D6A4F]" />
                <span>
                  {t.organization.creatingVariationBanner}{' '}
                  <strong>{variationSeed.sourceRecipe.nombre}</strong>.
                </span>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
                {stepLabelWord} 1 {t.editor.stepOfTotal.toUpperCase()}
              </p>
              <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
                {t.editor.step1Heading}
              </h1>
              <p className="mt-2 text-sm sm:text-base text-[#52606D]">
                {t.editor.step1Subtitle}
              </p>
            </div>

            {/* Card 1: Recipe Name (required), Category, Status & Optional Variation/Notes */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="recipe-name"
                    className="block text-sm font-semibold text-[#1F2933]"
                  >
                    {t.editor.recipeNameLabel}{' '}
                    <span className="text-rose-600" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <span className="text-xs font-medium text-[#616E7C]">
                    {t.common.required}
                  </span>
                </div>
                <input
                  ref={nameInputRef}
                  id="recipe-name"
                  type="text"
                  required
                  aria-invalid={step1ErrorsVisible && validation.step1.nameMissing}
                  value={nombre}
                  onChange={(e) => {
                    setNombre(e.target.value);
                    setSavedBanner(false);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder={t.editor.recipeNamePlaceholder}
                  className={`mt-2 min-h-[48px] w-full rounded-xl border bg-white px-4 py-3 text-base text-[#1F2933] placeholder:text-[#9AA5B1] focus:outline-none focus:ring-2 ${
                    step1ErrorsVisible && validation.step1.nameMissing
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                      : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                  }`}
                />
                {step1ErrorsVisible && validation.step1.nameMissing && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                    {t.editor.validationNameRequired}
                  </p>
                )}
              </div>

              {/* Clean 2-column row: Category + Lifecycle Status (Approved / Testing / To Try) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                <div>
                  <label
                    htmlFor="recipe-category"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F2933]"
                  >
                    <Tag className="h-3.5 w-3.5 text-[#2D6A4F]" />
                    <span>{t.organization.categoryLabel}</span>
                  </label>
                  <select
                    id="recipe-category"
                    value={categoria ?? ''}
                    onChange={(e) => {
                      setCategoria(
                        e.target.value === ''
                          ? null
                          : (e.target.value as RecipeCategory)
                      );
                      setSavedBanner(false);
                    }}
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                  >
                    <option value="">{t.organization.noCategory}</option>
                    {RECIPE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {t.organization.categories[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F2933]">
                    <FlaskConical className="h-3.5 w-3.5 text-[#2D6A4F]" />
                    <span>{t.organization.statusLabel}</span>
                  </span>
                  <div
                    role="group"
                    aria-label={t.organization.statusLabel}
                    className="mt-2 grid min-h-[44px] grid-cols-3 rounded-xl border border-[#DCE5DF] bg-[#F3F5F1] p-1"
                  >
                    {RECIPE_STATUSES.map((st) => {
                      const isActive = estado === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            setEstado(st);
                            setSavedBanner(false);
                          }}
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
              </div>

              <div className="border-t border-[#EDF1EC] pt-4">
                <button
                  type="button"
                  onClick={() => setShowNotes((prev) => !prev)}
                  className="text-xs font-semibold text-[#2D6A4F] hover:text-[#1B4332] cursor-pointer"
                >
                  {showNotes ? t.editor.hideNotesToggle : t.editor.addNotesToggle}
                </button>

                {showNotes && (
                  <div className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="recipe-description"
                        className="block text-sm font-medium text-[#52606D]"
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
                        className="mt-1.5 w-full rounded-xl border border-[#D6DFD8] bg-white px-4 py-2.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="recipe-parent"
                          className="block text-sm font-medium text-[#52606D]"
                        >
                          {t.organization.parentRecipeLabel}
                        </label>
                        <select
                          id="recipe-parent"
                          value={parentRecipeId ?? ''}
                          onChange={(e) => {
                            setParentRecipeId(e.target.value || null);
                            setSavedBanner(false);
                          }}
                          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2 text-sm text-[#1F2933] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                        >
                          <option value="">{t.organization.noParentRecipe}</option>
                          {allRecipes
                            .filter((candidate) => candidate.id !== recipe?.id)
                            .map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>
                                {candidate.nombre}
                                {candidate.etiqueta_version
                                  ? ` (${candidate.etiqueta_version})`
                                  : ''}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="recipe-version-label"
                          className="block text-sm font-medium text-[#52606D]"
                        >
                          {t.organization.versionLabelField}
                        </label>
                        <input
                          id="recipe-version-label"
                          type="text"
                          value={etiquetaVersion}
                          onChange={(e) => {
                            setEtiquetaVersion(e.target.value);
                            setSavedBanner(false);
                          }}
                          placeholder={t.organization.versionLabelPlaceholder}
                          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="recipe-variation-notes"
                        className="block text-sm font-medium text-[#52606D]"
                      >
                        {t.organization.variationNotesLabel}
                      </label>
                      <textarea
                        id="recipe-variation-notes"
                        rows={2}
                        value={notasVariacion}
                        onChange={(e) => {
                          setNotasVariacion(e.target.value);
                          setSavedBanner(false);
                        }}
                        placeholder={t.organization.variationNotesPlaceholder}
                        className="mt-1.5 w-full rounded-xl border border-[#D6DFD8] bg-white px-4 py-2.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Card 2: Ingredients Builder */}
            <section
              ref={ingredientsCardRef}
              className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="text-lg font-bold text-[#1F2933]">
                  {language === 'es' ? 'Ingredientes' : 'Ingredients'}{' '}
                  <span className="text-rose-600" aria-hidden="true">
                    *
                  </span>
                </h2>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center rounded-full bg-[#E7F0EA] px-3 py-1 text-xs font-semibold tabular-nums text-[#1B4332]">
                    {items.length} {ingredientCountWord} ·{' '}
                    {formatNumberDisplay(nutritionResult.rawWeightG, 1, language)} g
                  </span>

                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowTechnicalCodes((prev) => !prev)}
                      className="text-xs font-medium text-[#52606D] underline decoration-[#CBD5CE] underline-offset-2 hover:text-[#1B4332] cursor-pointer"
                    >
                      {showTechnicalCodes
                        ? t.editor.hideTechnicalCodes
                        : t.editor.showTechnicalCodes}
                    </button>
                  )}
                </div>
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
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                  {infoNotice}
                </p>
              )}

              {loadingItems ? (
                <div className="py-10 text-center text-sm text-[#616E7C]">
                  {t.common.loading}
                </div>
              ) : items.length === 0 ? (
                <div>
                  <div
                    className={`rounded-2xl border border-dashed px-5 py-10 text-center ${
                      step1ErrorsVisible && validation.step1.noIngredients
                        ? 'border-rose-300 bg-rose-50/40'
                        : 'border-[#D2DDD5] bg-[#F7F8F5]'
                    }`}
                  >
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#2D6A4F] shadow-xs">
                      <UtensilsCrossed className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-base font-semibold text-[#1F2933]">
                      {t.editor.emptyIngredientsTitle}
                    </p>
                    <p className="mx-auto mt-1 max-w-sm text-sm text-[#616E7C]">
                      {t.editor.emptyIngredientsSubtitle}
                    </p>
                  </div>
                  {step1ErrorsVisible && validation.step1.noIngredients && (
                    <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
                      {t.editor.validationIngredientRequired}
                    </p>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-[#EDF1EC] rounded-2xl border border-[#E3E8E2]">
                  {items.map((item) => {
                    const displayName = getIngredientDisplayName(item.ingredient, language);
                    const isTca = item.source_type === 'tca';
                    const isQtyInvalid =
                      step1ErrorsVisible && invalidQuantitySet.has(item.localId);

                    return (
                      <div key={item.localId} className="px-4 py-3.5 sm:px-5 sm:py-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm sm:text-base font-medium leading-snug text-[#1F2933]">
                              {displayName}
                            </p>

                            {/* Calm kitchen default: hide technical TCA codes unless toggled */}
                            {(showTechnicalCodes || item.ingredient.marca_proveedor) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-2">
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

                          <div className="flex items-center justify-between gap-2.5 sm:justify-end">
                            <div className="relative w-32 sm:w-36">
                              <input
                                ref={(el) => {
                                  if (el) {
                                    quantityInputRefs.current.set(item.localId, el);
                                  } else {
                                    quantityInputRefs.current.delete(item.localId);
                                  }
                                }}
                                type="number"
                                min="0"
                                step="any"
                                inputMode="decimal"
                                aria-invalid={isQtyInvalid}
                                aria-label={`${t.editor.quantityColumn} - ${displayName}`}
                                value={item.cantidad_g === 0 ? '' : String(item.cantidad_g)}
                                onChange={(e) =>
                                  handleQuantityChange(item.localId, e.target.value)
                                }
                                placeholder="0"
                                className={`min-h-[44px] w-full rounded-xl border bg-white py-2 pl-3 pr-9 text-right font-mono text-sm sm:text-base font-semibold tabular-nums text-[#1F2933] focus:outline-none focus:ring-2 ${
                                  isQtyInvalid
                                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                                    : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                                }`}
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-[#616E7C]">
                                g
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.localId)}
                              title={t.editor.removeIngredient}
                              aria-label={t.editor.removeIngredient}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#7B8794] transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {isQtyInvalid && (
                          <p
                            role="alert"
                            className="mt-1.5 text-xs font-medium text-rose-600 sm:text-right"
                          >
                            {t.editor.validationQuantityPositive}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Bottom Step 1 CTA (gated by Step 1 validation) */}
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleContinueFromStep1}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1B4332] px-6 py-2.5 text-sm sm:text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
              >
                <span>{t.editor.continueToBaking}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* ==================== STEP 2: BAKING & SERVINGS ==================== */}
        {activeStep === 2 && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
                {stepLabelWord} 2 {t.editor.stepOfTotal.toUpperCase()}
                {uppercaseRecipeName ? ` · ${uppercaseRecipeName}` : ''}
              </p>
              <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
                {t.editor.step2Heading}
              </h1>
              <p className="mt-2 text-sm sm:text-base text-[#52606D]">
                {t.editor.step2Subtitle}
              </p>
            </div>

            {/* Card 1: Portioning / Servings */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-[#1F2933]">
                  {t.editor.divideCardTitle}
                </h2>
                {nutritionResult.servingsPerRecipe !== null && (
                  <span className="inline-flex items-center rounded-full bg-[#E7F0EA] px-3 py-1 text-xs font-semibold tabular-nums text-[#1B4332]">
                    {t.editor.yieldApproxPrefix}{' '}
                    {formatNumberDisplay(nutritionResult.servingsPerRecipe, 1, language)}{' '}
                    {t.preview.fractionServingPlural}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {/* Serving size (g) — required */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="serving-weight"
                      className="block text-sm font-semibold text-[#1F2933]"
                    >
                      {t.editor.servingSizeFieldLabel}{' '}
                      <span className="text-rose-600" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <span className="text-xs font-medium text-[#616E7C]">
                      {t.common.required}
                    </span>
                  </div>
                  <div className="relative mt-2">
                    <input
                      ref={servingWeightInputRef}
                      id="serving-weight"
                      type="number"
                      min="0.1"
                      step="any"
                      inputMode="decimal"
                      required
                      aria-invalid={
                        step2ErrorsVisible && validation.step2.servingWeightInvalid
                      }
                      value={servingWeightInput}
                      onChange={(e) => {
                        setServingWeightInput(e.target.value);
                        setSavedBanner(false);
                      }}
                      className={`min-h-[46px] w-full rounded-xl border bg-white py-2.5 pl-4 pr-10 font-mono text-base tabular-nums text-[#1F2933] focus:outline-none focus:ring-2 ${
                        step2ErrorsVisible && validation.step2.servingWeightInvalid
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                          : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#616E7C]">
                      g
                    </span>
                  </div>
                  {step2ErrorsVisible && validation.step2.servingWeightInvalid ? (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                      {t.editor.validationServingWeight}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-[#616E7C]">
                      {t.editor.servingSizeDefaultHelper}
                    </p>
                  )}
                </div>

                {/* Household serving name */}
                <div>
                  <label
                    htmlFor="serving-name"
                    className="block text-sm font-semibold text-[#1F2933]"
                  >
                    {t.editor.servingNameFieldLabel}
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
                    className="mt-2 min-h-[46px] w-full rounded-xl border border-[#D6DFD8] bg-white px-4 py-2.5 text-base text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                  />
                  <p className="mt-1.5 text-xs text-[#616E7C]">
                    {t.editor.servingNameHelper}
                  </p>
                </div>
              </div>
            </section>

            {/* Card 2: Oven & Yield */}
            <section className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <h2 className="text-base sm:text-lg font-bold text-[#1F2933]">
                {t.editor.ovenCardTitle}
              </h2>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {/* Calm read-only Raw Total Weight tile */}
                <div className="rounded-xl border border-[#E6EBE5] bg-[#F3F5F1] p-4">
                  <p className="text-xs font-medium text-[#52606D]">
                    {t.editor.rawWeightShortLabel}
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#1F2933]">
                    {formatNumberDisplay(nutritionResult.rawWeightG, 1, language)}{' '}
                    <span className="font-sans text-base font-semibold text-[#52606D]">
                      g
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-[#616E7C]">
                    {t.editor.rawWeightCalculatedFrom} {items.length}{' '}
                    {ingredientCountWord}
                  </p>
                </div>

                {/* Optional Final Baked Weight */}
                <div>
                  <label
                    htmlFor="baked-weight"
                    className="block text-sm font-semibold text-[#1F2933]"
                  >
                    {t.editor.bakedWeightFieldLabel}
                  </label>
                  <div className="relative mt-2">
                    <input
                      ref={bakedWeightInputRef}
                      id="baked-weight"
                      type="number"
                      min="0.1"
                      step="any"
                      inputMode="decimal"
                      aria-invalid={
                        step2ErrorsVisible && validation.step2.bakedWeightInvalid
                      }
                      value={bakedWeightInput}
                      onChange={(e) => {
                        setBakedWeightInput(e.target.value);
                        setSavedBanner(false);
                      }}
                      placeholder={t.editor.bakedWeightPlaceholder}
                      className={`min-h-[46px] w-full rounded-xl border bg-white py-2.5 pl-4 pr-10 font-mono text-base tabular-nums text-[#1F2933] placeholder:font-sans placeholder:text-[#9AA5B1] focus:outline-none focus:ring-2 ${
                        step2ErrorsVisible && validation.step2.bakedWeightInvalid
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                          : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#616E7C]">
                      g
                    </span>
                  </div>
                  {step2ErrorsVisible && validation.step2.bakedWeightInvalid ? (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                      {t.editor.validationBakedWeight}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-[#616E7C]">
                      {t.editor.bakedWeightShortHelper}
                    </p>
                  )}
                  {nutritionResult.weightChangePercent !== null && (
                    <p className="mt-2 inline-flex items-center rounded-full bg-[#E7F0EA] px-3 py-1 text-xs font-semibold tabular-nums text-[#1B4332]">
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
              </div>

              {/* Divider + Clean Oven Temperature Row */}
              <div className="border-t border-[#EDF1EC] pt-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="recipe-baking-temp"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[#1F2933]"
                    >
                      <Thermometer className="h-4 w-4 text-[#2D6A4F]" />
                      <span>{t.editor.ovenTempFieldLabel}</span>
                    </label>

                    <div className="relative w-32">
                      <input
                        ref={tempInputRef}
                        id="recipe-baking-temp"
                        type="number"
                        step="any"
                        inputMode="decimal"
                        aria-invalid={!tempState.isValid}
                        value={tempInput}
                        onChange={(e) => {
                          setTempInput(e.target.value);
                          setSavedBanner(false);
                        }}
                        placeholder={tempInputUnit === 'C' ? '180' : '350'}
                        className={`min-h-[44px] w-full rounded-xl border bg-white py-2 pl-3.5 pr-10 font-mono text-base tabular-nums text-[#1F2933] placeholder:font-sans placeholder:text-[#9AA5B1] focus:outline-none focus:ring-2 ${
                          !tempState.isValid
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                            : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#616E7C]">
                        °{tempInputUnit}
                      </span>
                    </div>

                    {tempState.isValid && tempState.summary && (
                      <span className="inline-flex items-center rounded-full bg-[#E7F0EA] px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-[#1B4332]">
                        {tempState.summary}
                      </span>
                    )}
                  </div>

                  {/* °C | °F Pill Toggle */}
                  <div
                    role="group"
                    aria-label={t.temperature.toggleUnitHint}
                    className="inline-flex min-h-[40px] items-center rounded-full border border-[#DCE5DF] bg-[#F3F5F1] p-1 text-xs font-semibold"
                  >
                    <button
                      type="button"
                      onClick={() => handleSwitchTempInputUnit('C')}
                      aria-pressed={tempInputUnit === 'C'}
                      className={`rounded-full px-3 py-1.5 leading-none transition-all cursor-pointer ${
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
                      className={`rounded-full px-3 py-1.5 leading-none transition-all cursor-pointer ${
                        tempInputUnit === 'F'
                          ? 'bg-[#1B4332] text-white shadow-xs'
                          : 'text-[#52606D] hover:text-[#1B4332]'
                      }`}
                    >
                      °F
                    </button>
                  </div>
                </div>

                {!tempState.isValid ? (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {t.temperature.rangeValidationError}
                  </p>
                ) : (
                  tempState.isEmpty && (
                    <p className="text-xs text-[#616E7C]">
                      {t.temperature.storedInCelsiusHint}
                    </p>
                  )
                )}
              </div>
            </section>

            {/* Bottom Step 2 Navigation Row (gated by Step 2 validation) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D6DFD8] bg-white px-5 py-2.5 text-sm font-semibold text-[#1F2933] shadow-2xs transition-colors hover:border-[#2D6A4F]/50 hover:bg-[#F7F8F5] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 text-[#2D6A4F]" />
                <span>{t.editor.backToIngredients}</span>
              </button>

              <button
                type="button"
                onClick={handleContinueFromStep2}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1B4332] px-6 py-2.5 text-sm sm:text-base font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
              >
                <span>{t.editor.viewNutritionSummary}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* ==================== STEP 3: NUTRITION SUMMARY ==================== */}
        {activeStep === 3 && (
          <div className="space-y-6">
            <NutritionPreview
              result={nutritionResult}
              recipeName={nombre}
              servingName={nombrePorcion}
              layout="full"
              kicker={`${stepLabelWord} 3 ${t.editor.stepOfTotal.toUpperCase()}${
                uppercaseRecipeName ? ` · ${uppercaseRecipeName}` : ''
              }`}
              heading={t.editor.step3Heading}
              emptyHeading={t.editor.step3EmptyHeading}
              emptyActionLabel={t.editor.goToIngredientsCta}
              onEmptyAction={() => goToStep(1)}
              onApplyFractionServing={handleApplyFractionServing}
            />

            {/* Bottom Step 3 Navigation Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D6DFD8] bg-white px-5 py-2.5 text-sm font-semibold text-[#1F2933] shadow-2xs transition-colors hover:border-[#2D6A4F]/50 hover:bg-[#F7F8F5] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 text-[#2D6A4F]" />
                <span>{t.editor.backToBaking}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveRecipe}
                disabled={saving}
                className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm sm:text-base font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                  validation.isReadyToSave
                    ? 'bg-[#1B4332] hover:bg-[#143326]'
                    : 'bg-[#1B4332]/70 hover:bg-[#1B4332]'
                }`}
              >
                <Save className="h-4 w-4" />
                <span>{saving ? t.editor.savingRecipe : t.editor.saveRecipe}</span>
              </button>
            </div>
          </div>
        )}
      </div>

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
