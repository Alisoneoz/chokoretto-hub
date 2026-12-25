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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2933]">
            {t.recipes.title}
          </h1>
          <p className="mt-1 text-sm text-[#52606D]">{t.recipes.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.recipes.newRecipe}</span>
        </button>
      </div>

      {/* Live search & count bar */}
      {recipes.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.recipes.searchPlaceholder}
              className="w-full rounded-xl border border-[#D4DFD8] bg-white py-2.5 pl-10 pr-4 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
            />
          </div>
          <span className="text-xs font-semibold text-[#52606D]">
            {filtered.length} {t.recipes.countLabel}
          </span>
        </div>
      )}

      {/* Recipe grid, empty search state, or zero-recipes state */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-52 animate-pulse rounded-2xl border border-[#E4ECE7] bg-white p-5"
            />
          ))}
        </div>
      ) : recipes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD7D0] bg-white px-6 py-14 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9F2ED] text-[#1B4332]">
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
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{t.recipes.emptyAction}</span>
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE5DF] bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-sm font-semibold text-[#1F2933]">
            {t.recipes.emptySearchTitle}
          </p>
          <p className="mt-1 text-xs text-[#616E7C]">
            {t.recipes.emptySearchSubtitle}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
                className="group flex flex-col justify-between rounded-2xl border border-[#DCE5DF] bg-white p-5 shadow-xs transition-all hover:border-[#2D6A4F]/50 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenRecipeDetail(recipe)}
                      className="text-left text-base font-bold text-[#1F2933] group-hover:text-[#1B4332] cursor-pointer"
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
                        className="rounded-lg p-1.5 text-[#7B8794] transition-colors hover:bg-[#E9F2ED] hover:text-[#1B4332] disabled:opacity-50 cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === recipe.id}
                        onClick={() => void handleDelete(recipe)}
                        title={t.common.delete}
                        aria-label={t.common.delete}
                        className="rounded-lg p-1.5 text-[#9AA5B1] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {recipe.descripcion && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#616E7C]">
                      {recipe.descripcion}
                    </p>
                  )}

                  {/* Metadata chips */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#E4ECE7] bg-[#F7F9F7] px-2.5 py-1 text-xs font-medium text-[#1F2933]">
                      <Layers className="h-3 w-3 text-[#2D6A4F]" />
                      <strong className="font-mono">{ingCount}</strong>{' '}
                      {ingCount === 1
                        ? t.recipes.ingredientSingular
                        : t.recipes.ingredientPlural}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#E4ECE7] bg-[#F7F9F7] px-2.5 py-1 text-xs font-medium text-[#1F2933]">
                      <Scale className="h-3 w-3 text-[#2D6A4F]" />
                      {t.recipes.rawWeight}:{' '}
                      <strong className="font-mono">
                        {formatGrams(rawWeightG, language)}
                      </strong>
                    </span>

                    {hasBaked && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#E9F2ED] px-2.5 py-1 text-xs font-medium text-[#1B4332]">
                        {t.recipes.bakedWeight}:{' '}
                        <strong className="font-mono">
                          {formatGrams(bakedWeightG, language)}
                        </strong>
                      </span>
                    )}

                    <span className="inline-flex items-center rounded-lg border border-[#E4ECE7] bg-white px-2.5 py-1 text-xs font-medium text-[#52606D]">
                      {t.recipes.servingInfo}: {recipe.nombre_porcion} (
                      {formatNumberDisplay(Number(recipe.peso_porcion_g), 0, language)} g)
                    </span>

                    {tempDisplay && (
                      <button
                        type="button"
                        onClick={toggleTempUnit}
                        title={`${tempDisplay.tooltip} — ${t.temperature.cardBadgeTooltip}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1 text-xs font-medium text-[#1B4332] transition-colors hover:border-[#2D6A4F] hover:bg-[#E9F2ED] cursor-pointer"
                      >
                        <Thermometer className="h-3 w-3 shrink-0 text-[#2D6A4F]" />
                        <span className="font-mono font-semibold">{tempDisplay.primary}</span>
                        <span className="text-[#616E7C]">·</span>
                        <span className="font-mono text-[#52606D]">{tempDisplay.secondary}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Card footer with date + quick actions */}
                <div className="mt-5 space-y-3 border-t border-[#EDF2EE] pt-3.5">
                  <div className="flex items-center justify-between text-[11px] text-[#7B8794]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {t.recipes.updatedAt}: {formatDate(recipe.updated_at)}
                    </span>
                    {isDuplicating && (
                      <span className="font-semibold text-[#2D6A4F]">
                        {t.recipes.duplicating}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenRecipeDetail(recipe)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1B4332] px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#B7E4C7]" />
                      <span>{t.recipes.openAndScale}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditRecipe(recipe)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-xs font-semibold text-[#1F2933] transition-colors hover:border-[#2D6A4F] hover:bg-[#F7F9F7] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#2D6A4F]" />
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
