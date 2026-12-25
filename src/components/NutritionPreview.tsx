import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Flame,
  Info,
  Lock,
  PieChart,
  Scale,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  BATCH_FRACTION_PRESETS,
  CORE_NUTRIENT_KEYS,
  OPTIONAL_NUTRIENT_KEYS,
  calculatePerBatchFraction,
  computeEstimatedFractionWeight,
  formatNumberDisplay,
  formatNutrientDisplay,
  getIngredientDisplayName,
  getNutrientUnit,
  roundSuggestedServingGrams,
  type RecipeNutritionResult,
  type ServingPreviewMode,
} from '../lib/nutrition';
import type { NutrientKey } from '../types/database';

export interface ApplyFractionServingPayload {
  fractionDivisor: number;
  suggestedServingName: string;
  suggestedServingWeightG: number;
}

interface NutritionPreviewProps {
  result: RecipeNutritionResult;
  recipeName: string;
  servingName: string;
  /** Optional editor-only callback to apply the selected 1/N fraction to the recipe serving fields */
  onApplyFractionServing?: (payload: ApplyFractionServingPayload) => void;
}

/**
 * Strictly READ-ONLY (locked) live Nutrition Facts preview.
 * Supports dual serving preview modes:
 * - By weight (g): uses the recipe's configured serving size in grams (default 100 g).
 * - By batch fraction (1/N): divides exact unrounded whole-batch totals by N without
 *   requiring final baked weight, keeping single-pass display rounding and NULL safety intact.
 */
export function NutritionPreview({
  result,
  recipeName,
  servingName,
  onApplyFractionServing,
}: NutritionPreviewProps) {
  const { language, t } = useLanguage();

  const [servingMode, setServingMode] = useState<ServingPreviewMode>('weight');
  const [fractionDivisor, setFractionDivisor] = useState<number>(8);
  const [customDivisorInput, setCustomDivisorInput] = useState<string>('8');
  const [appliedFractionKey, setAppliedFractionKey] = useState<string | null>(null);

  const hasIngredients = result.activeIngredientCount > 0;
  const displayServingName =
    servingName.trim() || (language === 'es' ? '1 porción' : '1 serving');

  const customDivisorState = useMemo(() => {
    const trimmed = customDivisorInput.trim();
    if (trimmed === '') {
      return { isValid: false, value: fractionDivisor };
    }
    const parsed = Number(trimmed);
    const isValid = Number.isInteger(parsed) && parsed >= 1 && parsed <= 9999;
    return {
      isValid,
      value: isValid ? parsed : fractionDivisor,
    };
  }, [customDivisorInput, fractionDivisor]);

  const activeDivisor = customDivisorState.value;

  const estimatedFractionWeight = useMemo(
    () => computeEstimatedFractionWeight(result, activeDivisor),
    [result, activeDivisor]
  );

  const fractionLabelText = useMemo(() => {
    const portionWord =
      activeDivisor === 1
        ? t.preview.fractionServingSingular
        : t.preview.fractionServingPlural;
    return `1/${activeDivisor} ${t.preview.fractionOfBatch} (${activeDivisor} ${portionWord})`;
  }, [activeDivisor, t.preview]);

  const currentFractionActionKey = `${activeDivisor}:${estimatedFractionWeight?.grams ?? 0}`;

  function handleSelectPresetDivisor(preset: number) {
    setFractionDivisor(preset);
    setCustomDivisorInput(String(preset));
    setAppliedFractionKey(null);
  }

  function handleCustomDivisorChange(raw: string) {
    setCustomDivisorInput(raw);
    setAppliedFractionKey(null);
    const trimmed = raw.trim();
    const parsed = Number(trimmed);
    if (trimmed !== '' && Number.isInteger(parsed) && parsed >= 1 && parsed <= 9999) {
      setFractionDivisor(parsed);
    }
  }

  function handleApplyFractionClick() {
    if (!onApplyFractionServing || !estimatedFractionWeight) return;
    const suggestedServingName = `1/${activeDivisor} ${t.preview.fractionOfBatch}`;
    const suggestedServingWeightG = roundSuggestedServingGrams(
      estimatedFractionWeight.grams
    );
    onApplyFractionServing({
      fractionDivisor: activeDivisor,
      suggestedServingName,
      suggestedServingWeightG,
    });
    setAppliedFractionKey(currentFractionActionKey);
  }

  function renderNutrientRow(key: NutrientKey, isSubRow = false) {
    const computed = result.nutrients[key];
    const unit = getNutrientUnit(key);
    const formatted100 = formatNutrientDisplay(computed.per100g, key, language);

    // In weight mode use perServing; in fraction mode compute exact unrounded totalBatch / N
    const rawRightValue =
      servingMode === 'fraction'
        ? calculatePerBatchFraction(computed.totalBatch, activeDivisor)
        : computed.perServing;

    const formattedRight = formatNutrientDisplay(rawRightValue, key, language);
    const isPartial = computed.status === 'partial';
    const isMissingAll = computed.status === 'missing_all';
    const isCalories = key === 'calorias_kcal';

    return (
      <tr
        key={key}
        className={`border-b border-[#EDF2EE] last:border-b-0 ${
          isCalories ? 'bg-[#F7F9F7]/80 font-semibold' : ''
        }`}
      >
        <td
          className={`py-2.5 pr-2 text-sm text-[#1F2933] ${
            isSubRow ? 'pl-3 text-[#4A5568]' : ''
          }`}
        >
          <div className="flex items-center gap-1.5">
            <span>{t.nutrients[key]}</span>
            {isPartial && (
              <span
                title={t.preview.nullWarningPartialTag}
                className="inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
              >
                *
              </span>
            )}
          </div>
        </td>
        <td className="py-2.5 px-2 text-right font-mono text-sm tabular-nums text-[#1F2933]">
          {isMissingAll || formatted100 === null ? (
            <span className="text-xs font-sans font-medium text-[#829AB1]">
              {t.common.noData}
            </span>
          ) : (
            <span>
              {formatted100}{' '}
              <span className="text-xs font-sans text-[#616E7C]">{unit}</span>
            </span>
          )}
        </td>
        <td className="py-2.5 pl-2 text-right font-mono text-sm tabular-nums text-[#1B4332] font-semibold">
          {isMissingAll || formattedRight === null ? (
            <span className="text-xs font-sans font-medium text-[#829AB1]">
              {t.common.noData}
            </span>
          ) : (
            <span>
              {formattedRight}{' '}
              <span className="text-xs font-sans font-normal text-[#616E7C]">{unit}</span>
            </span>
          )}
        </td>
      </tr>
    );
  }

  return (
    <section
      aria-label={t.preview.title}
      className="rounded-2xl border border-[#DCE5DF] bg-white shadow-xs overflow-hidden"
    >
      {/* Header bar with locked indicator */}
      <div className="border-b border-[#E4ECE7] bg-[#1B4332] px-5 py-4 text-white">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              {t.preview.title}
            </h2>
            <p className="mt-0.5 text-xs text-[#B7E4C7]">{t.preview.subtitle}</p>
          </div>
          <span
            title={t.preview.lockedTooltip}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <Lock className="h-3 w-3 text-[#B7E4C7]" />
            {t.preview.lockedBadge}
          </span>
        </div>

        {recipeName.trim().length > 0 && (
          <p className="mt-2.5 truncate border-t border-white/15 pt-2 text-xs font-medium text-white/90">
            {recipeName.trim()}
          </p>
        )}
      </div>

      {!hasIngredients ? (
        <div className="px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E9F2ED] text-[#2D6A4F]">
            <Flame className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-[#1F2933]">
            {t.preview.emptyStateTitle}
          </h3>
          <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-[#616E7C]">
            {t.preview.emptyStateSubtitle}
          </p>
        </div>
      ) : (
        <div className="p-5 space-y-4">
          {/* Dual Serving Mode Segmented Toggle */}
          <div
            role="group"
            aria-label={t.preview.servingModeLabel}
            className="grid grid-cols-2 rounded-xl border border-[#DCE5DF] bg-[#F7F9F7] p-1"
          >
            <button
              type="button"
              onClick={() => setServingMode('weight')}
              aria-pressed={servingMode === 'weight'}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                servingMode === 'weight'
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#52606D] hover:text-[#1B4332]'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              <span>{t.preview.modeByWeight}</span>
            </button>
            <button
              type="button"
              onClick={() => setServingMode('fraction')}
              aria-pressed={servingMode === 'fraction'}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                servingMode === 'fraction'
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#52606D] hover:text-[#1B4332]'
              }`}
            >
              <PieChart className="h-3.5 w-3.5" />
              <span>{t.preview.modeByFraction}</span>
            </button>
          </div>

          {/* Fraction Selector Controls (visible in 1/N mode) */}
          {servingMode === 'fraction' && (
            <div className="rounded-xl border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {BATCH_FRACTION_PRESETS.map((preset) => {
                  const isActive = customDivisorState.isValid && activeDivisor === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleSelectPresetDivisor(preset)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#DCE5DF] bg-white text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E9F2ED]'
                      }`}
                    >
                      1/{preset}
                    </button>
                  );
                })}

                <div className="flex items-center gap-1.5 ml-auto">
                  <label
                    htmlFor="preview-custom-divisor"
                    className="text-[11px] font-medium text-[#52606D]"
                  >
                    {t.preview.fractionCustomLabel}:
                  </label>
                  <div className="relative flex items-center">
                    <span className="pointer-events-none absolute left-2 font-mono text-xs text-[#616E7C]">
                      1/
                    </span>
                    <input
                      id="preview-custom-divisor"
                      type="number"
                      min="1"
                      max="9999"
                      step="1"
                      inputMode="numeric"
                      value={customDivisorInput}
                      onChange={(e) => handleCustomDivisorChange(e.target.value)}
                      className={`w-16 rounded-lg border bg-white py-1 pl-6 pr-2 font-mono text-xs font-semibold text-[#1B4332] focus:outline-none focus:ring-2 ${
                        !customDivisorState.isValid
                          ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                          : 'border-[#D4DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {!customDivisorState.isValid && (
                <p role="alert" className="text-[11px] font-medium text-red-600">
                  {t.preview.fractionCustomInvalid}
                </p>
              )}

              {/* Editor-only convenience action to apply fraction to recipe serving */}
              {onApplyFractionServing && estimatedFractionWeight && (
                <button
                  type="button"
                  onClick={handleApplyFractionClick}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#2D6A4F] bg-white px-3 py-2 text-xs font-semibold text-[#1B4332] transition-colors hover:bg-[#E9F2ED] cursor-pointer"
                >
                  {appliedFractionKey === currentFractionActionKey ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#2D6A4F]" />
                      <span>{t.preview.applyFractionApplied}</span>
                    </>
                  ) : (
                    <span>{t.preview.applyFractionButton}</span>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Serving & calculation basis summary */}
          <div className="rounded-xl border border-[#E4ECE7] bg-[#F7F9F7] p-3.5 space-y-2">
            {servingMode === 'weight' ? (
              <>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-[#52606D]">
                    {t.preview.servingSizeHeader}
                  </span>
                  <span className="font-semibold text-[#1F2933] text-right">
                    {displayServingName} (
                    {formatNumberDisplay(result.servingWeightG, 1, language)} g)
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2 text-xs text-[#52606D]">
                  <span>{t.preview.servingsPerContainer}</span>
                  <span className="font-semibold text-[#1F2933]">
                    {formatNumberDisplay(result.servingsPerRecipe, 1, language)}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-[#52606D]">
                    {t.preview.servingSizeHeader}
                  </span>
                  <span className="font-semibold text-[#1B4332] text-right">
                    {fractionLabelText}
                  </span>
                </div>

                {estimatedFractionWeight && (
                  <div className="space-y-1 text-xs text-[#52606D]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span>
                        {estimatedFractionWeight.basis === 'baked'
                          ? t.preview.fractionEstBakedLabel
                          : t.preview.fractionEstRawLabel}
                      </span>
                      <span className="font-mono font-semibold text-[#1F2933]">
                        ≈ {formatNumberDisplay(estimatedFractionWeight.grams, 1, language)} g
                      </span>
                    </div>
                    {estimatedFractionWeight.basis === 'raw' && (
                      <p className="text-[11px] leading-relaxed text-[#52606D]">
                        {t.preview.fractionRawMacrosNote}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Clear per-100g weight basis indicator (Raw vs Baked) */}
            <div className="border-t border-[#E4ECE7] pt-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Scale className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span className="font-medium text-[#52606D]">
                    {result.isBakedAdjusted
                      ? t.preview.weightBasisBaked
                      : t.preview.weightBasisRaw}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      result.isBakedAdjusted
                        ? 'bg-[#E9F2ED] text-[#1B4332]'
                        : 'bg-amber-100/80 text-amber-900'
                    }`}
                  >
                    {result.isBakedAdjusted
                      ? t.preview.basisBadgeBaked
                      : t.preview.basisBadgeRaw}
                  </span>
                </div>
                <span className="font-mono font-semibold text-[#1F2933]">
                  {formatNumberDisplay(result.effectiveWeightG, 1, language)} g
                </span>
              </div>

              {!result.isBakedAdjusted && (
                <p className="text-[11px] leading-relaxed text-[#616E7C]">
                  {t.preview.rawBasisWaterLossNote}
                </p>
              )}
            </div>
          </div>

          {/* Read-only Nutrition Table */}
          <div className="overflow-x-auto select-text">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b-2 border-[#1B4332] text-left">
                  <th className="pb-2 pr-2 align-bottom text-xs font-bold uppercase tracking-wider text-[#1B4332]">
                    {t.preview.nutrientColumn}
                  </th>
                  <th className="pb-2 px-2 align-bottom text-right text-xs font-bold uppercase tracking-wider text-[#52606D]">
                    <span className="block">{t.preview.per100gColumn}</span>
                    <span className="block text-[10px] font-medium normal-case tracking-normal text-[#7B8794]">
                      {result.isBakedAdjusted
                        ? t.preview.basisBadgeBaked
                        : t.preview.basisBadgeRaw}
                    </span>
                  </th>
                  <th className="pb-2 pl-2 align-bottom text-right text-xs font-bold uppercase tracking-wider text-[#1B4332]">
                    <span className="block">{t.preview.perServingColumn}</span>
                    <span className="block font-mono text-[10px] font-semibold normal-case tracking-normal text-[#2D6A4F]">
                      {servingMode === 'fraction'
                        ? `1/${activeDivisor}`
                        : `${formatNumberDisplay(result.servingWeightG, 1, language)} g`}
                    </span>
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td
                    colSpan={3}
                    className="pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#2D6A4F]"
                  >
                    {t.preview.coreSectionHeader}
                  </td>
                </tr>
                {CORE_NUTRIENT_KEYS.map((key) =>
                  renderNutrientRow(
                    key,
                    key === 'carbohidratos_disponibles_g' || key === 'fibra_dietetica_g'
                  )
                )}

                <tr>
                  <td
                    colSpan={3}
                    className="pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#52606D]"
                  >
                    {t.preview.optionalSectionHeader}
                  </td>
                </tr>
                {OPTIONAL_NUTRIENT_KEYS.map((key) => renderNutrientRow(key, true))}
              </tbody>
            </table>
          </div>

          {/* Subtle NULL / Missing Nutrient Warning Notice */}
          {result.missingNotices.length > 0 && (
            <div
              role="note"
              className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-amber-900">
                    {t.preview.nullWarningTitle}
                  </p>
                  <p className="mt-0.5 leading-relaxed text-amber-800/90">
                    {t.preview.nullWarningSummary}
                  </p>
                  <p className="mt-1.5 leading-relaxed text-amber-900/90">
                    {t.preview.nullWarningSupplierClarification}
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {result.missingNotices.map((notice) => {
                      const names = notice.missingIngredients
                        .slice(0, 3)
                        .map((item) => getIngredientDisplayName(item, language));
                      const remaining = notice.missingIngredients.length - names.length;
                      const listText =
                        remaining > 0 ? `${names.join(', ')} (+${remaining})` : names.join(', ');

                      return (
                        <li
                          key={notice.key}
                          className="flex flex-col gap-0.5 border-l-2 border-amber-300 pl-2"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-amber-950">
                              {t.nutrients[notice.key]}
                            </span>
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              {notice.status === 'missing_all'
                                ? t.preview.nullWarningAllMissingTag
                                : `${t.preview.nullWarningPartialTag} (${notice.totalCount - notice.missingCount}/${notice.totalCount})`}
                            </span>
                          </div>
                          <span className="text-[11px] text-amber-800/90">
                            {t.preview.nullWarningMissingList}: {listText}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Mathematical integrity footnote */}
          <div className="flex items-start gap-2 border-t border-[#EDF2EE] pt-3 text-[11px] leading-relaxed text-[#616E7C]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
            <div>
              <p>{t.preview.integrityFooter}</p>
              <p className="mt-0.5 font-medium text-[#52606D]">
                {t.preview.coveninReferenceNote}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
