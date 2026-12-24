-- ============================================================================
-- Chokoretto Hub - Phase 1 (MVP) Database Schema
-- Idempotent PostgreSQL / Supabase Migration
-- Single Source of Truth: Venezuela INN Food Composition Table (TCA)
--                         + Private Commercial Supplier Ingredients
-- ============================================================================

-- Ensure pgcrypto is available for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper trigger function to keep updated_at current
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. tca_venezuela (Read-only official Venezuela INN Food Composition Table)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tca_venezuela (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_inn integer UNIQUE,
  nombre_es text NOT NULL,
  nombre_en text,
  -- Core nutrients per 100 g edible portion
  calorias_kcal numeric,
  proteinas_g numeric,
  grasas_totales_g numeric,
  carbohidratos_disponibles_g numeric,
  carbohidratos_totales_g numeric,
  fibra_dietetica_g numeric,
  sodio_mg numeric,
  -- Optional nutrients (nullable; NEVER silently default to 0)
  grasas_saturadas_g numeric,
  grasas_trans_g numeric,
  azucares_anadidos_g numeric,
  colesterol_mg numeric
);

CREATE INDEX IF NOT EXISTS idx_tca_venezuela_codigo_inn
  ON public.tca_venezuela (codigo_inn);
CREATE INDEX IF NOT EXISTS idx_tca_venezuela_nombre_es
  ON public.tca_venezuela (nombre_es);
CREATE INDEX IF NOT EXISTS idx_tca_venezuela_nombre_en
  ON public.tca_venezuela (nombre_en);

ALTER TABLE public.tca_venezuela ENABLE ROW LEVEL SECURITY;

-- Block client-side writes explicitly via privilege revocation and RLS policies
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.tca_venezuela FROM anon, authenticated;

DROP POLICY IF EXISTS "tca_venezuela_select_authenticated" ON public.tca_venezuela;
CREATE POLICY "tca_venezuela_select_authenticated"
  ON public.tca_venezuela
  FOR SELECT
  TO authenticated
  USING (true);

-- ============================================================================
-- 2. custom_ingredients (Private commercial supplier ingredients per user)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.custom_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  marca_proveedor text,
  -- Core nutrients per 100 g
  calorias_kcal numeric,
  proteinas_g numeric,
  grasas_totales_g numeric,
  carbohidratos_disponibles_g numeric,
  carbohidratos_totales_g numeric,
  fibra_dietetica_g numeric,
  sodio_mg numeric,
  -- Optional nutrients (nullable; NEVER silently default to 0)
  grasas_saturadas_g numeric,
  grasas_trans_g numeric,
  azucares_anadidos_g numeric,
  colesterol_mg numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_ingredients_user_id
  ON public.custom_ingredients (user_id);
CREATE INDEX IF NOT EXISTS idx_custom_ingredients_user_nombre
  ON public.custom_ingredients (user_id, nombre);

DROP TRIGGER IF EXISTS trg_custom_ingredients_updated_at ON public.custom_ingredients;
CREATE TRIGGER trg_custom_ingredients_updated_at
  BEFORE UPDATE ON public.custom_ingredients
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.custom_ingredients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "custom_ingredients_select_own" ON public.custom_ingredients;
CREATE POLICY "custom_ingredients_select_own"
  ON public.custom_ingredients
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "custom_ingredients_insert_own" ON public.custom_ingredients;
CREATE POLICY "custom_ingredients_insert_own"
  ON public.custom_ingredients
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "custom_ingredients_update_own" ON public.custom_ingredients;
CREATE POLICY "custom_ingredients_update_own"
  ON public.custom_ingredients
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "custom_ingredients_delete_own" ON public.custom_ingredients;
CREATE POLICY "custom_ingredients_delete_own"
  ON public.custom_ingredients
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================================================
-- 3. recipes (User pastry formulations)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  descripcion text,
  peso_crudo_total_g numeric NOT NULL DEFAULT 0,
  peso_horneado_final_g numeric,
  nombre_porcion text NOT NULL DEFAULT '1 porción',
  peso_porcion_g numeric NOT NULL DEFAULT 100,
  formato_etiqueta text NOT NULL DEFAULT 'covenin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recipes_user_id
  ON public.recipes (user_id);
CREATE INDEX IF NOT EXISTS idx_recipes_user_updated_at
  ON public.recipes (user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_recipes_updated_at ON public.recipes;
CREATE TRIGGER trg_recipes_updated_at
  BEFORE UPDATE ON public.recipes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "recipes_select_own" ON public.recipes;
CREATE POLICY "recipes_select_own"
  ON public.recipes
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recipes_insert_own" ON public.recipes;
CREATE POLICY "recipes_insert_own"
  ON public.recipes
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recipes_update_own" ON public.recipes;
CREATE POLICY "recipes_update_own"
  ON public.recipes
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recipes_delete_own" ON public.recipes;
CREATE POLICY "recipes_delete_own"
  ON public.recipes
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================================================
-- 4. recipe_ingredients (Join rows linking recipes to TCA or custom items)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.recipe_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('tca', 'custom')),
  ingredient_id uuid NOT NULL,
  cantidad_g numeric NOT NULL CHECK (cantidad_g >= 0)
);

CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_user_id
  ON public.recipe_ingredients (user_id);
CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe_id
  ON public.recipe_ingredients (recipe_id);

ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "recipe_ingredients_select_own" ON public.recipe_ingredients;
CREATE POLICY "recipe_ingredients_select_own"
  ON public.recipe_ingredients
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recipe_ingredients_insert_own" ON public.recipe_ingredients;
CREATE POLICY "recipe_ingredients_insert_own"
  ON public.recipe_ingredients
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recipe_ingredients_update_own" ON public.recipe_ingredients;
CREATE POLICY "recipe_ingredients_update_own"
  ON public.recipe_ingredients
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "recipe_ingredients_delete_own" ON public.recipe_ingredients;
CREATE POLICY "recipe_ingredients_delete_own"
  ON public.recipe_ingredients
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================================================
-- 5. brand_profiles (Per-user bakery branding & UI preferences)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.brand_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre_pasteleria text NOT NULL DEFAULT 'Chokoretto',
  logo_url text,
  color_primario text NOT NULL DEFAULT '#1B4332',
  color_fondo text NOT NULL DEFAULT '#FFFFFF',
  tipografia text NOT NULL DEFAULT 'Inter',
  preferred_language text NOT NULL DEFAULT 'es' CHECK (preferred_language IN ('es', 'en')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_brand_profiles_user_id
  ON public.brand_profiles (user_id);

DROP TRIGGER IF EXISTS trg_brand_profiles_updated_at ON public.brand_profiles;
CREATE TRIGGER trg_brand_profiles_updated_at
  BEFORE UPDATE ON public.brand_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.brand_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brand_profiles_select_own" ON public.brand_profiles;
CREATE POLICY "brand_profiles_select_own"
  ON public.brand_profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "brand_profiles_insert_own" ON public.brand_profiles;
CREATE POLICY "brand_profiles_insert_own"
  ON public.brand_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "brand_profiles_update_own" ON public.brand_profiles;
CREATE POLICY "brand_profiles_update_own"
  ON public.brand_profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "brand_profiles_delete_own" ON public.brand_profiles;
CREATE POLICY "brand_profiles_delete_own"
  ON public.brand_profiles
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================================================
-- Seed Data: 15 Realistic Venezuelan Pastry Ingredients (INN TCA Reference)
-- Values per 100 g edible portion. Optional nutrients remain NULL where the
-- standard INN TCA table does not report them.
-- ============================================================================
INSERT INTO public.tca_venezuela (
  codigo_inn,
  nombre_es,
  nombre_en,
  calorias_kcal,
  proteinas_g,
  grasas_totales_g,
  carbohidratos_disponibles_g,
  carbohidratos_totales_g,
  fibra_dietetica_g,
  sodio_mg,
  grasas_saturadas_g,
  grasas_trans_g,
  azucares_anadidos_g,
  colesterol_mg
)
VALUES
  (101, 'Harina de trigo, todo uso, enriquecida', 'All-purpose wheat flour, enriched', 364, 10.3, 1.0, 73.6, 76.3, 2.7, 2, 0.16, NULL, NULL, 0),
  (102, 'Almidón de maíz (Maicena)', 'Cornstarch', 381, 0.3, 0.1, 90.4, 91.3, 0.9, 9, NULL, NULL, NULL, 0),
  (103, 'Azúcar blanca refinada', 'Refined white sugar', 387, 0.0, 0.0, 99.9, 99.9, 0.0, 1, 0.0, NULL, NULL, 0),
  (104, 'Papelón (Panela de caña)', 'Papelon (unrefined cane sugar)', 351, 0.5, 0.1, 87.0, 87.0, 0.0, 29, NULL, NULL, NULL, 0),
  (105, 'Mantequilla con sal', 'Salted butter', 717, 0.9, 81.1, 0.1, 0.1, 0.0, 643, 51.4, NULL, NULL, 215),
  (106, 'Margarina vegetal con sal', 'Salted vegetable margarine', 719, 0.2, 80.5, 0.7, 0.7, 0.0, 750, 15.2, NULL, NULL, 0),
  (107, 'Aceite vegetal de maíz', 'Corn vegetable oil', 884, 0.0, 100.0, 0.0, 0.0, 0.0, 0, 12.9, NULL, NULL, 0),
  (108, 'Huevo de gallina, entero, crudo', 'Whole chicken egg, raw', 143, 12.6, 9.5, 0.7, 0.7, 0.0, 142, 3.1, NULL, NULL, 372),
  (109, 'Leche de vaca, líquida, entera', 'Whole cow milk, fluid', 61, 3.2, 3.3, 4.8, 4.8, 0.0, 43, 1.9, NULL, NULL, 10),
  (110, 'Leche condensada azucarada', 'Sweetened condensed milk', 321, 7.9, 8.7, 54.4, 54.4, 0.0, 127, 5.5, NULL, NULL, 34),
  (111, 'Crema de leche (Nata para batir)', 'Heavy whipping cream', 340, 2.1, 36.1, 2.8, 2.8, 0.0, 38, 23.0, NULL, NULL, 111),
  (112, 'Queso crema', 'Cream cheese', 342, 6.2, 34.2, 4.1, 4.1, 0.0, 321, 19.3, NULL, NULL, 110),
  (113, 'Cacao en polvo, sin azúcar', 'Unsweetened cocoa powder', 228, 19.6, 13.7, 24.7, 57.9, 33.2, 21, 8.1, NULL, NULL, 0),
  (114, 'Chocolate oscuro para repostería (60% cacao)', 'Dark baking chocolate (60% cocoa)', 546, 6.1, 35.2, 46.1, 54.1, 8.0, 10, 21.1, NULL, NULL, 3),
  (115, 'Cambur (Banana), maduro, crudo', 'Ripe banana (Cambur), raw', 89, 1.1, 0.3, 20.2, 22.8, 2.6, 1, 0.11, NULL, NULL, 0)
ON CONFLICT (codigo_inn) DO NOTHING;
