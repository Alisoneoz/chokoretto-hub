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
 * Includes a direct trigger to quick-add a commercial supplier ingredient.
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
      // Show custom ingredients first then starter TCA rows when focused with empty query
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
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
          <input
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            placeholder={t.editor.searchIngredientsPlaceholder}
            className="w-full rounded-xl border border-[#D4DFD8] bg-white py-2.5 pl-10 pr-9 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t.common.close}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#7B8794] hover:bg-[#F7F9F7] hover:text-[#1F2933] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            onRequestQuickAdd(query.trim());
          }}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#2D6A4F] bg-[#E9F2ED] px-3.5 py-2.5 text-xs font-semibold text-[#1B4332] transition-colors hover:bg-[#D8EAE0] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.editor.quickAddCustomButton.replace(/^\+\s*/, '')}</span>
        </button>
      </div>

      {/* Instant dropdown results */}
      {isOpen && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[#D4DFD8] bg-white shadow-lg">
          {filtered.length === 0 ? (
            <div className="p-4 text-center">
              <p className="text-sm text-[#616E7C]">{t.editor.searchNoResults}</p>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onRequestQuickAdd(query.trim());
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.editor.quickAddCustomButton}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#EDF2EE]">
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
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F7F9F7] cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-[#1F2933]">
                            {displayName}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#616E7C]">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isTca
                                ? 'bg-[#E9F2ED] text-[#2D6A4F]'
                                : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                            }`}
                          >
                            {isTca ? (
                              <BookOpen className="h-2.5 w-2.5" />
                            ) : (
                              <Package className="h-2.5 w-2.5" />
                            )}
                            {isTca
                              ? `${t.common.tcaSource}${item.codigo_inn ? ` #${item.codigo_inn}` : ''}`
                              : t.common.customSource}
                          </span>
                          {item.marca_proveedor && (
                            <span className="truncate text-[11px] text-[#616E7C]">
                              {item.marca_proveedor}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="block font-mono text-xs font-semibold text-[#1B4332]">
                          {kcal !== null ? `${kcal} kcal` : t.common.noData}
                        </span>
                        <span className="block text-[10px] text-[#7B8794]">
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
