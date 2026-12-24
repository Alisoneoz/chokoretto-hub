# Chokoretto Hub

A modular, mobile-first, bilingual (**ES / EN**) pastry management web application built around **Venezuela's National Institute of Nutrition (INN) Food Composition Table (TCA)**.

**Phase 1 (MVP)** delivers an exact, single-source-of-truth **Nutrition Facts Calculator** designed for pastry kitchens and artisanal bakeries—combining Venezuela's official TCA catalog with private commercial supplier labels while enforcing strict mathematical and `NULL`-safety rules.

- **Live Demo:** [https://chokoretto-hub.vercel.app/](https://chokoretto-hub.vercel.app/)
- **Architecture & Roadmap Context:** See [`docs/PROJECT_CONTEXT.md`](docs/PROJECT_CONTEXT.md) for verified deployment state, technical decisions, and incremental post-MVP blocks.

---

## Phase 1 (MVP) Features

- **Bilingual Experience (`ES | EN`)**: Instant language switcher pill in the authentication header, desktop sidebar, and mobile top bar. Spanish (`es`) is the default; selections persist in `localStorage` and sync to `brand_profiles.preferred_language`. Official TCA entries display `nombre_es` in Spanish and `nombre_en` (falling back to `nombre_es` when null) in English.
- **Mathematically Rigorous Nutrition Engine**:
  - Sums **exact unrounded** nutrient contributions across all recipe ingredients.
  - Applies display rounding **only once** to final rendered outputs (`src/lib/nutrition.ts`).
  - **Strictly Read-Only Preview**: Final nutritional figures in the live preview are locked and cannot be manually altered—users only edit ingredients, gram quantities, final baked weight, household serving name, and serving size in grams.
- **Baking Yield / Moisture Loss Adjustment**: Optional **Final baked weight (`peso_horneado_final_g`)** field dynamically recalculates all per-100 g and per-serving figures against actual post-bake weight and surfaces live moisture loss / weight change percentages.
- **Strict `NULL` Handling**: Optional supplier nutrients (`grasas_saturadas_g`, `grasas_trans_g`, `azucares_anadidos_g`, `colesterol_mg`) are **never** silently coerced to `0`. Missing values display explicit `N/D` / `N/A` indicators or partial-coverage warnings listing the exact ingredients lacking data.
- **Unified Instant Search & Commercial Pantry**:
  - Accent-insensitive search bar querying both `tca_venezuela` and the user's private `custom_ingredients` simultaneously (by Spanish name, English name, INN code, or brand/supplier).
  - Quick-add supplier ingredient modal featuring an automatic **per-serving to per-100 g converter** that preserves blank fields as `NULL`.
- **Responsive "Forest Green" UI & Auth**: Deep Forest Green (`#1B4332`), Sage Green (`#2D6A4F`), and Botanical Cream (`#F7F9F7`) mobile-first workspace with split-screen Recipe Editor on desktop, a floating **"Ver etiqueta" / "View Label"** drawer on mobile, and Supabase Auth (email & password).

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React
- **Backend & Database**: Supabase (PostgreSQL, Auth, Row Level Security)

---

## Database Architecture & Data Notes

The idempotent schema in [`supabase/schema.sql`](supabase/schema.sql) provisions five PostgreSQL tables with **Row Level Security (RLS) enabled on every table**:

| Table | Purpose | Security / RLS |
| --- | --- | --- |
| `tca_venezuela` | Official Venezuela INN Food Composition Table (values per 100 g edible portion) | `SELECT` allowed for authenticated users; client-side writes blocked via RLS and privilege revocation |
| `custom_ingredients` | Private commercial ingredients entered from local supplier labels | Per-user CRUD policies (`(select auth.uid()) = user_id`) |
| `recipes` | Saved pastry formulations, raw/baked weights, and serving metadata | Per-user CRUD policies (`(select auth.uid()) = user_id`) |
| `recipe_ingredients` | Line items linking recipes to `tca` or `custom` ingredients with gram amounts | Per-user CRUD policies (`(select auth.uid()) = user_id`) |
| `brand_profiles` | Per-user bakery identity and UI preferences (`preferred_language`) | Per-user CRUD policies (`(select auth.uid()) = user_id`) |

### TCA Dataset Import Note

- Running `supabase/schema.sql` seeds **15 starter Venezuelan pastry ingredients** (`INSERT ... ON CONFLICT (codigo_inn) DO NOTHING`) so the application is testable immediately out of the box.
- The **full 652-row bilingual INN TCA dataset** is imported separately into the `tca_venezuela` table via CSV in Supabase and is intentionally not committed to this repository.

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

Fill in your Supabase credentials from **Supabase Dashboard → Project Settings → API Keys**:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key-here
```

> **Note**: `src/lib/supabase.ts` prioritizes `VITE_SUPABASE_PUBLISHABLE_KEY` and maintains backward compatibility with `VITE_SUPABASE_ANON_KEY`. If variables are missing or still placeholders, the app displays a guided setup screen instead of crashing.

### 3. Provision the Supabase Schema

1. Open the **SQL Editor** in your Supabase project dashboard.
2. Paste and execute [`supabase/schema.sql`](supabase/schema.sql).
3. *(Optional for local development)* In **Authentication → Providers → Email**, you may disable **"Confirm email"** if you want newly created test accounts to sign in immediately without email verification.

### 4. Run Locally & Build

```bash
# Start development server
npm run dev

# Type-check and build for production
npm run build
```

---

## Roadmap (Coming Soon)

See [`docs/PROJECT_CONTEXT.md`](docs/PROJECT_CONTEXT.md) for the full block-by-block engineering roadmap and architectural decisions.

- **Advanced Nutrition Label Templates**: FDA, COVENIN 2952-1, and Minimalist label layouts with high-resolution PNG/PDF export and custom bakery logo upload.
- **Yield & Waste (`Mermas y Rendimiento`)**: Ingredient prep loss tracking and true batch yield costing.
- **Recipe Scaling (`Escalado de Recetas`)**: Baker's percentages and dynamic pan/batch scaling.
- **Inventory & Orders (`Inventario y Pedidos`)**: Stock alerts and customer order production sheets.
- **WhatsApp Center (`Centro WhatsApp`)**: Client order confirmations and label sharing.
- **PWA Support**: Offline-capable installable kitchen experience.

---

## Development Transparency & Credits

Built with AI-assisted development (Antigravity); architected, configured, and audited by Alison Estephany.

Human ownership encompasses defining strict nutritional and mathematical domain rules, designing the SaaS-ready PostgreSQL & RLS architecture, configuring Supabase authentication and environment security, and auditing all Venezuela INN TCA nutritional data.

---

## License

This project is licensed under the **MIT License** — Copyright (c) 2026 Alison Estephany. See the [`LICENSE`](LICENSE) file for details.
