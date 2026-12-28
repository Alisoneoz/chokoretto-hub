import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Calculator, PackagePlus, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { mapCustomToUnified } from '../lib/ingredients';
import {
  ALL_NUTRIENT_KEYS,
  CORE_NUTRIENT_KEYS,
  OPTIONAL_NUTRIENT_KEYS,
  convertPerServingToPer100g,
  formatNumberDisplay,
  getNutrientUnit,
} from '../lib/nutrition';
import { supabase } from '../lib/supabase';
import type {
  CustomIngredient,
  NutrientKey,
  UnifiedIngredient,
} from '../types/database';

type InputMode = 'per100g' | 'perServing';

interface CustomIngredientModalProps {
  isOpen: boolean;
  userId: string;
  editingIngredient?: CustomIngredient | null;
  initialName?: string;
  submitLabelOverride?: string;
  onClose: () => void;
  onSaved: (saved: CustomIngredient, unified: UnifiedIngredient) => void;
}

type NutrientFormStrings = Record<NutrientKey, string>;

function createEmptyNutrients(): NutrientFormStrings {
  return {
    calorias_kcal: '',
    proteinas_g: '',
    grasas_totales_g: '',
    carbohidratos_totales_g: '',
    carbohidratos_disponibles_g: '',
    fibra_dietetica_g: '',
    sodio_mg: '',
    grasas_saturadas_g: '',
    grasas_trans_g: '',
    azucares_anadidos_g: '',
    colesterol_mg: '',
  };
}

function fromExistingIngredient(ing: CustomIngredient): NutrientFormStrings {
  const result = createEmptyNutrients();
  for (const key of ALL_NUTRIENT_KEYS) {
    const val = ing[key];
    result[key] = val === null || val === undefined ? '' : String(val);
  }
  return result;
}

function parseFieldValue(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Modal form to add or edit a commercial supplier ingredient (`custom_ingredients`).
 * Includes an automatic Per-Serving -> Per-100g converter that preserves NULL fields.
 */
export function CustomIngredientModal({
  isOpen,
  userId,
  editingIngredient,
  initialName = '',
  submitLabelOverride,
  onClose,
  onSaved,
}: CustomIngredientModalProps) {
  const { language, t } = useLanguage();
  const [nombre, setNombre] = useState('');
  const [marcaProveedor, setMarcaProveedor] = useState('');
  const [inputMode, setInputMode] = useState<InputMode>('per100g');
  const [supplierServingG, setSupplierServingG] = useState('30');
  const [values, setValues] = useState<NutrientFormStrings>(createEmptyNutrients);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setInputMode('per100g');
    setSupplierServingG('30');

    if (editingIngredient) {
      setNombre(editingIngredient.nombre);
      setMarcaProveedor(editingIngredient.marca_proveedor ?? '');
      setValues(fromExistingIngredient(editingIngredient));
    } else {
      setNombre(initialName);
      setMarcaProveedor('');
      setValues(createEmptyNutrients());
    }
  }, [isOpen, editingIngredient, initialName]);

  if (!isOpen) return null;

  const parsedServingG = parseFieldValue(supplierServingG);
  const isConverterActive = inputMode === 'perServing';

  function getConvertedPer100g(key: NutrientKey): number | null {
    const rawVal = parseFieldValue(values[key]);
    if (rawVal === null) return null;
    if (!isConverterActive) return rawVal;
    if (!parsedServingG || parsedServingG <= 0) return null;
    return convertPerServingToPer100g(rawVal, parsedServingG);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;

    setErrorMessage(null);

    if (!nombre.trim()) {
      setErrorMessage(t.pantry.validationNameRequired);
      return;
    }

    if (isConverterActive && (!parsedServingG || parsedServingG <= 0)) {
      setErrorMessage(t.pantry.validationServingSizeRequired);
      return;
    }

    // Build payload preserving NULL for any blank field
    const nutrientPayload = {} as Record<NutrientKey, number | null>;
    let hasAnyCore = false;

    for (const key of ALL_NUTRIENT_KEYS) {
      const finalPer100 = getConvertedPer100g(key);
      nutrientPayload[key] = finalPer100;
      if (
        finalPer100 !== null &&
        (CORE_NUTRIENT_KEYS as readonly string[]).includes(key)
      ) {
        hasAnyCore = true;
      }
    }

    if (!hasAnyCore) {
      setErrorMessage(t.pantry.validationAtLeastOneCore);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        user_id: userId,
        nombre: nombre.trim(),
        marca_proveedor: marcaProveedor.trim() || null,
        ...nutrientPayload,
      };

      if (editingIngredient) {
        const { data, error } = await supabase
          .from('custom_ingredients')
          .update(payload)
          .eq('id', editingIngredient.id)
          .eq('user_id', userId)
          .select('*')
          .single();

        if (error) throw error;
        const saved = data as CustomIngredient;
        onSaved(saved, mapCustomToUnified(saved));
      } else {
        const { data, error } = await supabase
          .from('custom_ingredients')
          .insert(payload)
          .select('*')
          .single();

        if (error) throw error;
        const saved = data as CustomIngredient;
        onSaved(saved, mapCustomToUnified(saved));
      }
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error saving ingredient');
    } finally {
      setSaving(false);
    }
  }

  function renderNutrientField(key: NutrientKey) {
    const unit = getNutrientUnit(key);
    const converted = isConverterActive ? getConvertedPer100g(key) : null;

    return (
      <div key={key}>
        <label
          htmlFor={`custom-${key}`}
          className="flex items-center justify-between text-xs font-medium text-[#1F2933]"
        >
          <span>{t.nutrients[key]}</span>
          <span className="text-xs font-normal text-[#616E7C]">{unit}</span>
        </label>
        <input
          id={`custom-${key}`}
          type="number"
          step="any"
          min="0"
          inputMode="decimal"
          value={values[key]}
          onChange={(e) =>
            setValues((prev) => ({
              ...prev,
              [key]: e.target.value,
            }))
          }
          placeholder="—"
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D6DFD8] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
        />
        {isConverterActive && values[key].trim() !== '' && (
          <p className="mt-1 text-xs font-medium tabular-nums text-[#2D6A4F]">
            {t.pantry.convertedPreviewLabel}:{' '}
            {converted !== null
              ? `${formatNumberDisplay(converted, 2, language)} ${unit}`
              : '—'}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-ingredient-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F2933]/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E4ECE7] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E9F2ED] text-[#1B4332]">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="custom-ingredient-modal-title"
                className="text-base font-bold text-[#1F2933]"
              >
                {editingIngredient ? t.pantry.editIngredient : t.pantry.addIngredient}
              </h2>
              <p className="text-xs text-[#616E7C]">{t.common.customSource}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-lg p-1.5 text-[#616E7C] hover:bg-[#F7F9F7] hover:text-[#1F2933] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable form body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Identification */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="custom-name"
                  className="block text-sm font-medium text-[#1F2933]"
                >
                  {t.pantry.nameLabel} *
                </label>
                <input
                  id="custom-name"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder={t.pantry.namePlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-brand"
                  className="block text-sm font-medium text-[#1F2933]"
                >
                  {t.pantry.brandLabel}
                </label>
                <input
                  id="custom-brand"
                  type="text"
                  value={marcaProveedor}
                  onChange={(e) => setMarcaProveedor(e.target.value)}
                  placeholder={t.pantry.brandPlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>
            </div>

            {/* Per-100g vs Per-Serving Converter Toggle */}
            <div className="rounded-xl border border-[#DCE5DF] bg-[#F7F9F7] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1B4332]">
                <Calculator className="h-4 w-4 text-[#2D6A4F]" />
                <span>{t.pantry.inputModeLabel}</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setInputMode('per100g')}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer ${
                    inputMode === 'per100g'
                      ? 'border-[#1B4332] bg-[#1B4332] text-white shadow-xs'
                      : 'border-[#D4DFD8] bg-white text-[#52606D] hover:border-[#2D6A4F]'
                  }`}
                >
                  {t.pantry.modePer100g}
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('perServing')}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer ${
                    inputMode === 'perServing'
                      ? 'border-[#1B4332] bg-[#1B4332] text-white shadow-xs'
                      : 'border-[#D4DFD8] bg-white text-[#52606D] hover:border-[#2D6A4F]'
                  }`}
                >
                  {t.pantry.modePerServing}
                </button>
              </div>

              {isConverterActive && (
                <div className="pt-1 space-y-2">
                  <div className="max-w-xs">
                    <label
                      htmlFor="supplier-serving-size"
                      className="block text-xs font-medium text-[#1F2933]"
                    >
                      {t.pantry.supplierServingLabel} *
                    </label>
                    <input
                      id="supplier-serving-size"
                      type="number"
                      step="any"
                      min="0.1"
                      inputMode="decimal"
                      value={supplierServingG}
                      onChange={(e) => setSupplierServingG(e.target.value)}
                      placeholder={t.pantry.supplierServingPlaceholder}
                      className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-3 py-2 text-sm font-semibold text-[#1B4332] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                    />
                  </div>
                  <p className="text-xs leading-relaxed text-[#52606D]">
                    {t.pantry.converterHint}
                  </p>
                </div>
              )}
            </div>

            {/* Core nutrients */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#2D6A4F]">
                {t.pantry.coreNutrientsHeading}{' '}
                <span className="font-normal normal-case text-[#616E7C]">
                  ({isConverterActive ? t.common.perServing : t.common.per100g})
                </span>
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {CORE_NUTRIENT_KEYS.map((key) => renderNutrientField(key))}
              </div>
            </div>

            {/* Optional nutrients */}
            <div className="border-t border-[#EDF2EE] pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#52606D]">
                {t.pantry.optionalNutrientsHeading}
              </h3>
              <p className="mt-0.5 text-xs text-[#616E7C]">
                {t.pantry.optionalNutrientsHint}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {OPTIONAL_NUTRIENT_KEYS.map((key) => renderNutrientField(key))}
              </div>
            </div>
          </div>

          {/* Sticky footer actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[#E4ECE7] bg-[#F7F9F7] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#D4DFD8] bg-white px-4 py-2 text-sm font-medium text-[#52606D] hover:bg-[#F7F9F7] cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#1B4332] px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? t.common.saving
                : submitLabelOverride || t.common.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
