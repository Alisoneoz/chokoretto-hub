import { useMemo, useState } from 'react';
import { BookOpen, Lock, Search } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { normalizeSearchText } from '../lib/ingredients';
import { formatNutrientDisplay, getIngredientDisplayName } from '../lib/nutrition';
import type { UnifiedIngredient } from '../types/database';

interface TcaCatalogProps {
  tcaIngredients: UnifiedIngredient[];
  loading: boolean;
}

/**
 * Read-only searchable catalog of Venezuela's INN Food Composition Table (`tca_venezuela`).
 * Displays `nombre_es` in Spanish and `nombre_en` (falling back to `nombre_es`) in English.
 */
export function TcaCatalog({ tcaIngredients, loading }: TcaCatalogProps) {
  const { language, t } = useLanguage();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return tcaIngredients;

    return tcaIngredients.filter((item) => {
      const es = normalizeSearchText(item.nombre_es);
      const en = item.nombre_en ? normalizeSearchText(item.nombre_en) : '';
      const code = item.codigo_inn !== null ? String(item.codigo_inn) : '';
      return es.includes(q) || en.includes(q) || code.includes(q);
    });
  }, [tcaIngredients, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
            {t.catalog.title}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#52606D]">
            {t.catalog.subtitle}
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#E7F0EA] px-3.5 py-1.5 text-xs font-semibold text-[#1B4332]">
          <Lock className="h-3.5 w-3.5 text-[#2D6A4F]" />
          {t.catalog.readOnlyBadge}
        </span>
      </div>

      {/* Pill search & count */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.catalog.searchPlaceholder}
            className="min-h-[44px] w-full rounded-full border border-[#D6DFD8] bg-white py-2.5 pl-11 pr-4 text-sm text-[#1F2933] shadow-2xs placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
          />
        </div>
        <span className="inline-flex w-fit items-center rounded-full border border-[#E3E8E2] bg-white/80 px-3.5 py-1.5 text-xs font-semibold tabular-nums text-[#52606D]">
          {filtered.length} {t.catalog.totalCount}
        </span>
      </div>

      {/* Table or empty state */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-2xl border border-[#E3E8E2] bg-white"
            />
          ))}
        </div>
      ) : tcaIngredients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD7D0] bg-white px-6 py-16 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
            <BookOpen className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#1F2933]">
            {t.catalog.emptyTableTitle}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52606D]">
            {t.catalog.emptyTableSubtitle}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E3E8E2] bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-base font-semibold text-[#1F2933]">
            {t.catalog.emptySearchTitle}
          </p>
          <p className="mt-1 text-sm text-[#616E7C]">
            {t.catalog.emptySearchSubtitle}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E3E8E2] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E3E8E2] bg-[#F7F8F5] text-xs font-bold uppercase tracking-wider text-[#52606D]">
                  <th className="px-5 py-3.5">{t.catalog.innCodeColumn}</th>
                  <th className="px-4 py-3.5">{t.catalog.nameColumn}</th>
                  <th className="px-3 py-3.5 text-right">
                    {t.nutrientsShort.calorias_kcal} (kcal)
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {t.nutrientsShort.proteinas_g} (g)
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {t.nutrientsShort.grasas_totales_g} (g)
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {t.nutrientsShort.carbohidratos_totales_g} (g)
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {t.nutrientsShort.carbohidratos_disponibles_g} (g)
                  </th>
                  <th className="px-3 py-3.5 text-right">
                    {t.nutrientsShort.fibra_dietetica_g} (g)
                  </th>
                  <th className="px-5 py-3.5 text-right">
                    {t.nutrientsShort.sodio_mg} (mg)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EC] text-sm">
                {filtered.map((item) => {
                  const primaryName = getIngredientDisplayName(item, language);
                  const secondaryName =
                    language === 'en' && item.nombre_en && item.nombre_en !== item.nombre_es
                      ? item.nombre_es
                      : null;

                  return (
                    <tr key={item.id} className="hover:bg-[#F7F8F5]/80">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold tabular-nums text-[#2D6A4F]">
                        {item.codigo_inn ?? '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#1F2933]">{primaryName}</p>
                        {secondaryName && (
                          <p className="mt-0.5 text-xs text-[#616E7C]">{secondaryName}</p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                        {formatNutrientDisplay(
                          item.calorias_kcal,
                          'calorias_kcal',
                          language
                        ) ?? t.common.noData}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#1F2933]">
                        {formatNutrientDisplay(
                          item.proteinas_g,
                          'proteinas_g',
                          language
                        ) ?? t.common.noData}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#1F2933]">
                        {formatNutrientDisplay(
                          item.grasas_totales_g,
                          'grasas_totales_g',
                          language
                        ) ?? t.common.noData}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#1F2933]">
                        {formatNutrientDisplay(
                          item.carbohidratos_totales_g,
                          'carbohidratos_totales_g',
                          language
                        ) ?? t.common.noData}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#1F2933]">
                        {formatNutrientDisplay(
                          item.carbohidratos_disponibles_g,
                          'carbohidratos_disponibles_g',
                          language
                        ) ?? t.common.noData}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#1F2933]">
                        {formatNutrientDisplay(
                          item.fibra_dietetica_g,
                          'fibra_dietetica_g',
                          language
                        ) ?? t.common.noData}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#1F2933]">
                        {formatNutrientDisplay(item.sodio_mg, 'sodio_mg', language) ??
                          t.common.noData}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
