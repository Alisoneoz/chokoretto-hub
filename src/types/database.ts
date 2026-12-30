/**
 * Core domain and Supabase table types for Chokoretto Hub.
 * All nutritional values are stored per 100 g edible portion.
 */

export type Language = 'es' | 'en';

export type IngredientSourceType = 'tca' | 'custom';

export type RecipeCategory =
  | 'cakes'
  | 'pies_tarts'
  | 'creams_fillings'
  | 'cookies'
  | 'chilled_desserts'
  | 'base_doughs'
  | 'frostings_glazes'
  | 'bakery'
  | 'other';

export type RecipeStatus = 'approved' | 'testing' | 'to_try';

/** Core nutrients required per 100 g edible portion */
export interface CoreNutrients {
  calorias_kcal: number | null;
  proteinas_g: number | null;
  grasas_totales_g: number | null;
  carbohidratos_disponibles_g: number | null;
  carbohidratos_totales_g: number | null;
  fibra_dietetica_g: number | null;
  sodio_mg: number | null;
}

/** Optional nutrients (nullable; NEVER silently converted to 0) */
export interface OptionalNutrients {
  grasas_saturadas_g: number | null;
  grasas_trans_g: number | null;
  azucares_anadidos_g: number | null;
  colesterol_mg: number | null;
}

export type NutrientValues = CoreNutrients & OptionalNutrients;

export type CoreNutrientKey = keyof CoreNutrients;
export type OptionalNutrientKey = keyof OptionalNutrients;
export type NutrientKey = keyof NutrientValues;

export interface TcaIngredient extends NutrientValues {
  id: string;
  codigo_inn: number | null;
  nombre_es: string;
  nombre_en: string | null;
}

export interface CustomIngredient extends NutrientValues {
  id: string;
  user_id: string;
  nombre: string;
  marca_proveedor: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Recipe {
  id: string;
  user_id: string;
  nombre: string;
  descripcion: string | null;
  categoria: RecipeCategory | null;
  estado: RecipeStatus;
  parent_recipe_id: string | null;
  etiqueta_version: string | null;
  notas_variacion: string | null;
  peso_crudo_total_g: number;
  peso_horneado_final_g: number | null;
  temp_horno_c: number | null;
  nombre_porcion: string;
  peso_porcion_g: number;
  formato_etiqueta: string;
  created_at: string;
  updated_at: string;
}

/** Insert payload for `public.recipes` (post-MVP columns are optional for unmigrated fallback) */
export interface RecipeInsert {
  user_id: string;
  nombre: string;
  descripcion: string | null;
  categoria?: RecipeCategory | null;
  estado?: RecipeStatus;
  parent_recipe_id?: string | null;
  etiqueta_version?: string | null;
  notas_variacion?: string | null;
  peso_crudo_total_g: number;
  peso_horneado_final_g: number | null;
  temp_horno_c?: number | null;
  nombre_porcion: string;
  peso_porcion_g: number;
  formato_etiqueta: string;
}

/** Update payload for `public.recipes` */
export type RecipeUpdate = Partial<RecipeInsert>;

export interface RecipeIngredientRow {
  id: string;
  recipe_id: string;
  user_id: string;
  source_type: IngredientSourceType;
  ingredient_id: string;
  cantidad_g: number;
}

export interface BrandProfile {
  id: string;
  user_id: string;
  nombre_pasteleria: string;
  logo_url: string | null;
  color_primario: string;
  color_fondo: string;
  tipografia: string;
  preferred_language: Language;
}

/** Unified in-memory representation of a searchable ingredient */
export interface UnifiedIngredient extends NutrientValues {
  id: string;
  source_type: IngredientSourceType;
  /** Primary display name in Spanish (or custom name) */
  nombre_es: string;
  /** Optional English name (only for TCA rows) */
  nombre_en: string | null;
  /** INN code for TCA rows */
  codigo_inn: number | null;
  /** Brand / supplier for custom ingredients */
  marca_proveedor: string | null;
}

/** Recipe line item used in the editor and calculation engine */
export interface RecipeEditorItem {
  /** Local React key / optional persisted row id */
  localId: string;
  source_type: IngredientSourceType;
  ingredient_id: string;
  cantidad_g: number;
  ingredient: UnifiedIngredient;
}
