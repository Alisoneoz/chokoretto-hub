import type { Language, RecipeEditorItem } from '../types/database';

/**
 * Common quick-scale multipliers for pastry production batches.
 */
export const QUICK_SCALE_MULTIPLIERS = [0.5, 1, 1.5, 2, 3] as const;

export interface ScalableItem {
  localId: string;
  cantidad_g: number;
}

export interface ScaledRecipeItem<T extends ScalableItem = RecipeEditorItem> {
  item: T;
  /** Original base weight in grams */
  baseGrams: number;
  /** Exact unrounded scaled weight in grams */
  scaledGrams: number;
  /** Exact unrounded difference (scaledGrams - baseGrams) */
  deltaGrams: number;
}

/**
 * Computes the exact scaling multiplier from a base anchor weight and a target weight.
 * Returns null if either input is non-finite or <= 0.
 */
export function computeScaleFactor(
  baseGrams: number,
  targetGrams: number
): number | null {
  if (
    !Number.isFinite(baseGrams) ||
    !Number.isFinite(targetGrams) ||
    baseGrams <= 0 ||
    targetGrams <= 0
  ) {
    return null;
  }
  return targetGrams / baseGrams;
}

/**
 * Scales recipe items non-destructively without mutating base items.
 * Keeps scaledGrams and deltaGrams exact (unrounded) internally for downstream
 * nutrition math and single-pass display rounding.
 */
export function scaleRecipeItems<T extends ScalableItem>(
  items: readonly T[],
  scaleFactor: number
): ScaledRecipeItem<T>[] {
  const safeFactor =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;

  return items.map((item) => {
    const baseGrams =
      Number.isFinite(item.cantidad_g) && item.cantidad_g > 0 ? item.cantidad_g : 0;
    const scaledGrams = baseGrams * safeFactor;
    const deltaGrams = scaledGrams - baseGrams;

    return {
      item,
      baseGrams,
      scaledGrams,
      deltaGrams,
    };
  });
}

/**
 * Computes Baker's Percentages for each item relative to the selected anchor ingredient
 * (anchor = 100%). Returns null safely when the anchor is missing or its weight is <= 0.
 */
export function computeBakersPercentages<T extends ScalableItem>(
  items: readonly T[],
  anchorId: string | null
): Record<string, number> | null {
  if (!anchorId) return null;

  const anchor = items.find((item) => item.localId === anchorId);
  if (!anchor || !Number.isFinite(anchor.cantidad_g) || anchor.cantidad_g <= 0) {
    return null;
  }

  const percentages: Record<string, number> = {};
  for (const item of items) {
    const baseGrams =
      Number.isFinite(item.cantidad_g) && item.cantidad_g > 0 ? item.cantidad_g : 0;
    percentages[item.localId] = (baseGrams / anchor.cantidad_g) * 100;
  }

  return percentages;
}

/**
 * Accent-insensitive lowercase normalization helper for ingredient keyword matching.
 */
function normalizeIngredientLabel(value?: string | null): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Word-boundary regex matching common egg-based discrete ingredients in Spanish and English,
 * while avoiding false positives such as "eggplant" or "berenjena".
 */
const DISCRETE_EGG_REGEX =
  /\b(?:huevos?|yemas?|claras?|eggs?|egg\s+yolks?|egg\s+whites?)\b/i;

/**
 * Detects whether an ingredient is an egg-based discrete ingredient that should be
 * weighed in grams when scaling batches rather than rounded blindly by whole count.
 */
export function isDiscreteEggIngredient(
  nameEs?: string | null,
  nameEn?: string | null
): boolean {
  const es = normalizeIngredientLabel(nameEs);
  const en = normalizeIngredientLabel(nameEn);
  return DISCRETE_EGG_REGEX.test(es) || DISCRETE_EGG_REGEX.test(en);
}

const FLOUR_KEYWORD_REGEX = /\b(?:harinas?|flours?)\b/i;

/**
 * Picks the best default anchor ingredient for scaling:
 * 1. First flour-like ingredient with weight > 0
 * 2. Otherwise the heaviest ingredient with weight > 0
 * 3. Otherwise null
 */
export function selectDefaultAnchorId(
  items: readonly RecipeEditorItem[]
): string | null {
  const active = items.filter(
    (item) => Number.isFinite(item.cantidad_g) && item.cantidad_g > 0
  );
  if (active.length === 0) return null;

  const flourItem = active.find((item) => {
    const es = normalizeIngredientLabel(item.ingredient.nombre_es);
    const en = normalizeIngredientLabel(item.ingredient.nombre_en);
    return FLOUR_KEYWORD_REGEX.test(es) || FLOUR_KEYWORD_REGEX.test(en);
  });

  if (flourItem) return flourItem.localId;

  let heaviest = active[0];
  for (const item of active) {
    if (item.cantidad_g > heaviest.cantidad_g) {
      heaviest = item;
    }
  }
  return heaviest.localId;
}

/**
 * Rounds scaled gram quantities cleanly to at most 2 decimals for database persistence
 * when saving a scaled copy, preserving formula ratios accurately.
 */
export function roundPersistedGrams(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Smart gram formatter: displays clean whole numbers when integer-like,
 * otherwise rounds once to 1 decimal place (e.g., "250 g", "125.5 g").
 */
export function formatGrams(value: number, language: Language = 'en'): string {
  if (!Number.isFinite(value)) return '—';
  const rounded1 = Math.round((value + Number.EPSILON) * 10) / 10;
  const safe = Object.is(rounded1, -0) ? 0 : rounded1;
  const isWhole = Math.abs(safe - Math.round(safe)) < 1e-9;

  const formatted = new Intl.NumberFormat(language === 'es' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: isWhole ? 0 : 1,
    maximumFractionDigits: isWhole ? 0 : 1,
  }).format(safe);

  return `${formatted} g`;
}

/**
 * Formats a signed gram difference (e.g., "+250 g", "-125.5 g", "0 g").
 */
export function formatSignedGrams(delta: number, language: Language = 'en'): string {
  if (!Number.isFinite(delta)) return '—';
  const rounded1 = Math.round((delta + Number.EPSILON) * 10) / 10;
  const safe = Object.is(rounded1, -0) ? 0 : rounded1;
  if (Math.abs(safe) < 1e-9) {
    return '0 g';
  }
  const sign = safe > 0 ? '+' : '-';
  return `${sign}${formatGrams(Math.abs(safe), language)}`;
}

/**
 * Formats a numeric scaling multiplier cleanly (e.g., "2×", "0.5×", "1.25×").
 */
export function formatScaleFactor(
  factor: number,
  language: Language = 'en'
): string {
  if (!Number.isFinite(factor) || factor <= 0) return '—';
  const rounded2 = Math.round((factor + Number.EPSILON) * 100) / 100;
  const formatted = new Intl.NumberFormat(language === 'es' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rounded2);

  return `${formatted}×`;
}

/**
 * Formats a Baker's Percentage cleanly (e.g., "100%", "62.5%").
 */
export function formatPercent(value: number, language: Language = 'en'): string {
  if (!Number.isFinite(value)) return '—';
  const rounded1 = Math.round((value + Number.EPSILON) * 10) / 10;
  const safe = Object.is(rounded1, -0) ? 0 : rounded1;
  const isWhole = Math.abs(safe - Math.round(safe)) < 1e-9;

  const formatted = new Intl.NumberFormat(language === 'es' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: isWhole ? 0 : 1,
    maximumFractionDigits: isWhole ? 0 : 1,
  }).format(safe);

  return `${formatted}%`;
}

/**
 * Parses a positive target gram input string (supporting dot or comma decimals).
 */
export function parsePositiveGramsInput(raw: string): {
  isEmpty: boolean;
  value: number | null;
} {
  const cleaned = raw.trim().replace(',', '.');
  if (cleaned === '') {
    return { isEmpty: true, value: null };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) {
    return { isEmpty: false, value: null };
  }
  return { isEmpty: false, value: num };
}
