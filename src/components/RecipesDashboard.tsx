import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  FileUp,
  FlaskConical,
  GitBranch,
  Layers,
  Plus,
  Scale,
  Search,
  SlidersHorizontal,
  Tag,
  Thermometer,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { normalizeSearchText } from '../lib/ingredients';
import { formatNumberDisplay, parseNullableNumber } from '../lib/nutrition';
import {
  RECIPE_CATEGORIES,
  computeFamilyCounts,
  isLabRecipe,
} from '../lib/recipeOrganization';
import { formatGrams } from '../lib/scaling';
import { formatCanonicalTemperaturePair } from '../lib/temperature';
import type { Recipe, RecipeCategory } from '../types/database';

type AllStatusFilter = 'all' | 'approved' | 'lab';
type LabStatusFilter = 'all_lab' | 'to_try' | 'testing';

interface RecipesDashboardProps {
  recipes: Recipe[];
  ingredientCounts: Record<string, number>;
  loading: boolean;
  /** 'all' for Saved Recipes Vault ("Mis Recetas"); 'lab' for Kitchen Lab ("Laboratorio") */
  viewMode?: 'all' | 'lab';
  onCreateNew: () => void;
  onOpenPdfImport?: () => void;
  onOpenRecipeDetail: (recipe: Recipe) => void;
  onEditRecipe: (recipe: Recipe) => void;
  onDuplicateRecipe: (recipe: Recipe) => Promise<void>;
  onDeleteRecipe: (recipe: Recipe) => Promise<void>;
  onPromoteRecipe?: (recipe: Recipe) => Promise<void>;
}

/**
 * Saved Recipes Vault ("Mis Recetas") & Kitchen Lab ("Laboratorio") view listing
 * user pastry formulations with instant search, status & category filtering,
 * variation family indicators, raw/baked weights, oven temperature toggle,
 * and quick actions (Open & Scale, Edit, Promote, Duplicate, Delete).
 */
export function RecipesDashboard({
  recipes,
  ingredientCounts,
  loading,
  viewMode = 'all',
  onCreateNew,
  onOpenPdfImport,
  onOpenRecipeDetail,
  onEditRecipe,
  onDuplicateRecipe,
  onDeleteRecipe,
  onPromoteRecipe,
}: RecipesDashboardProps) {
  const { language, t } = useLanguage();
  const { unit: preferredTempUnit, toggleUnit: toggleTempUnit } = useTemperatureUnit();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AllStatusFilter>('all');
  const [labFilter, setLabFilter] = useState<LabStatusFilter>('all_lab');
  const [categoryFilter, setCategoryFilter] = useState<RecipeCategory | 'all'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  const isLabView = viewMode === 'lab';

  const familyCounts = useMemo(() => computeFamilyCounts(recipes), [recipes]);

  // Base list scoped by viewMode (all recipes vs Kitchen Lab)
  const modeScopedRecipes = useMemo(() => {
    if (!isLabView) return recipes;
    return recipes.filter(isLabRecipe);
  }, [recipes, isLabView]);

  const labCount = useMemo(
    () => recipes.filter(isLabRecipe).length,
    [recipes]
  );

  // Only show categories that are currently assigned to at least 1 recipe in this view
  const usedCategories = useMemo(() => {
    const present = new Set<RecipeCategory>();
    for (const r of modeScopedRecipes) {
      if (r.categoria) present.add(r.categoria);
    }
    return RECIPE_CATEGORIES.filter((cat) => present.has(cat));
  }, [modeScopedRecipes]);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return modeScopedRecipes.filter((r) => {
      if (isLabView) {
        if (labFilter === 'to_try' && r.estado !== 'to_try') return false;
        if (labFilter === 'testing' && r.estado !== 'testing') return false;
      } else {
        if (statusFilter === 'approved' && r.estado !== 'approved') return false;
        if (statusFilter === 'lab' && !isLabRecipe(r)) return false;
      }

      if (categoryFilter !== 'all' && r.categoria !== categoryFilter) {
        return false;
      }

      if (!q) return true;
      const matchName = normalizeSearchText(r.nombre).includes(q);
      const matchDesc = r.descripcion
        ? normalizeSearchText(r.descripcion).includes(q)
        : false;
      const matchVersion = r.etiqueta_version
        ? normalizeSearchText(r.etiqueta_version).includes(q)
        : false;
      const matchCat = r.categoria
        ? normalizeSearchText(t.organization.categories[r.categoria]).includes(q)
        : false;
      return matchName || matchDesc || matchVersion || matchCat;
    });
  }, [
    modeScopedRecipes,
    isLabView,
    labFilter,
    statusFilter,
    categoryFilter,
    search,
    t.organization.categories,
  ]);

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

  async function handlePromote(recipe: Recipe) {
    if (!onPromoteRecipe) return;
    setPromotingId(recipe.id);
    try {
      await onPromoteRecipe(recipe);
    } finally {
      setPromotingId(null);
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
            {isLabView ? t.organization.labTitle : t.recipes.title}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#52606D]">
            {isLabView ? t.organization.labSubtitle : t.recipes.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenPdfImport && (
            <button
              type="button"
              onClick={onOpenPdfImport}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#D6DFD8] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F2933] shadow-2xs transition-colors hover:border-[#2D6A4F] hover:bg-[#E7F0EA]/60 hover:text-[#1B4332] cursor-pointer"
            >
              <FileUp className="h-4 w-4 text-[#2D6A4F]" />
              <span>{t.pdfImport.triggerButton}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{isLabView ? t.organization.newLabRecipe : t.recipes.newRecipe}</span>
          </button>
        </div>
      </div>

      {/* Search + Status Pills + Category Filter */}
      {modeScopedRecipes.length > 0 && (
        <div className="space-y-3">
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

            <div className="flex flex-wrap items-center gap-2">
              {/* Status segmented pill filter */}
              <div
                role="group"
                aria-label={t.organization.statusLabel}
                className="inline-flex items-center rounded-full border border-[#DCE5DF] bg-white p-1 shadow-2xs"
              >
                {isLabView ? (
                  <>
                    {(
                      [
                        { id: 'all_lab', label: t.organization.filterAllLab },
                        { id: 'to_try', label: t.organization.statuses.to_try },
                        { id: 'testing', label: t.organization.statuses.testing },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLabFilter(opt.id)}
                        aria-pressed={labFilter === opt.id}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                          labFilter === opt.id
                            ? 'bg-[#1B4332] text-white shadow-xs'
                            : 'text-[#52606D] hover:text-[#1B4332]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    {(
                      [
                        { id: 'all', label: t.organization.filterAll },
                        { id: 'approved', label: t.organization.filterApproved },
                        {
                          id: 'lab',
                          label:
                            labCount > 0
                              ? `${t.organization.filterLab} (${labCount})`
                              : t.organization.filterLab,
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id)}
                        aria-pressed={statusFilter === opt.id}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                          statusFilter === opt.id
                            ? 'bg-[#1B4332] text-white shadow-xs'
                            : 'text-[#52606D] hover:text-[#1B4332]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </>
                )}
              </div>

              <span className="inline-flex w-fit items-center rounded-full border border-[#E3E8E2] bg-white/80 px-3.5 py-1.5 text-xs font-semibold tabular-nums text-[#52606D]">
                {filtered.length} {t.recipes.countLabel}
              </span>
            </div>
          </div>

          {/* Category filter pills (only shown when at least 1 recipe is categorized) */}
          {usedCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'border-[#1B4332] bg-[#1B4332] text-white'
                    : 'border-[#DCE5DF] bg-white text-[#52606D] hover:border-[#2D6A4F] hover:text-[#1B4332]'
                }`}
              >
                {t.organization.allCategories}
              </button>
              {usedCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? 'border-[#1B4332] bg-[#1B4332] text-white'
                      : 'border-[#DCE5DF] bg-white text-[#52606D] hover:border-[#2D6A4F] hover:text-[#1B4332]'
                  }`}
                >
                  {t.organization.categories[cat]}
                </button>
              ))}
            </div>
          )}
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
      ) : modeScopedRecipes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD7D0] bg-white px-6 py-16 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
            {isLabView ? (
              <FlaskConical className="h-7 w-7" />
            ) : (
              <UtensilsCrossed className="h-7 w-7" />
            )}
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#1F2933]">
            {isLabView ? t.organization.labEmptyTitle : t.recipes.emptyTitle}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52606D]">
            {isLabView ? t.organization.labEmptySubtitle : t.recipes.emptySubtitle}
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {isLabView ? t.organization.labEmptyAction : t.recipes.emptyAction}
            </span>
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
            const relatedCount = familyCounts[recipe.id] ?? 0;
            const isDuplicating = duplicatingId === recipe.id;
            const isPromoting = promotingId === recipe.id;
            const recipeInLab = isLabRecipe(recipe);

            return (
              <article
                key={recipe.id}
                className="group flex flex-col justify-between rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs transition-all hover:border-[#2D6A4F]/40 hover:shadow-md"
              >
                <div>
                  {/* Optional top classification row (Lab status + Category) */}
                  {(recipeInLab || recipe.categoria) && (
                    <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                      {recipeInLab && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            recipe.estado === 'testing'
                              ? 'border border-amber-200/80 bg-amber-50 text-amber-900'
                              : 'border border-sky-200/80 bg-sky-50 text-sky-900'
                          }`}
                        >
                          <FlaskConical className="h-3 w-3" />
                          <span>{t.organization.statuses[recipe.estado]}</span>
                        </span>
                      )}

                      {recipe.categoria && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F5F1] px-2.5 py-0.5 text-xs font-medium text-[#52606D]">
                          <Tag className="h-3 w-3 text-[#2D6A4F]" />
                          <span>{t.organization.categories[recipe.categoria]}</span>
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenRecipeDetail(recipe)}
                        className="text-left text-lg font-bold tracking-tight text-[#1F2933] group-hover:text-[#1B4332] cursor-pointer"
                      >
                        {recipe.nombre}
                      </button>

                      {recipe.etiqueta_version && (
                        <p className="mt-0.5 text-xs font-semibold text-[#2D6A4F]">
                          {recipe.etiqueta_version}
                        </p>
                      )}
                    </div>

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

                    {relatedCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F0EA] px-3 py-1 text-xs font-semibold text-[#1B4332]">
                        <GitBranch className="h-3 w-3 text-[#2D6A4F]" />
                        <span>
                          {relatedCount}{' '}
                          {relatedCount === 1
                            ? t.organization.variationSingular
                            : t.organization.variationPlural}
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Card footer with date + quick actions */}
                <div className="mt-5 space-y-3 border-t border-[#EDF1EC] pt-4">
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

                  {recipeInLab && onPromoteRecipe && (
                    <button
                      type="button"
                      disabled={isPromoting}
                      onClick={() => void handlePromote(recipe)}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full border border-[#2D6A4F]/40 bg-[#E7F0EA] px-4 py-1.5 text-xs font-semibold text-[#1B4332] transition-colors hover:bg-[#D7E8DD] disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2D6A4F]" />
                      <span>{t.organization.promoteToApproved}</span>
                    </button>
                  )}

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
