import { useMemo, useState } from 'react';
import { Edit3, Package, Plus, Search, Trash2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { normalizeSearchText } from '../lib/ingredients';
import { formatNutrientDisplay } from '../lib/nutrition';
import type { CustomIngredient, UnifiedIngredient } from '../types/database';
import { CustomIngredientModal } from './CustomIngredientModal';

interface IngredientPantryProps {
  userId: string;
  customIngredients: CustomIngredient[];
  loading: boolean;
  onSaved: (saved: CustomIngredient, unified: UnifiedIngredient) => void;
  onDelete: (ingredient: CustomIngredient) => Promise<void>;
}

/**
 * "Ingredient Pantry" ("Despensa de Insumos") view for managing private
 * commercial supplier ingredients alongside Venezuela's TCA catalog.
 */
export function IngredientPantry({
  userId,
  customIngredients,
  loading,
  onSaved,
  onDelete,
}: IngredientPantryProps) {
  const { language, t } = useLanguage();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomIngredient | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return customIngredients;
    return customIngredients.filter(
      (item) =>
        normalizeSearchText(item.nombre).includes(q) ||
        (item.marca_proveedor && normalizeSearchText(item.marca_proveedor).includes(q))
    );
  }, [customIngredients, search]);

  async function handleDelete(item: CustomIngredient) {
    if (!window.confirm(t.pantry.deleteConfirm)) return;
    setDeletingId(item.id);
    try {
      await onDelete(item);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933]">
            {t.pantry.title}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#52606D]">
            {t.pantry.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.pantry.addIngredient}</span>
        </button>
      </div>

      {/* Pill search */}
      {customIngredients.length > 0 && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.pantry.searchPlaceholder}
            className="min-h-[44px] w-full rounded-full border border-[#D6DFD8] bg-white py-2.5 pl-11 pr-4 text-sm text-[#1F2933] shadow-2xs placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
          />
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl border border-[#E3E8E2] bg-white"
            />
          ))}
        </div>
      ) : customIngredients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD7D0] bg-white px-6 py-16 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#1B4332]">
            <Package className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#1F2933]">
            {t.pantry.emptyTitle}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52606D]">
            {t.pantry.emptySubtitle}
          </p>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{t.pantry.emptyAction}</span>
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E3E8E2] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E3E8E2] bg-[#F7F8F5] text-xs font-bold uppercase tracking-wider text-[#52606D]">
                  <th className="px-5 py-3.5">{t.pantry.nameLabel}</th>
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
                    {t.nutrientsShort.sodio_mg} (mg)
                  </th>
                  <th className="px-5 py-3.5 text-right">{t.common.per100g}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EC] text-sm">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F8F5]/80">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#1F2933]">{item.nombre}</p>
                      {item.marca_proveedor && (
                        <p className="mt-0.5 text-xs text-[#616E7C]">
                          {item.marca_proveedor}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-4 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                      {formatNutrientDisplay(
                        item.calorias_kcal,
                        'calorias_kcal',
                        language
                      ) ?? t.common.noData}
                    </td>
                    <td className="px-3 py-4 text-right font-mono tabular-nums text-[#1F2933]">
                      {formatNutrientDisplay(
                        item.proteinas_g,
                        'proteinas_g',
                        language
                      ) ?? t.common.noData}
                    </td>
                    <td className="px-3 py-4 text-right font-mono tabular-nums text-[#1F2933]">
                      {formatNutrientDisplay(
                        item.grasas_totales_g,
                        'grasas_totales_g',
                        language
                      ) ?? t.common.noData}
                    </td>
                    <td className="px-3 py-4 text-right font-mono tabular-nums text-[#1F2933]">
                      {formatNutrientDisplay(
                        item.carbohidratos_totales_g,
                        'carbohidratos_totales_g',
                        language
                      ) ?? t.common.noData}
                    </td>
                    <td className="px-3 py-4 text-right font-mono tabular-nums text-[#1F2933]">
                      {formatNutrientDisplay(item.sodio_mg, 'sodio_mg', language) ??
                        t.common.noData}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(item);
                            setModalOpen(true);
                          }}
                          title={t.common.edit}
                          aria-label={t.common.edit}
                          className="rounded-full p-2 text-[#52606D] transition-colors hover:bg-[#E7F0EA] hover:text-[#1B4332] cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleDelete(item)}
                          title={t.common.delete}
                          aria-label={t.common.delete}
                          className="rounded-full p-2 text-[#7B8794] transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CustomIngredientModal
        isOpen={modalOpen}
        userId={userId}
        editingIngredient={editing}
        onClose={() => setModalOpen(false)}
        onSaved={onSaved}
      />
    </div>
  );
}
