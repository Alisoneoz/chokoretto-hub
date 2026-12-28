import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Flame,
  Info,
  Lock,
  PieChart,
  Scale,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  BATCH_FRACTION_PRESETS,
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
  /** 'full' renders 4-col hero KPIs (Editor Step 3 & Detail Nutrition tab); 'compact' renders 2-col hero KPIs */
  layout?: 'full' | 'compact';
  /** Optional heading override (e.g. "Resumen nutricional listo" in Step 3) */
  heading?: string;
  /** Optional heading override shown ONLY when there are no active ingredients to calculate */
  emptyHeading?: string;
  /** Optional primary CTA rendered inside the empty state card (e.g. "← Go to Ingredients") */
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  /** Optional uppercase kicker above the heading (e.g. "PASO 3 DE 3 · RECIPE NAME") */
  kicker?: string;
  /** Optional additional note inside the single collapsible "How we calculate" panel (e.g. scaling invariance) */
  extraMathNote?: string;
  /** Optional editor-only callback to apply the selected 1/N fraction to the recipe serving fields */
  onApplyFractionServing?: (payload: ApplyFractionServingPayload) => void;
}

const HERO_KPI_KEYS: readonly NutrientKey[] = [
  'calorias_kcal',
  'proteinas_g',
  'grasas_totales_g',
  'carbohidratos_totales_g',
] as const;

const DETAIL_CORE_KEYS: readonly NutrientKey[] = [
  'carbohidratos_disponibles_g',
  'fibra_dietetica_g',
  'sodio_mg',
] as const;

/**
 * Strictly READ-ONLY (locked) live Nutrition Facts preview featuring:
 * - Roomy header with serving/basis summary and segmented Por peso (g) | Por fracción (1/N) pill toggle.
 * - 4 Hero KPI cards (featured Forest Green Calories + 3 crisp white macro cards).
 * - Clean Additional Details card with basis clarity badge and concise expandable math/moisture note.
 * - Collapsed amber NULL disclosure bar (closed by default) preserving strict N/D handling.
 */
export function NutritionPreview({
  result,
  recipeName,
  servingName,
  layout = 'compact',
  heading,
  emptyHeading,
  emptyActionLabel,
  onEmptyAction,
  kicker,
  extraMathNote,
  onApplyFractionServing,
}: NutritionPreviewProps) {
  const { language, t } = useLanguage();

  const [servingMode, setServingMode] = useState<ServingPreviewMode>('weight');
  const [fractionDivisor, setFractionDivisor] = useState<number>(8);
  const [customDivisorInput, setCustomDivisorInput] = useState<string>('8');
  const [appliedFractionKey, setAppliedFractionKey] = useState<string | null>(null);
  const [nullBarExpanded, setNullBarExpanded] = useState(false);
  const [mathInfoOpen, setMathInfoOpen] = useState(false);

  const hasIngredients = result.activeIngredientCount > 0;
  const displayServingName =
    servingName.trim() || (language === 'es' ? '1 porción' : '1 serving');
  const isFullLayout = layout === 'full';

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

  // Optional nutrients that actually have data (complete or partial) are displayed directly in the detail list
  const populatedOptionalKeys = useMemo(() => {
    return OPTIONAL_NUTRIENT_KEYS.filter(
      (key) => result.nutrients[key].status !== 'missing_all'
    );
  }, [result.nutrients]);

  // One-line header serving & basis summary
  const summaryLine = useMemo(() => {
    const basisBadge = result.isBakedAdjusted
      ? t.preview.basisBadgeBaked
      : t.preview.basisBadgeRaw;
    const effectiveWeightFormatted = `${formatNumberDisplay(
      result.effectiveWeightG,
      1,
      language
    )} g`;

    if (servingMode === 'fraction') {
      const portionWord =
        activeDivisor === 1
          ? t.preview.fractionServingSingular
          : t.preview.fractionServingPlural;
      const parts = [
        `1/${activeDivisor} ${t.preview.fractionOfBatch} (${activeDivisor} ${portionWord})`,
      ];
      if (estimatedFractionWeight) {
        parts.push(
          `≈ ${formatNumberDisplay(estimatedFractionWeight.grams, 1, language)} g`
        );
      }
      parts.push(`${basisBadge}: ${effectiveWeightFormatted}`);
      return parts.join(' · ');
    }

    const servingGFormatted = `${formatNumberDisplay(
      result.servingWeightG,
      1,
      language
    )} g`;
    const yieldText =
      result.servingsPerRecipe !== null
        ? `${t.preview.yieldsLabel} ${formatNumberDisplay(
            result.servingsPerRecipe,
            1,
            language
          )} ${t.preview.fractionServingPlural}`
        : null;

    return [
      `${displayServingName} (${servingGFormatted})`,
      yieldText,
      `${basisBadge}: ${effectiveWeightFormatted}`,
    ]
      .filter(Boolean)
      .join(' · ');
  }, [
    result.isBakedAdjusted,
    result.effectiveWeightG,
    result.servingWeightG,
    result.servingsPerRecipe,
    servingMode,
    activeDivisor,
    estimatedFractionWeight,
    displayServingName,
    language,
    t.preview,
  ]);

  // Collapsed amber NULL bar concise label
  const nullBarSummaryText = useMemo(() => {
    const count = result.missingNotices.length;
    if (count === 0) return '';
    const allOptional = result.missingNotices.every((n) => n.isOptional);
    if (allOptional) {
      return `${count} ${
        count === 1 ? t.preview.nullBarOptionalSingular : t.preview.nullBarOptionalPlural
      }`;
    }
    return `${count} ${
      count === 1 ? t.preview.nullBarSingular : t.preview.nullBarPlural
    }`;
  }, [result.missingNotices, t.preview]);

  function getActiveServingValue(key: NutrientKey): number | null {
    const computed = result.nutrients[key];
    return servingMode === 'fraction'
      ? calculatePerBatchFraction(computed.totalBatch, activeDivisor)
      : computed.perServing;
  }

  function getHeroLabel(key: NutrientKey): string {
    switch (key) {
      case 'calorias_kcal':
        return t.preview.caloriesHeroLabel;
      case 'proteinas_g':
        return t.preview.proteinHeroLabel;
      case 'grasas_totales_g':
        return t.preview.fatHeroLabel;
      case 'carbohidratos_totales_g':
        return t.preview.carbsHeroLabel;
      default:
        return t.nutrients[key];
    }
  }

  function renderDetailRow(key: NutrientKey) {
    const computed = result.nutrients[key];
    const unit = getNutrientUnit(key);
    const formatted100 = formatNutrientDisplay(computed.per100g, key, language);
    const rawServingVal = getActiveServingValue(key);
    const formattedServing = formatNutrientDisplay(rawServingVal, key, language);
    const isPartial = computed.status === 'partial';
    const isMissingAll = computed.status === 'missing_all';

    return (
      <tr key={key} className="border-b border-[#EDF1EC] last:border-b-0">
        <td className="py-3.5 pr-3 text-sm sm:text-base text-[#1F2933]">
          <div className="flex items-center gap-2">
            <span>{t.nutrients[key]}</span>
            {isPartial && (
              <span
                title={t.preview.nullWarningPartialTag}
                className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800"
              >
                *
              </span>
            )}
          </div>
        </td>
        <td className="py-3.5 px-2 text-right font-mono text-sm tabular-nums text-[#52606D]">
          {isMissingAll || formatted100 === null ? (
            <span className="font-sans text-xs font-medium text-[#616E7C]">
              {t.common.noData}
            </span>
          ) : (
            <span>
              {formatted100}{' '}
              <span className="font-sans text-xs text-[#616E7C]">{unit}</span>
            </span>
          )}
        </td>
        <td className="py-3.5 pl-2 text-right font-mono text-sm sm:text-base font-semibold tabular-nums text-[#1F2933]">
          {isMissingAll || formattedServing === null ? (
            <span className="font-sans text-xs font-medium text-[#616E7C]">
              {t.common.noData}
            </span>
          ) : (
            <span>
              {formattedServing}{' '}
              <span className="font-sans text-xs sm:text-sm font-medium text-[#52606D]">
                {unit}
              </span>
            </span>
          )}
        </td>
      </tr>
    );
  }

  return (
    <section aria-label={t.preview.title} className="space-y-5">
      {/* Header Row: Title, Serving/Basis Summary & Segmented Pill Toggle */}
      <div
        className={`flex flex-col gap-4 ${
          isFullLayout ? 'sm:flex-row sm:items-end sm:justify-between' : ''
        }`}
      >
        <div className="min-w-0">
          {kicker ? (
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
              {kicker}
            </p>
          ) : (
            recipeName.trim().length > 0 && (
              <p className="truncate text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
                {recipeName.trim()}
              </p>
            )
          )}

          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2
              className={`font-bold tracking-tight text-[#1F2933] ${
                isFullLayout ? 'text-2xl sm:text-3xl' : 'text-xl'
              }`}
            >
              {!hasIngredients && emptyHeading
                ? emptyHeading
                : heading ?? t.preview.title}
            </h2>
            {!isFullLayout && (
              <span
                title={t.preview.lockedTooltip}
                className="inline-flex items-center gap-1 rounded-full bg-[#E7F0EA] px-2.5 py-0.5 text-xs font-semibold text-[#1B4332]"
              >
                <Lock className="h-3 w-3 text-[#2D6A4F]" />
                <span>{t.preview.lockedBadge}</span>
              </span>
            )}
          </div>

          {hasIngredients && (
            <p className="mt-1.5 text-sm leading-relaxed text-[#52606D]">
              {summaryLine}
            </p>
          )}
        </div>

        {/* Segmented Pill Toggle: Por peso (g) vs Por fracción (1/N) */}
        {hasIngredients && (
          <div
            role="group"
            aria-label={t.preview.servingModeLabel}
            className={`inline-flex shrink-0 items-center rounded-full border border-[#DCE5DF] bg-white p-1 shadow-2xs ${
              isFullLayout ? 'self-start sm:self-end' : 'w-full'
            }`}
          >
            <button
              type="button"
              onClick={() => setServingMode('weight')}
              aria-pressed={servingMode === 'weight'}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                !isFullLayout ? 'flex-1' : ''
              } ${
                servingMode === 'weight'
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#52606D] hover:text-[#1B4332]'
              }`}
            >
              <Scale className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">
                {isFullLayout
                  ? `${t.preview.modeByWeight.replace(/\s*\(g\)$/, '')} (${formatNumberDisplay(
                      result.servingWeightG,
                      0,
                      language
                    )} g)`
                  : t.preview.modeByWeight}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setServingMode('fraction')}
              aria-pressed={servingMode === 'fraction'}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                !isFullLayout ? 'flex-1' : ''
              } ${
                servingMode === 'fraction'
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#52606D] hover:text-[#1B4332]'
              }`}
            >
              <PieChart className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">
                {isFullLayout
                  ? `${t.preview.modeByFraction.replace(/\s*\(1\/N\)$/, '')} (1/${activeDivisor})`
                  : t.preview.modeByFraction}
              </span>
            </button>
          </div>
        )}
      </div>

      {!hasIngredients ? (
        <div className="rounded-2xl border border-[#E3E8E2] bg-white px-6 py-14 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EA] text-[#2D6A4F]">
            <Flame className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-[#1F2933]">
            {t.preview.emptyStateTitle}
          </h3>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-[#52606D]">
            {t.preview.emptyStateSubtitle}
          </p>
          {emptyActionLabel && onEmptyAction && (
            <button
              type="button"
              onClick={onEmptyAction}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] cursor-pointer"
            >
              <span>{emptyActionLabel}</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Fraction Selector Controls (visible in 1/N mode) */}
          {servingMode === 'fraction' && (
            <div className="rounded-2xl border border-[#E3E8E2] bg-white p-4 sm:p-5 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                {BATCH_FRACTION_PRESETS.map((preset) => {
                  const isActive = customDivisorState.isValid && activeDivisor === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleSelectPresetDivisor(preset)}
                      className={`min-h-[38px] rounded-full border px-3.5 py-1.5 font-mono text-xs sm:text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#1B4332] bg-[#1B4332] text-white shadow-xs'
                          : 'border-[#DCE5DF] bg-[#F7F8F5] text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E7F0EA]'
                      }`}
                    >
                      1/{preset}
                    </button>
                  );
                })}

                <div className="ml-auto flex items-center gap-2">
                  <label
                    htmlFor="preview-custom-divisor"
                    className="text-xs font-medium text-[#52606D]"
                  >
                    {t.preview.fractionCustomLabel}:
                  </label>
                  <div className="relative flex items-center">
                    <span className="pointer-events-none absolute left-2.5 font-mono text-xs font-medium text-[#616E7C]">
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
                      className={`min-h-[38px] w-20 rounded-xl border bg-white py-1.5 pl-7 pr-2.5 font-mono text-sm font-semibold tabular-nums text-[#1B4332] focus:outline-none focus:ring-2 ${
                        !customDivisorState.isValid
                          ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                          : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {!customDivisorState.isValid && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {t.preview.fractionCustomInvalid}
                </p>
              )}

              {estimatedFractionWeight && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52606D]">
                  <span>
                    {estimatedFractionWeight.basis === 'baked'
                      ? t.preview.fractionEstBakedLabel
                      : t.preview.fractionEstRawLabel}
                    :{' '}
                    <strong className="font-mono tabular-nums text-[#1F2933]">
                      ≈ {formatNumberDisplay(estimatedFractionWeight.grams, 1, language)} g
                    </strong>
                  </span>
                  {estimatedFractionWeight.basis === 'raw' && (
                    <span className="text-[#616E7C]">
                      {t.preview.fractionRawMacrosNote}
                    </span>
                  )}
                </div>
              )}

              {/* Editor-only convenience action to apply fraction to recipe serving */}
              {onApplyFractionServing && estimatedFractionWeight && (
                <button
                  type="button"
                  onClick={handleApplyFractionClick}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#2D6A4F] bg-[#F7F8F5] px-4 py-2 text-sm font-semibold text-[#1B4332] transition-colors hover:bg-[#E7F0EA] cursor-pointer"
                >
                  {appliedFractionKey === currentFractionActionKey ? (
                    <>
                      <Check className="h-4 w-4 text-[#2D6A4F]" />
                      <span>{t.preview.applyFractionApplied}</span>
                    </>
                  ) : (
                    <span>{t.preview.applyFractionButton}</span>
                  )}
                </button>
              )}
            </div>
          )}

          {/* 4 Hero KPI Cards */}
          <div
            className={`grid gap-3.5 ${
              isFullLayout ? 'grid-cols-2 lg:grid-cols-4 sm:gap-4' : 'grid-cols-2'
            }`}
          >
            {HERO_KPI_KEYS.map((key) => {
              const computed = result.nutrients[key];
              const unit = getNutrientUnit(key);
              const isCalories = key === 'calorias_kcal';
              const activeVal = getActiveServingValue(key);
              const formattedActive = formatNutrientDisplay(activeVal, key, language);
              const formatted100 = formatNutrientDisplay(computed.per100g, key, language);
              const isMissingAll = computed.status === 'missing_all';
              const isPartial = computed.status === 'partial';

              return (
                <div
                  key={key}
                  className={`rounded-2xl p-4 sm:p-5 transition-colors ${
                    isCalories
                      ? 'bg-[#1B4332] text-white shadow-sm'
                      : 'border border-[#E3E8E2] bg-white text-[#1F2933] shadow-xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <p
                      className={`text-xs font-medium ${
                        isCalories ? 'text-[#B7E4C7]' : 'text-[#52606D]'
                      }`}
                    >
                      {getHeroLabel(key)}
                    </p>
                    {isPartial && (
                      <span
                        title={t.preview.nullWarningPartialTag}
                        className={`rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none ${
                          isCalories
                            ? 'bg-amber-300/20 text-amber-200'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        *
                      </span>
                    )}
                  </div>

                  <p
                    className={`mt-2.5 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight ${
                      isCalories ? 'text-white' : 'text-[#1F2933]'
                    }`}
                  >
                    {isMissingAll || formattedActive === null ? (
                      <span
                        className={
                          isCalories
                            ? 'text-xl font-semibold text-white/75'
                            : 'text-xl font-semibold text-[#616E7C]'
                        }
                      >
                        {t.common.noData}
                      </span>
                    ) : (
                      <>
                        {formattedActive}{' '}
                        <span
                          className={`text-lg sm:text-xl font-semibold ${
                            isCalories ? 'text-white/90' : 'text-[#1F2933]'
                          }`}
                        >
                          {unit}
                        </span>
                      </>
                    )}
                  </p>

                  {/* Secondary per-100g reference when serving != 100g or in fraction mode */}
                  {(servingMode === 'fraction' ||
                    Math.abs(result.servingWeightG - 100) > 0.05) &&
                    !isMissingAll &&
                    formatted100 !== null && (
                      <p
                        className={`mt-1.5 text-xs tabular-nums ${
                          isCalories ? 'text-white/75' : 'text-[#616E7C]'
                        }`}
                      >
                        {formatted100} {unit} / 100 g
                      </p>
                    )}
                </div>
              );
            })}
          </div>

          {/* Clean Additional Details Card */}
          <div className="rounded-2xl border border-[#E3E8E2] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            {/* Card header + Basis clarity badge + concise expandable info toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h3 className="text-base sm:text-lg font-bold text-[#1F2933]">
                {t.preview.detailCardTitle}
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    result.isBakedAdjusted
                      ? 'bg-[#E7F0EA] text-[#1B4332]'
                      : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                  }`}
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>
                    {result.isBakedAdjusted
                      ? t.preview.basisBadgeBaked
                      : t.preview.basisBadgeRaw}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => setMathInfoOpen((prev) => !prev)}
                  aria-expanded={mathInfoOpen}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E3E8E2] bg-[#F7F8F5] px-2.5 py-1 text-xs font-medium text-[#52606D] transition-colors hover:border-[#2D6A4F]/40 hover:text-[#1B4332] cursor-pointer"
                >
                  <Info className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span>{t.preview.mathInfoToggle}</span>
                </button>
              </div>
            </div>

            {/* Expandable rounding, invariance & moisture-loss explanation */}
            {mathInfoOpen && (
              <div className="rounded-xl border border-[#E3E8E2] bg-[#F7F8F5] p-3.5 text-xs leading-relaxed text-[#52606D] space-y-2">
                <div className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                  <p>{t.preview.integrityFooter}</p>
                </div>
                {extraMathNote && (
                  <p className="pl-5 text-[#52606D]">{extraMathNote}</p>
                )}
                {!result.isBakedAdjusted && (
                  <p className="pl-5 text-[#616E7C]">
                    {t.preview.rawBasisWaterLossNote}
                  </p>
                )}
              </div>
            )}

            {/* Airy detail rows (Remaining Core + any populated Optional Supplier nutrients) */}
            <div className="overflow-x-auto select-text">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-[#E3E8E2] text-xs font-semibold text-[#616E7C]">
                    <th className="pb-2.5 pr-3 text-left font-medium">
                      {t.preview.nutrientColumn}
                    </th>
                    <th className="pb-2.5 px-2 text-right font-medium">
                      {t.preview.per100gColumn}
                    </th>
                    <th className="pb-2.5 pl-2 text-right font-semibold text-[#1B4332]">
                      {servingMode === 'fraction'
                        ? `1/${activeDivisor}`
                        : `${formatNumberDisplay(result.servingWeightG, 1, language)} g`}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {DETAIL_CORE_KEYS.map((key) => renderDetailRow(key))}
                  {populatedOptionalKeys.map((key) => renderDetailRow(key))}
                </tbody>
              </table>
            </div>

            {/* Collapsed Amber NULL Disclosure Bar (CLOSED by default) */}
            {result.missingNotices.length > 0 && (
              <div
                role="note"
                className="overflow-hidden rounded-xl border border-amber-200/90 bg-amber-50/75 text-amber-950"
              >
                <button
                  type="button"
                  onClick={() => setNullBarExpanded((prev) => !prev)}
                  aria-expanded={nullBarExpanded}
                  className="flex min-h-[44px] w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-amber-900 transition-colors hover:bg-amber-100/50 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Info className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      {nullBarSummaryText} ·{' '}
                      <span className="font-semibold underline decoration-amber-400 underline-offset-2">
                        {nullBarExpanded
                          ? t.preview.nullBarHideDetail
                          : t.preview.nullBarViewDetail}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-amber-700 transition-transform ${
                      nullBarExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {nullBarExpanded && (
                  <div className="border-t border-amber-200/80 px-4 py-3.5 text-xs text-amber-950 space-y-2.5">
                    <p className="leading-relaxed text-amber-900">
                      {t.preview.nullWarningSummary}
                    </p>
                    <p className="leading-relaxed text-amber-900/90">
                      {t.preview.nullWarningSupplierClarification}
                    </p>
                    <ul className="space-y-2 pt-1">
                      {result.missingNotices.map((notice) => {
                        const names = notice.missingIngredients
                          .slice(0, 4)
                          .map((item) => getIngredientDisplayName(item, language));
                        const remaining = notice.missingIngredients.length - names.length;
                        const listText =
                          remaining > 0
                            ? `${names.join(', ')} (+${remaining})`
                            : names.join(', ');

                        return (
                          <li
                            key={notice.key}
                            className="flex flex-col gap-0.5 border-l-2 border-amber-300 pl-3"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-amber-950">
                                {t.nutrients[notice.key]}
                              </span>
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                                {notice.status === 'missing_all'
                                  ? `${t.common.noData} · ${t.preview.nullWarningAllMissingTag}`
                                  : `${t.preview.nullWarningPartialTag} (${notice.totalCount - notice.missingCount}/${notice.totalCount})`}
                              </span>
                            </div>
                            <span className="text-xs text-amber-800">
                              {t.preview.nullWarningMissingList}: {listText}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Subtle source footer line */}
            <p className="pt-1 text-xs text-[#616E7C]">{t.preview.sourceFooter}</p>
          </div>
        </>
      )}
    </section>
  );
}
