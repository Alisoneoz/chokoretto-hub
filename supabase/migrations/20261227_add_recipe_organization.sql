-- ============================================================================
-- Chokoretto Hub - Post-MVP Block D Migration
-- Adds recipe organization, Kitchen Lab lifecycle status, and recipe variation
-- lineage columns to `public.recipes`:
--   - `categoria`: optional pastry category slug
--   - `estado`: lifecycle status (`approved` default, `testing`, `to_try`)
--   - `parent_recipe_id`: optional self-reference linking variations/iterations
--   - `etiqueta_version`: optional short version/variation label
--   - `notas_variacion`: optional variation diff or lab tasting/improvement notes
--
-- HOW TO APPLY:
-- Run this idempotent SQL file directly in the Supabase SQL Editor.
-- ============================================================================

ALTER TABLE public.recipes
  ADD COLUMN IF NOT EXISTS categoria text,
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS parent_recipe_id uuid REFERENCES public.recipes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS etiqueta_version text,
  ADD COLUMN IF NOT EXISTS notas_variacion text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'recipes_categoria_check'
      AND conrelid = 'public.recipes'::regclass
  ) THEN
    ALTER TABLE public.recipes
      ADD CONSTRAINT recipes_categoria_check
      CHECK (
        categoria IS NULL OR categoria IN (
          'cakes',
          'pies_tarts',
          'creams_fillings',
          'cookies',
          'chilled_desserts',
          'base_doughs',
          'frostings_glazes',
          'bakery',
          'other'
        )
      );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'recipes_estado_check'
      AND conrelid = 'public.recipes'::regclass
  ) THEN
    ALTER TABLE public.recipes
      ADD CONSTRAINT recipes_estado_check
      CHECK (estado IN ('approved', 'testing', 'to_try'));
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'recipes_parent_not_self_check'
      AND conrelid = 'public.recipes'::regclass
  ) THEN
    ALTER TABLE public.recipes
      ADD CONSTRAINT recipes_parent_not_self_check
      CHECK (parent_recipe_id IS NULL OR parent_recipe_id <> id);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_recipes_user_estado
  ON public.recipes (user_id, estado);

CREATE INDEX IF NOT EXISTS idx_recipes_user_parent
  ON public.recipes (user_id, parent_recipe_id);
