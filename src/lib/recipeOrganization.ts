import type {
  Recipe,
  RecipeCategory,
  RecipeInsert,
  RecipeStatus,
} from '../types/database';
import { parseNullableNumber } from './nutrition';
import { isMissingTempColumnError } from './temperature';

export const RECIPE_CATEGORIES: readonly RecipeCategory[] = [
  'cakes',
  'pies_tarts',
  'creams_fillings',
  'cookies',
  'chilled_desserts',
  'base_doughs',
  'frostings_glazes',
  'bakery',
  'other',
] as const;

export const RECIPE_STATUSES: readonly RecipeStatus[] = [
  'approved',
  'testing',
  'to_try',
] as const;

const CATEGORY_SET = new Set<string>(RECIPE_CATEGORIES);
const STATUS_SET = new Set<string>(RECIPE_STATUSES);

const BLOCK_D_COLUMNS = [
  'categoria',
  'estado',
  'parent_recipe_id',
  'etiqueta_version',
  'notas_variacion',
] as const;

/**
 * Safely normalizes a nullable category string from Supabase.
 */
export function normalizeRecipeCategory(value: unknown): RecipeCategory | null {
  if (typeof value !== 'string') return null;
  return CATEGORY_SET.has(value) ? (value as RecipeCategory) : null;
}

/**
 * Safely normalizes a lifecycle status string from Supabase, defaulting to 'approved'
 * so legacy rows or unmigrated databases behave cleanly.
 */
export function normalizeRecipeStatus(value: unknown): RecipeStatus {
  if (typeof value === 'string' && STATUS_SET.has(value)) {
    return value as RecipeStatus;
  }
  return 'approved';
}

/**
 * Normalizes a raw Supabase `recipes` row with safe defaults for Block A & Block D columns.
 */
export function normalizeRecipeRow(row: Partial<Recipe>): Recipe {
  return {
    ...(row as Recipe),
    temp_horno_c: parseNullableNumber(row.temp_horno_c),
    categoria: normalizeRecipeCategory(row.categoria),
    estado: normalizeRecipeStatus(row.estado),
    parent_recipe_id:
      typeof row.parent_recipe_id === 'string' && row.parent_recipe_id.trim().length > 0
        ? row.parent_recipe_id
        : null,
    etiqueta_version:
      typeof row.etiqueta_version === 'string' && row.etiqueta_version.trim().length > 0
        ? row.etiqueta_version
        : null,
    notas_variacion:
      typeof row.notas_variacion === 'string' && row.notas_variacion.trim().length > 0
        ? row.notas_variacion
        : null,
  };
}

/**
 * Returns true when a recipe belongs to the Kitchen Lab (still to try or under testing).
 */
export function isLabRecipe(recipe: Pick<Recipe, 'estado'>): boolean {
  return recipe.estado === 'to_try' || recipe.estado === 'testing';
}

export interface RecipeFamily {
  parentRecipe: Recipe | null;
  siblings: Recipe[];
  children: Recipe[];
  relatedCount: number;
}

/**
 * Resolves the parent, sibling variations, and child iterations linked to a given recipe.
 */
export function getRecipeFamily(target: Recipe, allRecipes: Recipe[]): RecipeFamily {
  const byId = new Map<string, Recipe>();
  for (const r of allRecipes) {
    byId.set(r.id, r);
  }

  const parentRecipe =
    target.parent_recipe_id && target.parent_recipe_id !== target.id
      ? byId.get(target.parent_recipe_id) ?? null
      : null;

  const siblings = target.parent_recipe_id
    ? allRecipes.filter(
        (r) => r.id !== target.id && r.parent_recipe_id === target.parent_recipe_id
      )
    : [];

  const children = allRecipes.filter(
    (r) => r.id !== target.id && r.parent_recipe_id === target.id
  );

  return {
    parentRecipe,
    siblings,
    children,
    relatedCount: (parentRecipe ? 1 : 0) + siblings.length + children.length,
  };
}

/**
 * Computes a fast lookup of how many related family members each recipe has.
 */
export function computeFamilyCounts(recipes: Recipe[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const recipe of recipes) {
    const family = getRecipeFamily(recipe, recipes);
    counts[recipe.id] = family.relatedCount;
  }
  return counts;
}

/**
 * Detects Postgres `42703` (undefined_column) or PostgREST `PGRST204` errors specifically
 * caused by unmigrated Block D columns (`categoria`, `estado`, `parent_recipe_id`,
 * `etiqueta_version`, `notas_variacion`).
 */
export function isMissingOrganizationColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as {
    code?: unknown;
    message?: unknown;
    details?: unknown;
    hint?: unknown;
  };
  const code = typeof errObj.code === 'string' ? errObj.code : '';
  const combinedText = [errObj.message, errObj.details, errObj.hint]
    .filter((part): part is string => typeof part === 'string')
    .join(' ')
    .toLowerCase();

  const mentionsColumn = BLOCK_D_COLUMNS.some((col) => combinedText.includes(col));
  if (!mentionsColumn) return false;

  return (
    code === '42703' ||
    code === 'PGRST204' ||
    combinedText.includes('column') ||
    combinedText.includes('schema cache')
  );
}

/**
 * Strips Block D organization fields from a RecipeInsert payload for graceful fallback.
 */
export function stripOrganizationColumns(payload: RecipeInsert): RecipeInsert {
  const {
    categoria: _cat,
    estado: _est,
    parent_recipe_id: _par,
    etiqueta_version: _ver,
    notas_variacion: _not,
    ...rest
  } = payload;
  return rest;
}

/**
 * Strips Block A `temp_horno_c` from a RecipeInsert payload for graceful fallback.
 */
export function stripTempColumn(payload: RecipeInsert): RecipeInsert {
  const { temp_horno_c: _temp, ...rest } = payload;
  return rest;
}

/**
 * Executes a Supabase recipe insert/update with automatic graceful fallback if Block A
 * (`temp_horno_c`) and/or Block D (`categoria`, `estado`, `parent_recipe_id`, etc.)
 * migrations have not yet been applied.
 */
export async function persistRecipeWithFallback<T>(
  payload: RecipeInsert,
  execute: (
    nextPayload: RecipeInsert
  ) => Promise<{ data: T | null; error: unknown }>
): Promise<{
  data: T | null;
  error: unknown;
  missingTempColumn: boolean;
  missingOrgColumns: boolean;
}> {
  let currentPayload = payload;
  let missingTempColumn = false;
  let missingOrgColumns = false;

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await execute(currentPayload);
    if (!res.error) {
      return {
        data: res.data,
        error: null,
        missingTempColumn,
        missingOrgColumns,
      };
    }

    if (!missingTempColumn && isMissingTempColumnError(res.error)) {
      missingTempColumn = true;
      currentPayload = stripTempColumn(currentPayload);
      continue;
    }

    if (!missingOrgColumns && isMissingOrganizationColumnError(res.error)) {
      missingOrgColumns = true;
      currentPayload = stripOrganizationColumns(currentPayload);
      continue;
    }

    return {
      data: res.data,
      error: res.error,
      missingTempColumn,
      missingOrgColumns,
    };
  }

  const finalRes = await execute(currentPayload);
  return {
    data: finalRes.data,
    error: finalRes.error,
    missingTempColumn,
    missingOrgColumns,
  };
}
