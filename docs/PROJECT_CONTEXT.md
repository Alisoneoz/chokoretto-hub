# Chokoretto Hub — Project Context & Architecture Source of Truth

> **Development Transparency:** Built with AI-assisted development (Antigravity); architected, configured, and audited by Alison Estephany.

This document is the living source of truth for **Chokoretto Hub**: verified production state, non-negotiable nutritional/mathematical domain rules, database and deployment conventions, incremental roadmap blocks, and technical decisions.

---

## 1. Overview & Tech Stack

**Chokoretto Hub** is a modular, mobile-first, bilingual (**ES** default / **EN**) pastry management web application built exclusively around **Venezuela's National Institute of Nutrition (INN) Food Composition Table (TCA)** and private commercial supplier labels.

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React
- **Backend & Database:** Supabase (PostgreSQL, Auth, Row Level Security, Storage in Block C)
- **Visual System:** Forest Green (`#1B4332`), Sage Green (`#2D6A4F`), Soft Sage Tint (`#E7F0EA`), Warm Alabaster (`#F7F8F5`) with ambient botanical sage/mint gradient canvas, Crisp White (`#FFFFFF`), Charcoal (`#1F2933`), Inter typography (`>= 12px` strict floor — see [`docs/DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md))

---

## 2. Verified Phase 1 Live State

### Repository & Deployment
- **GitHub Repository:** [`https://github.com/Alisoneoz/chokoretto-hub`](https://github.com/Alisoneoz/chokoretto-hub) — Public repository, **MIT License** (`LICENSE` kept untouched), clean initial commit `b91bd12` authored by `Alisoneoz`.
- **Live Vercel Deployment:** [`https://chokoretto-hub.vercel.app/`](https://chokoretto-hub.vercel.app/)
  - Auto-deploys from `main`.
  - Environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are stored as **Config** type in Vercel (client-side Vite variables; `src/lib/supabase.ts` also maintains backward compatibility with `VITE_SUPABASE_ANON_KEY`).

### Supabase Database & Operations
- **Core Tables (all with RLS enabled):**
  1. `tca_venezuela` — Official Venezuela INN Food Composition Table (values per 100 g edible portion). `SELECT` allowed for authenticated users; client-side writes blocked via RLS and privilege revocation.
  2. `custom_ingredients` — Private per-user commercial supplier ingredients (`(select auth.uid()) = user_id`).
  3. `recipes` — User pastry formulations (`(select auth.uid()) = user_id`).
  4. `recipe_ingredients` — Recipe line items referencing `tca` or `custom` (`(select auth.uid()) = user_id`).
  5. `brand_profiles` — Per-user bakery branding and `preferred_language` (`(select auth.uid()) = user_id`).
- **TCA Dataset:** The full **652-row bilingual INN TCA dataset** (including `vitamina_c_mg`) is imported into `tca_venezuela` via CSV in Supabase. `supabase/schema.sql` seeds 15 starter Venezuelan pastry ingredients (`ON CONFLICT (codigo_inn) DO NOTHING`) for fresh setups.
- **TCA Transcription Corrections:** Manual fixes to OCR/transcription issues in the INN TCA CSV are tracked and applied via `supabase/tca_corrections.sql` rather than client-side writes.
- **Supabase Free-Tier Operational Reminders:**
  - Projects pause after **7 days of inactivity** and have **no automatic backups** on the Free tier. Export periodic SQL/CSV snapshots of `recipes`, `custom_ingredients`, and `tca_venezuela` before major schema changes.

### Public Repository Hygiene
- Because the GitHub repository is **public**, commit only architecture, source code, migrations, documentation, and non-sensitive roadmap notes.
- **Never commit** `.env`, service keys, raw supplier contracts, private ingredient costs/pricing lists, or client PII.

---

## 3. Non-Negotiable Domain & Nutrition Rules

1. **Single Source of Truth:** Nutrition calculations use **only** `tca_venezuela` (per 100 g edible portion) and private `custom_ingredients`. Do not integrate external nutrition APIs or foreign food databases.
2. **Exact Unrounded Summation:** Sum exact unrounded nutrient contributions `(cantidad_g / 100) * value_per_100g` across all active ingredients.
3. **Single-Pass Display Rounding:** Apply rounding **only once** when formatting final displayed values (`src/lib/nutrition.ts`). Never feed rounded per-100 g values into per-serving calculations.
4. **Strictly Read-Only Outputs:** Final Nutrition Facts figures in the live preview are always locked (read-only). Users only edit ingredients, gram amounts, final baked weight, household serving name, and serving size in grams.
5. **Baking Yield Adjustment:** When `peso_horneado_final_g` is provided (`> 0`), recalculate all per-100 g and per-serving figures against the real baked weight to account for moisture loss/yield.
6. **Strict `NULL` Handling:** Optional nutrients (`grasas_saturadas_g`, `grasas_trans_g`, `azucares_anadidos_g`, `colesterol_mg`) must **never** be silently converted to `0`. Missing data must display explicit `N/D` / `N/A` states or partial-coverage warnings naming the affected ingredients.
7. **Temperature Invariance:** Canonical baking temperature (`temp_horno_c`, stored in Celsius) is a physical oven setting and must **never** be multiplied when scaling a recipe.
8. **Bilingual Parity & English Codebase:** All code comments, SQL comments, TypeScript types, CSS classes, and developer documentation are written in **English**. All user-facing strings, presets, tooltips, warnings, and errors are bilingual (**ES** default, **EN** supported) via `src/i18n/translations.ts`.

---

## 4. Post-MVP Roadmap (Incremental Blocks)

### Block A — Context Doc, Live URL & Bidirectional Temperature Converter (`°C <-> °F`)
- **Status:** Shipped and live on Vercel ([`https://chokoretto-hub.vercel.app/`](https://chokoretto-hub.vercel.app/)).
- **Scope:**
  - Living `docs/PROJECT_CONTEXT.md` and live Vercel URL added to `README.md`.
  - Pure bidirectional temperature helpers (`src/lib/temperature.ts`) with validation (`-40` to `350 °C` / `-40` to `662 °F`), fractional hints, and common pastry presets (`150`, `160`, `170`, `175`, `180`, `200`, `220` °C).
  - Independent `°C | °F` display preference persisted in `localStorage` (`chokoretto_temp_unit`), decoupled from `ES | EN` language selection.
  - Global navbar popover (`TemperatureConverterPopover`) next to `LanguageToggle` in `AppLayout`.
  - Optional per-recipe baking temperature input saved canonically to `recipes.temp_horno_c` (empty -> `NULL`), card badge with quick toggle/preview on `RecipesDashboard`, and graceful fallback notice if `temp_horno_c` has not yet been migrated in Supabase.

### Block B — Saved Recipes Vault & Anchor-Ingredient Scaling Calculator
- **Status:** Shipped (`f8497e1`) and live on Vercel.
- **Scope:**
  - Pure scaling helper library (`src/lib/scaling.ts`) for scale factor computation, non-destructive unrounded item scaling, Baker's Percentage relative to anchor (`100%`), word-boundary discrete egg detection, and display formatters.
  - Upgraded Saved Recipes Vault (`src/components/RecipesDashboard.tsx`) with live search, ingredient counts, raw/baked weights, clickable `temp_horno_c` toggle, and quick actions (*Open & Scale*, *Edit*, *Duplicate*, *Delete*).
  - Non-destructive `RecipeDetailView` (`src/components/RecipeDetailView.tsx`) supporting anchor-ingredient scaling (defaulting to flour or heaviest ingredient), quick multipliers (`0.5×`, `1×`, `1.5×`, `2×`, `3×`), optional Baker's % column, discrete egg weighing tip, local production checklist with progress counter, **"Save as New Copy"** (preserving unchanged `temp_horno_c` and Block A migration fallback), and live invariant Nutrition Facts preview.

### Block B.5 — Design System, Unified Forest Green Shell, Validated 3-Step Editor & 3-Tab Recipe Detail
- **Status:** Shipped (ready for Vercel auto-deploy on push).
- **Scope:**
  - Permanent `docs/DESIGN_SYSTEM.md` rulebook enforcing a strict `>= 12px` typography floor (`0` uses of `text-[10px]` / `text-[11px]`), `min-h-[44px]` touch targets, crisp `rounded-2xl` white cards, and ambient botanical sage/mint radial gradient canvas (`.bg-botanical-canvas`).
  - Unified application shell (`AppLayout`) pairing the permanent full-height Deep Forest Green (`#1B4332`) left sidebar (active modules only + `SidebarContextPortal` for Editor/Detail controls) with a permanently visible top utility navbar (breadcrumbs, streamlined `°C/°F` downward-opening converter, `ES | EN` toggle, and user account menu).
  - Calm 3-step guided `RecipeEditor` (`1. Ingredients` → `2. Baking` → `3. Nutrition`) backed by `src/lib/recipeValidation.ts` (required-field cues, inline errors, step gating, honest validation-backed checkmarks, and honest Step 3 empty state).
  - De-cluttered 3-tab `RecipeDetailView` (**Recipe**, **Scale Batch** with smart `1×` column hiding, and full-width **Nutrition** with 4 Hero KPI cards and collapsed-by-default amber `NULL` disclosure bar).

### Block C — Visual Logbook, Packaging & Kitchen Logistics *(Next)*
- **Categorized Private Photo Gallery** (`recipe-inspirations` Supabase Storage bucket with RLS scoped by `auth.uid()`, client-side HTML5 Canvas image compression, short-lived **signed URLs**, and optional clickable `external_url` for Drive / Pinterest / Instagram / YouTube — **never** embed Drive links as `<img>` `src`):
  - Photo categories: **Decoration Inspiration**, **My Bakes / Reference Results** (photos of finished preparations with optional date/notes), and **Packaging Ideas & Finished Packaging**.
- **Packaging, Refrigeration & Transport Notes:** Dedicated structured fields on each recipe for packaging ideas/tips (`tips_empaque`), refrigeration & storage guidance (`tips_refrigeracion`), and transport/delivery tips (`tips_transporte`), surfaced in a clean dedicated tab inside `RecipeDetailView`.

### Block D — Recipe Categories, Variations (Lineage) & Kitchen Lab (`Laboratorio`)
- **Status:** Shipped on `main` (apply `supabase/migrations/20261227_add_recipe_organization.sql` in Supabase SQL Editor; graceful fallback active until applied).
- **Scope:**
  - Idempotent SQL migration (`supabase/migrations/20261227_add_recipe_organization.sql`) adding `categoria`, `estado` (`approved` default, `testing`, `to_try`), `parent_recipe_id` (`ON DELETE SET NULL`), `etiqueta_version`, and `notas_variacion` to `public.recipes`.
  - Pure organization & fallback helper library (`src/lib/recipeOrganization.ts`) normalizing rows, resolving parent/sibling/child recipe families, and degrading gracefully if Block A or Block D migrations are not yet applied.
  - **Kitchen Lab (`Laboratorio`)** active module in the Forest Green sidebar (with live count badge) + status/category pill filters and 1-click **"Promote to approved"** in `RecipesDashboard` and `RecipeDetailView`.
  - **Recipe Variations & Lineage:** Step 1 Editor supports Category, Lifecycle Status, optional Base Recipe link, Version Label, and Variation/Tasting Notes; `RecipeDetailView` renders the browsable recipe family card and a 1-click **"Create variation / test"** workflow that clones ingredients and links `parent_recipe_id`.

### Block E — Recipe Costing & Pricing Calculator (`Calculadora de Costos y Precios`) *(Planned)*
- **Private per-user ingredient costs (Supabase RLS, never committed to public repo):** Store purchase price and package weight/size per ingredient (for both TCA-linked staple purchases and `custom_ingredients`) with automatic cost-per-gram normalization.
- **Live recipe & scaled-batch costing:** Exact unrounded summation of ingredient costs across the batch and per serving, updating dynamically when scaling (`0.5×`, `2×`, anchor weight) and handling missing unit costs transparently (`N/D`, never silently coerced to `0`).
- **Pricing & margin calculator:** Optional packaging/box cost, labor/overhead percentage, target profit margin/markup, suggested retail price per batch and per serving, and optional multi-currency reference (e.g. USD / VES exchange rate input).

### Block F — Hybrid Bulk Recipe Importer (Local PDF/Text + Gemini Flash AI Vision)
- **Status:** Block F v1 (Local Mode) shipped on `main` (`c7704bd`); Block F.2 (Hybrid AI Vision Edge Function + Page-Range Selector + Photo/Screenshot Upload) implemented locally (requires setting `GEMINI_API_KEY` secret and deploying `supabase/functions/extract-recipes` in Supabase to enable AI Mode; Local Mode works immediately with zero backend keys).
- **Scope:**
  - **Local Mode (Free, instant, 100% browser-side):** Client-side PDF text extraction (`src/lib/pdfExtractor.ts`) lazily loading `pdfjs-dist` and its local Vite worker bundle (`?url`) with `(x, y)` coordinate line reconstruction, 2-column slide splitting, page-range filtering, live page progress, and scanned-PDF detection, paired with pure deterministic recipe parsing and Venezuelan pastry catalog matching (`src/lib/recipePdfParser.ts`).
  - **AI Mode (All-terrain multimodal via Supabase Edge Function):** Secure Deno Edge Function (`supabase/functions/extract-recipes/index.ts`) verifying Supabase Auth JWTs, reading `GEMINI_API_KEY` exclusively from Supabase Secrets, enforcing batch limits (`MAX_PAGES_PER_BATCH = 3`) and payload caps, calling `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL` secret) with strict Structured JSON Output (`responseSchema`), and exposing a clean hook point for future SaaS per-user page quotas.
  - **Client-Side Visual Pipeline & Photos (`src/lib/pdfPageRenderer.ts`, `src/lib/aiRecipeExtractor.ts`):** Flexible page-range parser (`6-15`, `6, 12-15, 49`), HTML5 Canvas JPEG rendering for PDF pages (max 1400 px, 0.78 quality) and uploaded recipe photos/screenshots (`.jpg`, `.png`, `.webp`), polite free-tier batching (`3` pages/request) with full `AbortSignal` cancellation, and 100% deterministic local TCA/Pantry matching (`matchIngredientToCatalog`) so AI never calculates or fabricates nutrition values.
  - **Unified 3-Stage Importer UI (`src/components/BulkPdfImporter.tsx`):** Engine mode cards (**Local Mode · Free** vs **AI Mode · Gemini Flash**), pre-staged PDF card with detected page count and page-range selector, **Upload Photos / Screenshots** tab (AI mode), **Paste Text** tab (Local mode), 1-click rescue actions between modes, inline searchable TCA/Pantry picker + quick-add supplier modal, batch Kitchen Lab status/origin tagging, and persistence via `persistRecipeWithFallback`.

### Later Phases *(Planned)*
- **Advanced Nutrition Label Templates:** FDA, COVENIN 2952-1, and Minimalist formats with PNG/PDF export, custom bakery logo upload, and Vite dynamic code splitting to reduce main bundle size.
- **Business Operations Modules:** Yield & Waste (`Mermas y Rendimiento`), Inventory & Orders (`Inventario y Pedidos`), and WhatsApp Center (`Centro WhatsApp`).
- **Platform Hardening:** Installable PWA support and re-enabling Supabase Auth **"Confirm email"** before opening public signups.

---

## 5. Technical Decisions Log

- **[2026-12] Canonical Publishable Key (`VITE_SUPABASE_PUBLISHABLE_KEY`):** Adopted Supabase's modern `sb_publishable_...` key naming convention in `src/lib/supabase.ts` and Vercel (stored as Config type) while maintaining fallback compatibility with `VITE_SUPABASE_ANON_KEY`.
- **[2026-12] Idempotent Incremental Migrations (`supabase/migrations/`):** Kept `supabase/schema.sql` as the clean Phase 1 baseline and introduced timestamped, idempotent SQL migration files under `supabase/migrations/` for post-MVP schema additions (starting with `20261224_add_recipe_temp_c.sql`).
- **[2026-12] Canonical Celsius Storage (`recipes.temp_horno_c`):** Store baking temperature exclusively in Celsius (`numeric`, range `-40..350`) in PostgreSQL while allowing users to view and enter values in either `°C` or `°F` via a client-side `localStorage` unit preference (`chokoretto_temp_unit`), completely decoupled from UI language (`es`/`en`).
- **[2026-12] Graceful Unmigrated Column Fallback:** Recipe loading and saving detect missing-column Postgres/PostgREST errors (`42703` / `PGRST204`) when `temp_horno_c` is not yet applied in Supabase, retrying the save without `temp_horno_c` so core recipe workflows never break and showing a clear bilingual migration reminder.
- **[2026-12] Non-Destructive Anchor Scaling & Invariant Properties:** Scaling operates strictly in local preview state (`RecipeDetailView`) using exact unrounded ratios from `src/lib/scaling.ts`, guaranteeing per-100 g nutrition invariance and keeping `temp_horno_c` strictly unchanged when saving a scaled copy (`roundPersistedGrams` caps persisted copy grams at 2 decimals).
- **[2026-12] Dual Serving Mode (`g` vs `1/N` Batch Fraction) & Water-Loss Basis Clarity:** New recipes initialize serving weight (`peso_porcion_g`) to `100 g`. `NutritionPreview` provides a non-destructive toggle between **By weight (`g`)** and **By batch fraction (`1/N`)** (`1/2` through `1/16` plus custom integer `N >= 1`). Fraction nutrients are computed directly from `unroundedTotalBatch / N` with single-pass display rounding—remaining valid without `peso_horneado_final_g` because normal baking water evaporation does not remove macronutrients from a whole-batch fraction—while **Per 100 g** values explicitly display **Raw weight basis** (`Base cruda`) vs **Baked weight basis** (`Base horneada`) so bakers understand nutrient concentration when moisture evaporates.
- **[2027-01] Block F.2 Hybrid All-Terrain Importer (`Local pdfjs-dist` + `Gemini Flash` Supabase Edge Function):** Upgraded the recipe importer to a hybrid architecture pairing the zero-cost client-side parser with an optional multimodal AI vision backend (`supabase/functions/extract-recipes/index.ts`). The Edge Function verifies the caller's Supabase Auth JWT, reads `GEMINI_API_KEY` (and optional `GEMINI_MODEL`, defaulting to `gemini-3.5-flash-lite`) solely from Supabase Secrets (never bundled in Vite), enforces `MAX_PAGES_PER_BATCH = 3` with strict Structured JSON Output (`responseSchema`), and supports both arbitrary/scanned PDF layouts (rendered locally via `src/lib/pdfPageRenderer.ts` with a flexible page-range selector) and uploaded recipe photos/screenshots. Every AI-extracted ingredient still passes through Chokoretto Hub's deterministic `matchIngredientToCatalog` and TCA/Pantry nutrition engine (`src/lib/nutrition.ts`), preserving all non-negotiable nutrition rules and preparing a clean server-side hook for future SaaS page-quota limits.
- **[2026-12] Block F Client-Side Bulk PDF Importer (`pdfjs-dist` lazy-loaded):** Adopted Mozilla's `pdfjs-dist` dynamically imported with Vite's `?url` local worker bundling (`src/lib/pdfExtractor.ts`) so recipe book PDFs are parsed 100% privately in the browser with zero backend or external API keys and zero impact on initial app load. Combined `(x, y)` coordinate line reconstruction with a deterministic multi-recipe parser and Venezuelan culinary synonym matcher (`src/lib/recipePdfParser.ts`), flagging non-gram household units for baker confirmation before saving and preserving strict TCA-only nutrition calculations.
- **[2026-12] Block D Recipe Organization, Kitchen Lab & Variation Lineage (`20261227_add_recipe_organization.sql`):** Added optional pastry `categoria`, lifecycle `estado` (`approved` default, `testing`, `to_try`), self-referencing `parent_recipe_id` (`ON DELETE SET NULL`), `etiqueta_version`, and `notas_variacion` to `public.recipes`. Unified the Kitchen Lab experience as both a recipe status and a dedicated sidebar workspace (`Laboratorio`) sharing the same `recipes` table—eliminating data duplication when promoting test bakes to approved master recipes—backed by graceful unmigrated-column fallback (`persistRecipeWithFallback`).
- **[2026-12] Design System, Unified Forest Green Sidebar + Persistent Top Utility Navbar, Real Editor Validation & 3-Tab Recipe Detail Workspace (`docs/DESIGN_SYSTEM.md`):** Established the permanent visual rulebook enforcing a strict `>= 12px` typography floor (`0` uses of `text-[10px]` / `text-[11px]`), `min-h-[44px]` touch targets, and subtle botanical sage/mint radial gradient canvas (`.bg-botanical-canvas`). Combined the grounding full-height Forest Green (`#1B4332`) left sidebar across all desktop views (active modules only, zero truncation, slide-over drawer on mobile) with a permanently visible top utility navbar (contextual breadcrumb left; streamlined `°C/°F` downward-opening converter, `ES | EN` toggle, and user account menu with discreet roadmap note right). Contextual controls for `RecipeEditor` and `RecipeDetailView` portal cleanly into the same `#1B4332` sidebar on desktop (`SidebarContextPortal`) and collapse to a 1-tap horizontal `#1B4332` pill capsule on mobile/tablet. Added pure validation helpers (`src/lib/recipeValidation.ts`) with required-field cues, inline errors, step gating on Continue/Save, honest validation-backed checkmarks, and an honest Step 3 empty state when ingredients are missing. Refactored `NutritionPreview` with 4 Hero KPI cards and a collapsed-by-default amber `NULL` disclosure bar, and redesigned `RecipeDetailView` into 3 single-focus sub-views (**Recipe**, **Scale Batch** with smart `1×` column hiding, and full-width **Nutrition**).
- **[2026-12] Read-Only Official TCA & Patch Workflow:** Client writes to `tca_venezuela` remain revoked and blocked by RLS; any data corrections to the imported 652-row INN TCA table are applied manually in Supabase via SQL patches (`supabase/tca_corrections.sql`).

---

## 6. AI Collaboration Protocol Checklist

When starting any new implementation block or PR on Chokoretto Hub:
1. Read `docs/PROJECT_CONTEXT.md` first to align with live deployment state, constraints, and roadmap order.
2. Inspect affected files before editing; never modify `LICENSE`, `.env`, or `supabase/schema.sql` for incremental post-MVP migrations.
3. Keep all code comments, SQL comments, TypeScript types, CSS classes, and docs in **English**; keep all UI copy bilingual (**ES** default, **EN** supported) in `src/i18n/translations.ts`.
4. Preserve all non-negotiable nutrition rules (unrounded summation, single-pass display rounding, read-only preview, strict `NULL` handling, read-only `tca_venezuela`).
5. Never read, print, or commit secrets from `.env`.
6. Run `npm run build` (`tsc -b && vite build`) and inspect `git status` before handing off; never auto-commit or push unless explicitly instructed.
7. Update the roadmap status and Technical Decisions Log in `docs/PROJECT_CONTEXT.md` as each block completes.
