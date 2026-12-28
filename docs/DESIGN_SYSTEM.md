# Chokoretto Hub — Design System & Visual Rulebook

This document defines the permanent visual, typographic, spacing, and interaction standards for **Chokoretto Hub**. All new screens and refactors must comply with these rules.

---

## 1. Brand Color Palette

Chokoretto Hub uses a calm, botanical kitchen aesthetic anchored by Deep Forest Green, soft sage/eucalyptus accents, crisp white surfaces, and subtle neutral hairlines.

| Role | Token / Value | Usage |
| :--- | :--- | :--- |
| **Primary Brand** | `#1B4332` (`--color-forest`) | Top pill navbar capsule, active step pills, featured Calories KPI card, primary CTA buttons |
| **Primary Hover** | `#143326` (`--color-forest-hover`) | Hover/active state for primary Forest Green actions |
| **Botanical Accent** | `#2D6A4F` (`--color-sage`) | Secondary icons, uppercase kickers, focus rings, positive deltas |
| **Soft Sage Tint** | `#E7F0EA` (`--color-sage-soft`) | Completed step pills, ingredient count chips, live oven conversion badges, active accents |
| **Warm Alabaster Canvas** | `#F7F8F5` (`--color-alabaster`) | Base viewport background underneath the ambient botanical gradient |
| **Crisp Surface** | `#FFFFFF` | Primary cards, inputs, modal surfaces, active navbar pill |
| **Muted Surface** | `#F3F5F1` | Read-only summary tiles (e.g., Raw Total Weight), secondary pills, subtle table headers |
| **Hairline Border** | `#E3E8E2` / `#D6DFD8` | Crisp 1px card boundaries, row dividers, and input borders |
| **Primary Ink** | `#1F2933` (`--color-charcoal`) | Headings, primary labels, ingredient names, high-contrast numbers |
| **Secondary Ink** | `#52606D` | Subtitles, supporting labels, table headers |
| **Muted Ink** | `#616E7C` | Footnotes, units, secondary metadata (never below accessible contrast on white) |
| **Data Notice (Amber)** | `#FFFBEB` bg / `#FDE68A` border / `#92400E` text | Strictly reserved for `NULL` / incomplete nutrient disclosures, migration reminders, and culinary weighing tips |

### Ambient Botanical Gradient Canvas

The global application canvas (`.bg-botanical-canvas` in `src/index.css`) pairs the warm alabaster base (`#F7F8F5`) with gentle multi-point radial washes in soft sage, mint, and eucalyptus:

- **Top-left sage wash:** `rgba(212, 232, 218, 0.55)`
- **Bottom-right eucalyptus wash:** `rgba(222, 238, 224, 0.62)`
- **Top-right cream-sage wash:** `rgba(236, 242, 232, 0.50)`

White cards (`bg-white border border-[#E3E8E2]`) remain crisp and high-contrast over the canvas. When printing from the browser (`@media print`), `.bg-botanical-canvas` resets cleanly to pure white (`#FFFFFF`).

---

## 2. Typography Floor (Non-Negotiable)

Readability in bright kitchen environments and on mobile screens is mandatory.

- **Hard Minimum Floor:** **`12px` (`text-xs`)**.
- **Forbidden Classes:** **`0` uses of `text-[10px]` or `text-[11px]` anywhere in `src/`**.
- **Font Family:** `Inter`, system sans-serif fallback (`--font-sans`).

| Element | Size Class | Weight & Tracking |
| :--- | :--- | :--- |
| **Page / Step Heading** | `text-2xl` to `text-3xl` (`24px–30px`) | `font-bold tracking-tight` |
| **Section / Card Title** | `text-base` to `text-lg` (`16px–18px`) | `font-bold text-[#1F2933]` |
| **Hero KPI Value** | `text-2xl` to `text-3xl` (`24px–30px`) | `font-bold tabular-nums tracking-tight` |
| **Body, Inputs, Table Cells** | `text-sm` to `text-base` (`14px–16px`) | `font-normal` / `font-medium` |
| **Buttons & Controls** | `text-sm` (`14px`) | `font-semibold` |
| **Micro-badges, Kickers, Footnotes** | `text-xs` (`12px`) — **minimum allowed** | `font-medium` or `font-semibold` |
| **Numeric Values** | `tabular-nums` (always) | Right-aligned in tables and gram inputs |

---

## 3. Spacing, Radii & Touch Targets

- **Card Padding:** `p-5 sm:p-6` on standard cards, `space-y-6` between major sections.
- **Card Radius:** `rounded-2xl` (`16px`) with crisp hairline borders (`border border-[#E3E8E2]`) and subtle elevation (`shadow-xs`).
- **Pill Radius:** `rounded-full` for the floating top navigation capsule, active/step pills, segmented toggles, status badges, and search inputs where appropriate.
- **Touch Target Floor:** All primary buttons, form inputs, and interactive pills must maintain at least `min-h-[44px]` (`44px`) for effortless tap accuracy on mobile and tablet devices.
- **Input Surface:** `rounded-xl border border-[#D6DFD8] bg-white px-4` with Forest/Sage focus rings (`focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/20`).

---

## 4. Navigation & Progressive Disclosure Rules

1. **Unified Forest Green Sidebar + Persistent Top Utility Navbar:**
   - **Permanent Full-Height Forest Green Sidebar (`AppLayout.tsx`, `lg:w-64` on desktop, slide-over drawer on mobile):** Anchors every screen in Chokoretto Hub's signature `#1B4332` warmth. Lists **only active modules** (`My Recipes`, `Ingredient Pantry`, `TCA Catalog`) with zero label truncation and zero disabled "Coming Soon" clutter.
   - **Contextual Sidebar Slot (`SidebarContextPortal`):** Inside multi-step or multi-view workspaces (`RecipeEditor` and `RecipeDetailView`), contextual controls (the 3-step validated stepper + Save CTA or the 3 recipe sub-views + quiet actions) render directly inside the same `#1B4332` sidebar below a hairline divider — avoiding competing double sidebars. On mobile/tablet (`< lg`), those contextual steps/tabs render as a compact 1-tap `#1B4332` horizontal pill capsule at the top of the view.
   - **Always-Visible Top Utility Navbar:** Spans the content column across all views with a clean breadcrumb (`← My Recipes › Recipe Name`) on the left and the utility cluster (`°C/°F` downward-opening popover, `ES | EN` toggle, and user account dropdown containing a discreet roadmap note) on the right. Popovers open downward and right-aligned (`top-full right-0 mt-2`) on desktop and stay cleanly bounded within mobile viewports without clipping.
2. **One-Task-Per-View Rule:**
   - Every view focuses on **one calm primary task** instead of stacking reading, scaling, editing, and nutrition summaries on top of each other.
   - **Recipe Detail View (`RecipeDetailView.tsx`):** Splits cleanly into 3 focused single-task sub-views in the left rail: **Recipe** (default calm kitchen-reading view + optional production checklist), **Scale Batch** (anchor-ingredient scaling with smart columns that hide redundant scaled/diff noise at `1×`), and **Nutrition** (full-width `NutritionPreview` with Hero KPIs and a single collapsible math/invariance panel).
   - **3-Step Guided Recipe Editor (`RecipeEditor.tsx`):** Isolates `1. Ingredients`, `2. Baking`, and `3. Nutrition` in the contextual left rail with honest validation-backed checkmarks (never fake index-based checkmarks), required-field indicators (`*`), step gating on **Continue / Save**, and an honest empty state on Step 3 when ingredients are still missing.
3. **Calm Kitchen View vs. Technical Metadata:**
   - Technical TCA codes (`TCA INN #...`) stay visible inside search dropdown results so similar foods remain unambiguously distinguishable.
   - Inside the recipe's active ingredient list, technical codes are hidden by default behind a subtle `"Show technical codes"` toggle to keep the baker's view calm.
4. **Collapsed `NULL` Disclosure Bar:**
   - Strict `NULL` handling (`N/D` / `N/A`, never coerced to `0`) is always enforced in calculations and tables.
   - To avoid visual fatigue, the incomplete optional-nutrient warning renders as a single calm, **collapsed** amber disclosure bar by default (`"4 optional nutrients without data · View detail"`), expanding on click to show the full explanation and affected ingredients.
5. **Bilingual Parity & English Codebase:**
   - All CSS classes, TypeScript types, code comments, and developer docs are written in **English**.
   - All user-facing UI strings remain bilingual (**ES** default, **EN** supported) via `src/i18n/translations.ts`.
