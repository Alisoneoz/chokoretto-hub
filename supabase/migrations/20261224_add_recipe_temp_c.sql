-- ============================================================================
-- Chokoretto Hub - Post-MVP Block A Migration
-- Adds optional canonical baking temperature in Celsius (`temp_horno_c`) to
-- `public.recipes` with a safe physical range constraint (-40 C to 350 C).
--
-- HOW TO APPLY:
-- Run this idempotent SQL file directly in the Supabase SQL Editor.
-- ============================================================================

ALTER TABLE public.recipes
  ADD COLUMN IF NOT EXISTS temp_horno_c numeric;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'recipes_temp_horno_c_range'
      AND conrelid = 'public.recipes'::regclass
  ) THEN
    ALTER TABLE public.recipes
      ADD CONSTRAINT recipes_temp_horno_c_range
      CHECK (temp_horno_c IS NULL OR (temp_horno_c >= -40 AND temp_horno_c <= 350));
  END IF;
END
$$;
