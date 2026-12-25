import type {
  CoreNutrientKey,
  Language,
  NutrientKey,
  OptionalNutrientKey,
  RecipeEditorItem,
  UnifiedIngredient,
} from '../types/database';

/**
 * Core nutrients required per 100 g edible portion (Venezuela INN TCA).
 */
export const CORE_NUTRIENT_KEYS: readonly CoreNutrientKey[] = [
  'calorias_kcal',
  'proteinas_g',
  'grasas_totales_g',
  'carbohidratos_totales_g',
  'carbohidratos_disponibles_g',
  'fibra_dietetica_g',
  'sodio_mg',
] as const;

/**
 * Optional nutrients (nullable; frequently absent in standard TCA rows).
 * NEVER silently converted to 0.
 */
export const OPTIONAL_NUTRIENT_KEYS: readonly OptionalNutrientKey[] = [
  'grasas_saturadas_g',
  'grasas_trans_g',
  'azucares_anadidos_g',
  'colesterol_mg',
] as const;

export const ALL_NUTRIENT_KEYS: readonly NutrientKey[] = [
  ...CORE_NUTRIENT_KEYS,
  ...OPTIONAL_NUTRIENT_KEYS,
] as const;

export type NutrientCoverageStatus = 'empty' | 'complete' | 'partial' | 'missing_all';

export interface MissingIngredientRef {
  localId: string;
  nombre_es: string;
  nombre_en: string | null;
  source_type: 'tca' | 'custom';
}

export interface ComputedNutrient {
  key: NutrientKey;
  /** Exact unrounded total across the whole batch (null if no ingredient has data) */
  totalBatch: number | null;
  /** Exact unrounded value per 100 g of effective weight (baked if provided, else raw) */
  per100g: number | null;
  /** Exact unrounded value per serving of effective weight */
  perServing: number | null;
  status: NutrientCoverageStatus;
  missingIngredients: MissingIngredientRef[];
}

export interface MissingNutrientNotice {
  key: NutrientKey;
  isOptional: boolean;
  status: 'partial' | 'missing_all';
  missingCount: number;
  totalCount: number;
  missingIngredients: MissingIngredientRef[];
}

export interface RecipeNutritionResult {
  /** Exact unrounded sum of all ingredient quantities in grams */
  rawWeightG: number;
  /** User-provided baked weight if valid (> 0), else null */
  bakedWeightG: number | null;
  /** Weight basis used for per-100g and per-serving calculations */
  effectiveWeightG: number;
  /** Whether baking yield adjustment is currently active */
  isBakedAdjusted: boolean;
  /** Percentage of raw weight retained after baking (e.g., 88.5%) */
  yieldPercent: number | null;
  /** Percentage of weight lost during baking (positive = moisture loss, negative = gain) */
  weightChangePercent: number | null;
  /** Configured serving size in grams */
  servingWeightG: number;
  /** Exact unrounded number of servings in the effective batch weight */
  servingsPerRecipe: number | null;
  /** Count of ingredients with quantity > 0 */
  activeIngredientCount: number;
  /** Exact unrounded nutrient calculations keyed by nutrient column */
  nutrients: Record<NutrientKey, ComputedNutrient>;
  /** Notices for any nutrients with NULL values in one or more active ingredients */
  missingNotices: MissingNutrientNotice[];
}

/**
 * Safely parse a numeric value from Supabase (which may return strings for `numeric` columns)
 * without ever coercing null/undefined/empty string to 0.
 */
export function parseNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Resolve the display name for a unified ingredient in the active language.
 * TCA rows use nombre_en when English is active (falling back to nombre_es if null).
 */
export function getIngredientDisplayName(
  ingredient: Pick<UnifiedIngredient, 'nombre_es' | 'nombre_en'>,
  language: Language
): string {
  if (language === 'en' && ingredient.nombre_en && ingredient.nombre_en.trim().length > 0) {
    return ingredient.nombre_en;
  }
  return ingredient.nombre_es;
}

/**
 * Exact, unrounded recipe nutrition calculation engine.
 *
 * Mathematical rules enforced:
 * 1. Sums exact unrounded nutrient values from all active ingredients (cantidad_g > 0).
 * 2. When bakedWeightG (> 0) is provided, recalculates per 100 g and per serving
 *    against bakedWeightG instead of rawWeightG.
 * 3. NEVER converts NULL values to 0. Tracks missing coverage transparently.
 * 4. Performs NO rounding here; rounding is applied strictly once at display time.
 */
export function calculateRecipeNutrition(params: {
  items: RecipeEditorItem[];
  bakedWeightG: number | null;
  servingWeightG: number;
}): RecipeNutritionResult {
  const { items, bakedWeightG, servingWeightG } = params;

  const activeItems = items.filter(
    (item) => Number.isFinite(item.cantidad_g) && item.cantidad_g > 0
  );

  let rawWeightG = 0;
  for (const item of activeItems) {
    rawWeightG += item.cantidad_g;
  }

  const validBakedWeight =
    bakedWeightG !== null && Number.isFinite(bakedWeightG) && bakedWeightG > 0
      ? bakedWeightG
      : null;

  const isBakedAdjusted = validBakedWeight !== null;
  const effectiveWeightG = isBakedAdjusted ? validBakedWeight : rawWeightG;

  const yieldPercent =
    rawWeightG > 0 && effectiveWeightG > 0 ? (effectiveWeightG / rawWeightG) * 100 : null;

  const weightChangePercent =
    rawWeightG > 0 && isBakedAdjusted
      ? ((rawWeightG - validBakedWeight) / rawWeightG) * 100
      : null;

  const validServingG =
    Number.isFinite(servingWeightG) && servingWeightG > 0 ? servingWeightG : 0;

  const servingsPerRecipe =
    effectiveWeightG > 0 && validServingG > 0 ? effectiveWeightG / validServingG : null;

  const nutrients = {} as Record<NutrientKey, ComputedNutrient>;
  const missingNotices: MissingNutrientNotice[] = [];

  for (const key of ALL_NUTRIENT_KEYS) {
    if (activeItems.length === 0) {
      nutrients[key] = {
        key,
        totalBatch: null,
        per100g: null,
        perServing: null,
        status: 'empty',
        missingIngredients: [],
      };
      continue;
    }

    let sumBatch = 0;
    let presentCount = 0;
    const missingIngredients: MissingIngredientRef[] = [];

    for (const item of activeItems) {
      const val = parseNullableNumber(item.ingredient[key]);
      if (val === null) {
        missingIngredients.push({
          localId: item.localId,
          nombre_es: item.ingredient.nombre_es,
          nombre_en: item.ingredient.nombre_en,
          source_type: item.source_type,
        });
      } else {
        // Exact unrounded contribution: (grams / 100) * nutrient_per_100g
        sumBatch += (item.cantidad_g / 100) * val;
        presentCount += 1;
      }
    }

    let status: NutrientCoverageStatus;
    let totalBatch: number | null;
    let per100g: number | null;
    let perServing: number | null;

    if (presentCount === 0) {
      // Every active ingredient has NULL for this nutrient: never fabricate 0.
      status = 'missing_all';
      totalBatch = null;
      per100g = null;
      perServing = null;
    } else {
      status = missingIngredients.length > 0 ? 'partial' : 'complete';
      totalBatch = sumBatch;
      per100g = effectiveWeightG > 0 ? (sumBatch / effectiveWeightG) * 100 : null;
      perServing =
        effectiveWeightG > 0 && validServingG > 0
          ? (sumBatch / effectiveWeightG) * validServingG
          : null;
    }

    nutrients[key] = {
      key,
      totalBatch,
      per100g,
      perServing,
      status,
      missingIngredients,
    };

    if (status === 'partial' || status === 'missing_all') {
      missingNotices.push({
        key,
        isOptional: (OPTIONAL_NUTRIENT_KEYS as readonly string[]).includes(key),
        status,
        missingCount: missingIngredients.length,
        totalCount: activeItems.length,
        missingIngredients,
      });
    }
  }

  return {
    rawWeightG,
    bakedWeightG: validBakedWeight,
    effectiveWeightG,
    isBakedAdjusted,
    yieldPercent,
    weightChangePercent,
    servingWeightG: validServingG,
    servingsPerRecipe,
    activeIngredientCount: activeItems.length,
    nutrients,
    missingNotices,
  };
}

/**
 * Returns the number of decimal places for final single-pass display rounding.
 */
export function getNutrientDecimals(key: NutrientKey): number {
  switch (key) {
    case 'calorias_kcal':
    case 'sodio_mg':
    case 'colesterol_mg':
      return 0;
    default:
      return 1;
  }
}

/**
 * Returns the physical unit for a nutrient key.
 */
export function getNutrientUnit(key: NutrientKey): string {
  switch (key) {
    case 'calorias_kcal':
      return 'kcal';
    case 'sodio_mg':
    case 'colesterol_mg':
      return 'mg';
    default:
      return 'g';
  }
}

/**
 * Applies rounding ONCE to a final unrounded value for display.
 * Returns null if value is null (caller renders an explicit missing indicator like "—").
 */
export function formatNutrientDisplay(
  value: number | null,
  key: NutrientKey,
  language: Language
): string | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const decimals = getNutrientDecimals(key);
  // Avoid displaying "-0" due to floating point inaccuracies
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  const safeValue = Object.is(rounded, -0) ? 0 : rounded;

  return new Intl.NumberFormat(language === 'es' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safeValue);
}

/**
 * Formats a general weight or percentage number for display (single final rounding).
 */
export function formatNumberDisplay(
  value: number | null,
  decimals: number,
  language: Language
): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  const safeValue = Object.is(rounded, -0) ? 0 : rounded;

  return new Intl.NumberFormat(language === 'es' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(safeValue);
}

/**
 * Converts a commercial supplier label's per-serving nutrient value to per-100g.
 * Preserves null values (never converts blank fields to 0).
 */
export function convertPerServingToPer100g(
  perServingValue: number | null,
  servingSizeG: number
): number | null {
  if (perServingValue === null || !Number.isFinite(perServingValue)) {
    return null;
  }
  if (!Number.isFinite(servingSizeG) || servingSizeG <= 0) {
    return null;
  }
  // Keep up to 4 decimal places to preserve mathematical precision for downstream recipes
  const raw = (perServingValue / servingSizeG) * 100;
  return Math.round((raw + Number.EPSILON) * 10000) / 10000;
}

export type ServingPreviewMode = 'weight' | 'fraction';

/**
 * Common pastry batch division presets (1/N slices or portions).
 */
export const BATCH_FRACTION_PRESETS = [2, 4, 6, 8, 10, 12, 16] as const;

/**
 * Computes exact unrounded nutrient amount for a 1/N batch fraction directly from
 * the unrounded whole-batch total (totalBatch / N).
 * Independent of baking moisture evaporation; preserves NULL strictly (never coerces to 0).
 */
export function calculatePerBatchFraction(
  totalBatch: number | null,
  divisor: number
): number | null {
  if (totalBatch === null || !Number.isFinite(totalBatch)) {
    return null;
  }
  if (!Number.isInteger(divisor) || divisor < 1) {
    return null;
  }
  return totalBatch / divisor;
}

/**
 * Computes the estimated weight of a single 1/N slice and labels its basis:
 * uses final baked weight when provided, otherwise falls back to raw total weight reference.
 */
export function computeEstimatedFractionWeight(
  result: Pick<RecipeNutritionResult, 'rawWeightG' | 'bakedWeightG' | 'isBakedAdjusted'>,
  divisor: number
): { grams: number; basis: 'baked' | 'raw' } | null {
  if (!Number.isInteger(divisor) || divisor < 1) {
    return null;
  }
  if (result.isBakedAdjusted && result.bakedWeightG !== null && result.bakedWeightG > 0) {
    return {
      grams: result.bakedWeightG / divisor,
      basis: 'baked',
    };
  }
  if (Number.isFinite(result.rawWeightG) && result.rawWeightG > 0) {
    return {
      grams: result.rawWeightG / divisor,
      basis: 'raw',
    };
  }
  return null;
}

/**
 * Rounds an estimated fraction weight cleanly (up to 1 decimal place) when applying
 * a batch fraction to a recipe's saved serving weight field.
 */
export function roundSuggestedServingGrams(grams: number): number {
  if (!Number.isFinite(grams) || grams <= 0) return 100;
  const rounded = Math.round((grams + Number.EPSILON) * 10) / 10;
  return rounded > 0 ? rounded : 0.1;
}
