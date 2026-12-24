import type {
  CustomIngredient,
  TcaIngredient,
  UnifiedIngredient,
} from '../types/database';
import { parseNullableNumber } from './nutrition';

/**
 * Normalizes a Supabase `tca_venezuela` row into a UnifiedIngredient
 * ensuring numeric columns are parsed safely without converting NULL to 0.
 */
export function mapTcaToUnified(row: TcaIngredient): UnifiedIngredient {
  return {
    id: row.id,
    source_type: 'tca',
    nombre_es: row.nombre_es,
    nombre_en: row.nombre_en ?? null,
    codigo_inn: row.codigo_inn ?? null,
    marca_proveedor: null,
    calorias_kcal: parseNullableNumber(row.calorias_kcal),
    proteinas_g: parseNullableNumber(row.proteinas_g),
    grasas_totales_g: parseNullableNumber(row.grasas_totales_g),
    carbohidratos_disponibles_g: parseNullableNumber(row.carbohidratos_disponibles_g),
    carbohidratos_totales_g: parseNullableNumber(row.carbohidratos_totales_g),
    fibra_dietetica_g: parseNullableNumber(row.fibra_dietetica_g),
    sodio_mg: parseNullableNumber(row.sodio_mg),
    grasas_saturadas_g: parseNullableNumber(row.grasas_saturadas_g),
    grasas_trans_g: parseNullableNumber(row.grasas_trans_g),
    azucares_anadidos_g: parseNullableNumber(row.azucares_anadidos_g),
    colesterol_mg: parseNullableNumber(row.colesterol_mg),
  };
}

/**
 * Normalizes a Supabase `custom_ingredients` row into a UnifiedIngredient.
 */
export function mapCustomToUnified(row: CustomIngredient): UnifiedIngredient {
  return {
    id: row.id,
    source_type: 'custom',
    nombre_es: row.nombre,
    nombre_en: null,
    codigo_inn: null,
    marca_proveedor: row.marca_proveedor ?? null,
    calorias_kcal: parseNullableNumber(row.calorias_kcal),
    proteinas_g: parseNullableNumber(row.proteinas_g),
    grasas_totales_g: parseNullableNumber(row.grasas_totales_g),
    carbohidratos_disponibles_g: parseNullableNumber(row.carbohidratos_disponibles_g),
    carbohidratos_totales_g: parseNullableNumber(row.carbohidratos_totales_g),
    fibra_dietetica_g: parseNullableNumber(row.fibra_dietetica_g),
    sodio_mg: parseNullableNumber(row.sodio_mg),
    grasas_saturadas_g: parseNullableNumber(row.grasas_saturadas_g),
    grasas_trans_g: parseNullableNumber(row.grasas_trans_g),
    azucares_anadidos_g: parseNullableNumber(row.azucares_anadidos_g),
    colesterol_mg: parseNullableNumber(row.colesterol_mg),
  };
}

/**
 * Accent-insensitive search normalization for Spanish & English ingredient queries.
 */
export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}
