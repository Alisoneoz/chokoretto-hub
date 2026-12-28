import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Package, Plus, Search, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { normalizeSearchText } from '../lib/ingredients';
import { formatNutrientDisplay, getIngredientDisplayName } from '../lib/nutrition';
import type { UnifiedIngredient } from '../types/database';

interface UnifiedIngredientSearchProps {
  ingredients: UnifiedIngredient[];
  onSelect: (ingredient: UnifiedIngredient) => void;
  onRequestQuickAdd: (searchSeed: string) => void;
}

/**
 * Unified instant search bar querying both `tca_venezuela` and `custom_ingredients`.
 * Keeps TCA INN codes visible inside dropdown results so similar foods remain
 * unambiguously distinguishable while keeping the active recipe list calm.
 */
export function UnifiedIngredientSearch({
  ingredients,
  onSelect,
  onRequestQuickAdd,
}: UnifiedIngredientSearchProps) {
  const { language, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) {
      return ingredients.slice(0, 12);
    }

    return ingredients
      .filter((item) => {
        const es = normalizeSearchText(item.nombre_es);
        const en = item.nombre_en ? normalizeSearchText(item.nombre_en) : '';
        const brand = item.marca_proveedor ? normalizeSearchText(item.marca_proveedor) : '';
        const code = item.codigo_inn !== null ? String(item.codigo_inn) : '';
        return es.includes(q) || en.includes(q) || brand.includes(q) || code.includes(q);
      })
      .slice(0, 20);
  }, [ingredients, query]);

  function handleSelectItem(item: UnifiedIngredient) {
    onSelect(item);
    setQuery('');
    setIsOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
          <input
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            placeholder={t.editor.searchIngredientsPlaceholder}
            className="min-h-[46px] w-full rounded-xl border border-[#D6DFD8] bg-white py-2.5 pl-11 pr-10 text-sm sm:text-base text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t.common.close}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#7B8794] hover:bg-[#F3F5F1] hover:text-[#1F2933] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            onRequestQuickAdd(query.trim());
          }}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#2D6A4F]/40 bg-[#E7F0EA] px-4 py-2.5 text-sm font-semibold text-[#1B4332] transition-colors hover:bg-[#D7E8DD] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.editor.quickAddCustomButton.replace(/^\+\s*/, '')}</span>
        </button>
      </div>

      {/* Instant dropdown results */}
      {isOpen && (
        <div className="absolute left-0 right-0 z-30 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-[#D6DFD8] bg-white shadow-xl">
          {filtered.length === 0 ? (
            <div className="p-5 text-center">
              <p className="text-sm text-[#52606D]">{t.editor.searchNoResults}</p>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onRequestQuickAdd(query.trim());
                }}
                className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.editor.quickAddCustomButton}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#EDF1EC]">
              {filtered.map((item) => {
                const displayName = getIngredientDisplayName(item, language);
                const kcal = formatNutrientDisplay(
                  item.calorias_kcal,
                  'calorias_kcal',
                  language
                );
                const isTca = item.source_type === 'tca';

                return (
                  <li key={`${item.source_type}-${item.id}`}>
                    <button
                      type="button"
                      onClick={() => handleSelectItem(item)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F7F8F5] cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#1F2933]">
                            {displayName}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#616E7C]">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isTca
                                ? 'bg-[#E7F0EA] text-[#2D6A4F]'
                                : 'border border-amber-200/80 bg-amber-50 text-amber-900'
                            }`}
                          >
                            {isTca ? (
                              <BookOpen className="h-3 w-3" />
                            ) : (
                              <Package className="h-3 w-3" />
                            )}
                            {isTca
                              ? `${t.common.tcaSource}${
                                  item.codigo_inn ? ` #${item.codigo_inn}` : ''
                                }`
                              : t.common.customSource}
                          </span>
                          {item.marca_proveedor && (
                            <span className="truncate text-xs text-[#616E7C]">
                              {item.marca_proveedor}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="block font-mono text-xs font-semibold tabular-nums text-[#1B4332]">
                          {kcal !== null ? `${kcal} kcal` : t.common.noData}
                        </span>
                        <span className="block text-xs text-[#616E7C]">
                          {t.common.per100g}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
