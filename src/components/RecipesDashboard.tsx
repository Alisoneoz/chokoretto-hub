import { useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  Edit3,
  Layers,
  Plus,
  Scale,
  Search,
  SlidersHorizontal,
  Thermometer,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { normalizeSearchText } from '../lib/ingredients';
import { formatNumberDisplay, parseNullableNumber } from '../lib/nutrition';
import { formatGrams } from '../lib/scaling';
import { formatCanonicalTemperaturePair } from '../lib/temperature';
import type { Recipe } from '../types/database';

interface RecipesDashboardProps {
  recipes: Recipe[];
  ingredientCounts: Record<string, number>;
  loading: boolean;
  onCreateNew: () => void;
  onOpenRecipeDetail: (recipe: Recipe) => void;
  onEditRecipe: (recipe: Recipe) => void;
  onDuplicateRecipe: (recipe: Recipe) => Promise<void>;
  onDeleteRecipe: (recipe: Recipe) => Promise<void>;
}

/**
 * Saved Recipes Vault ("Mis Recetas") listing user pastry formulations with
 * instant search, ingredient count, raw/baked weights, oven temperature toggle,
 * and quick actions (Open & Scale, Edit, Duplicate, Delete).
 */
export function RecipesDashboard({
  recipes,
  ingredientCounts,
  loading,
  onCreateNew,
  onOpenRecipeDetail,
  onEditRecipe,
  onDuplicateRecipe,
  onDeleteRecipe,
}: RecipesDashboardProps) {
  const { language, t } = useLanguage();
  const { unit: preferredTempUnit, toggleUnit: toggleTempUnit } = useTemperatureUnit();
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        normalizeSearchText(r.nombre).includes(q) ||
        (r.descripcion && normalizeSearchText(r.descripcion).includes(q))
    );
  }, [recipes, search]);

  async function handleDelete(recipe: Recipe) {
    if (!window.confirm(t.recipes.deleteConfirm)) return;
    setDeletingId(recipe.id);
    try {
      await onDeleteRecipe(recipe);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDuplicate(recipe: Recipe) {
    setDuplicatingId(recipe.id);
    try {
      await onDuplicateRecipe(recipe);
    } finally {
      setDuplicatingId(null);
    }
  }

  function formatDate(iso: string) {
    try {
      return new Intl.DateTimeFormat(language === 'es' ? 'es-VE' : 'en-US', {
        dateStyle: 'medium',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
            {t.recipes.title}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#52606D]">
            {t.recipes.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.recipes.newRecipe}</span>
        </button>
      </div>

      {/* Live pill search & count bar */}
      {recipes.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.recipes.searchPlaceholder}
              className="min-h-[44px] w-full rounded-full border border-[#D6DFD8] bg-white py-2.5 pl-11 pr-4 text-sm text-[#1F2933] shadow-2xs placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
            />
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-[#E3E8E2] bg-white/80 px-3.5 py-1.5 text-xs font-semibold tabular-nums text-[#52606D]">
            {filtered.length} {t.recipes.countLabel}
          </span>
        </div>
      )}

      {/* Recipe grid, empty search state, or zero-recipes state */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-2xl border border-[#E3E8E2] bg-white p-6"
            />
          ))}
        </div>
      ) : recipes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD7D0] bg-white px-6 py-16 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
            <UtensilsCrossed className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#1F2933]">
            {t.recipes.emptyTitle}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52606D]">
            {t.recipes.emptySubtitle}
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{t.recipes.emptyAction}</span>
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E3E8E2] bg-white px-6 py-14 text-center shadow-xs">
          <p className="text-base font-semibold text-[#1F2933]">
            {t.recipes.emptySearchTitle}
          </p>
          <p className="mt-1 text-sm text-[#616E7C]">
            {t.recipes.emptySearchSubtitle}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((recipe) => {
            const rawWeightG = Number(recipe.peso_crudo_total_g) || 0;
            const bakedWeightG = parseNullableNumber(recipe.peso_horneado_final_g);
            const hasBaked = bakedWeightG !== null && bakedWeightG > 0;
            const parsedTempC = parseNullableNumber(recipe.temp_horno_c);
            const tempDisplay =
              parsedTempC !== null
                ? formatCanonicalTemperaturePair(parsedTempC, preferredTempUnit, language)
                : null;
            const ingCount = ingredientCounts[recipe.id] ?? 0;
            const isDuplicating = duplicatingId === recipe.id;

            return (
              <article
                key={recipe.id}
                className="group flex flex-col justify-between rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs transition-all hover:border-[#2D6A4F]/40 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenRecipeDetail(recipe)}
                      className="text-left text-lg font-bold tracking-tight text-[#1F2933] group-hover:text-[#1B4332] cursor-pointer"
                    >
                      {recipe.nombre}
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={isDuplicating}
                        onClick={() => void handleDuplicate(recipe)}
                        title={t.recipes.duplicate}
                        aria-label={t.recipes.duplicate}
                        className="rounded-full p-2 text-[#616E7C] transition-colors hover:bg-[#E7F0EA] hover:text-[#1B4332] disabled:opacity-50 cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === recipe.id}
                        onClick={() => void handleDelete(recipe)}
                        title={t.common.delete}
                        aria-label={t.common.delete}
                        className="rounded-full p-2 text-[#7B8794] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {recipe.descripcion && (
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#616E7C]">
                      {recipe.descripcion}
                    </p>
                  )}

                  {/* Metadata pill chips */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E3E8E2] bg-[#F7F8F5] px-3 py-1 text-xs font-medium text-[#1F2933]">
                      <Layers className="h-3.5 w-3.5 text-[#2D6A4F]" />
                      <strong className="font-mono tabular-nums">{ingCount}</strong>{' '}
                      {ingCount === 1
                        ? t.recipes.ingredientSingular
                        : t.recipes.ingredientPlural}
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E3E8E2] bg-[#F7F8F5] px-3 py-1 text-xs font-medium text-[#1F2933]">
                      <Scale className="h-3.5 w-3.5 text-[#2D6A4F]" />
                      {t.recipes.rawWeight}:{' '}
                      <strong className="font-mono tabular-nums">
                        {formatGrams(rawWeightG, language)}
                      </strong>
                    </span>

                    {hasBaked && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F0EA] px-3 py-1 text-xs font-semibold text-[#1B4332]">
                        {t.recipes.bakedWeight}:{' '}
                        <strong className="font-mono tabular-nums">
                          {formatGrams(bakedWeightG, language)}
                        </strong>
                      </span>
                    )}

                    <span className="inline-flex items-center rounded-full border border-[#E3E8E2] bg-white px-3 py-1 text-xs font-medium text-[#52606D]">
                      {t.recipes.servingInfo}: {recipe.nombre_porcion} (
                      {formatNumberDisplay(Number(recipe.peso_porcion_g), 0, language)} g)
                    </span>

                    {tempDisplay && (
                      <button
                        type="button"
                        onClick={toggleTempUnit}
                        title={`${tempDisplay.tooltip} — ${t.temperature.cardBadgeTooltip}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-[#F7F8F5] px-3 py-1 text-xs font-medium text-[#1B4332] transition-colors hover:border-[#2D6A4F] hover:bg-[#E7F0EA] cursor-pointer"
                      >
                        <Thermometer className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                        <span className="font-mono font-semibold tabular-nums">
                          {tempDisplay.primary}
                        </span>
                        <span className="text-[#616E7C]">·</span>
                        <span className="font-mono tabular-nums text-[#52606D]">
                          {tempDisplay.secondary}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Card footer with date + quick actions */}
                <div className="mt-5 space-y-3.5 border-t border-[#EDF1EC] pt-4">
                  <div className="flex items-center justify-between text-xs text-[#616E7C]">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {t.recipes.updatedAt}: {formatDate(recipe.updated_at)}
                    </span>
                    {isDuplicating && (
                      <span className="font-semibold text-[#2D6A4F]">
                        {t.recipes.duplicating}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenRecipeDetail(recipe)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
                    >
                      <SlidersHorizontal className="h-4 w-4 text-[#B7E4C7]" />
                      <span>{t.recipes.openAndScale}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditRecipe(recipe)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#D6DFD8] bg-white px-4 py-2 text-sm font-semibold text-[#1F2933] transition-colors hover:border-[#2D6A4F] hover:bg-[#F7F8F5] cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4 text-[#2D6A4F]" />
                      <span>{t.recipes.openEditor}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
