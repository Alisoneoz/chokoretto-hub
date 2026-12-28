import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Thermometer, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import {
  celsiusToFahrenheit,
  fahrenheitToCelsius,
  formatConversionSummary,
  formatTemperatureInputString,
  formatTemperatureWithHint,
  isValidCelsius,
  isValidFahrenheit,
  parseTemperatureInput,
  type TemperatureUnit,
} from '../lib/temperature';

interface TemperatureConverterPopoverProps {
  variant?: 'light' | 'dark';
  placement?: 'bottom-right' | 'top-left';
}

const COMPACT_PRESETS_C = [160, 170, 180, 200, 220] as const;
const COMPACT_PRESETS_F = [325, 350, 375, 400, 425] as const;

/**
 * Minimal, calm global navbar popover for instant bidirectional oven temperature conversion (°C <-> °F).
 * Shows synchronized inputs, a single compact row of 5 pastry presets, fractional hint only when needed,
 * and the independent °C | °F preferred display toggle in a quiet footer line.
 */
export function TemperatureConverterPopover({
  variant = 'light',
  placement = 'bottom-right',
}: TemperatureConverterPopoverProps) {
  const { language, t } = useLanguage();
  const { unit: preferredUnit, setUnit: setPreferredUnit } = useTemperatureUnit();

  const [isOpen, setIsOpen] = useState(false);
  const [celsiusInput, setCelsiusInput] = useState('180');
  const [fahrenheitInput, setFahrenheitInput] = useState('356');
  const [lastEdited, setLastEdited] = useState<TemperatureUnit>('C');

  const containerRef = useRef<HTMLDivElement>(null);

  // Close on click outside or Escape key
  useEffect(() => {
    if (!isOpen) return;

    function handleMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  function handleCelsiusChange(raw: string) {
    setCelsiusInput(raw);
    setLastEdited('C');

    const parsed = parseTemperatureInput(raw);
    if (parsed.isEmpty || parsed.value === null) {
      setFahrenheitInput('');
      return;
    }

    const convertedF = celsiusToFahrenheit(parsed.value);
    setFahrenheitInput(formatTemperatureInputString(convertedF));
  }

  function handleFahrenheitChange(raw: string) {
    setFahrenheitInput(raw);
    setLastEdited('F');

    const parsed = parseTemperatureInput(raw);
    if (parsed.isEmpty || parsed.value === null) {
      setCelsiusInput('');
      return;
    }

    const convertedC = fahrenheitToCelsius(parsed.value);
    setCelsiusInput(formatTemperatureInputString(convertedC));
  }

  function handleSelectPreset(value: number, unit: TemperatureUnit) {
    setLastEdited(unit);
    if (unit === 'C') {
      setCelsiusInput(String(value));
      setFahrenheitInput(formatTemperatureInputString(celsiusToFahrenheit(value)));
    } else {
      setFahrenheitInput(String(value));
      setCelsiusInput(formatTemperatureInputString(fahrenheitToCelsius(value)));
    }
  }

  // Compute validation state and show an inline hint ONLY when invalid or conversion is fractional
  const conversionState = useMemo(() => {
    const activeRaw = lastEdited === 'C' ? celsiusInput : fahrenheitInput;
    const parsed = parseTemperatureInput(activeRaw);

    if (parsed.isEmpty) {
      return {
        hasError: false,
        fractionalHint: null as string | null,
        activeC: null as number | null,
        activeF: null as number | null,
      };
    }

    if (parsed.value === null) {
      return {
        hasError: true,
        fractionalHint: null as string | null,
        activeC: null as number | null,
        activeF: null as number | null,
      };
    }

    const valid =
      lastEdited === 'C'
        ? isValidCelsius(parsed.value)
        : isValidFahrenheit(parsed.value);

    if (!valid) {
      return {
        hasError: true,
        fractionalHint: null as string | null,
        activeC: null as number | null,
        activeF: null as number | null,
      };
    }

    const activeC =
      lastEdited === 'C' ? parsed.value : fahrenheitToCelsius(parsed.value);
    const activeF =
      lastEdited === 'F' ? parsed.value : celsiusToFahrenheit(parsed.value);

    const targetUnit: TemperatureUnit = lastEdited === 'C' ? 'F' : 'C';
    const convertedVal = lastEdited === 'C' ? activeF : activeC;
    const targetInfo = formatTemperatureWithHint(convertedVal, targetUnit, language);

    return {
      hasError: false,
      fractionalHint: targetInfo.isExact
        ? null
        : formatConversionSummary(parsed.value, lastEdited, language),
      activeC,
      activeF,
    };
  }, [celsiusInput, fahrenheitInput, lastEdited, language]);

  const triggerClass =
    variant === 'dark'
      ? 'border-white/15 bg-white/10 text-white hover:bg-white/20'
      : 'border-[#DCE5DF] bg-[#F3F5F1] text-[#1B4332] hover:border-[#2D6A4F]/50 hover:bg-[#E7F0EA]';

  // Downward & right-aligned on desktop (`sm:absolute sm:top-full sm:right-0 sm:mt-2`);
  // viewport-bounded sheet just below the top bar on narrow mobile screens to avoid edge clipping.
  const panelPositionClass =
    placement === 'top-left'
      ? 'fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:bottom-full sm:left-0 sm:mb-2 sm:origin-bottom-left'
      : 'fixed inset-x-3 top-16 sm:inset-x-auto sm:absolute sm:top-full sm:right-0 sm:mt-2 sm:origin-top-right';

  const activePresets = preferredUnit === 'C' ? COMPACT_PRESETS_C : COMPACT_PRESETS_F;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={t.temperature.triggerTooltip}
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${triggerClass}`}
      >
        <Thermometer className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
        <span>{t.temperature.triggerLabel}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t.temperature.popoverTitle}
          className={`z-50 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[#DCE5DF] bg-white p-4 text-[#1F2933] shadow-xl sm:w-76 space-y-4 ${panelPositionClass}`}
        >
          {/* Minimal 1-line Header */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1F2933]">
              {t.temperature.popoverTitle}
            </h3>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={t.common.close}
              className="rounded-lg p-1 text-[#7B8794] transition-colors hover:bg-[#F3F5F1] hover:text-[#1F2933] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Synchronized °C <-> °F inputs */}
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div>
                <label
                  htmlFor="popover-temp-c"
                  className="block text-xs font-medium text-[#52606D]"
                >
                  Celsius
                </label>
                <div className="relative mt-1">
                  <input
                    id="popover-temp-c"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={celsiusInput}
                    onChange={(e) => handleCelsiusChange(e.target.value)}
                    placeholder="180"
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F7F8F5] py-2 pl-3 pr-8 font-mono text-sm font-semibold tabular-nums text-[#1F2933] focus:bg-white focus:outline-none focus:ring-2 ${
                      conversionState.hasError
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#616E7C]">
                    °C
                  </span>
                </div>
              </div>

              <div className="pb-3 text-[#2D6A4F]" aria-hidden="true">
                <ArrowLeftRight className="h-4 w-4" />
              </div>

              <div>
                <label
                  htmlFor="popover-temp-f"
                  className="block text-xs font-medium text-[#52606D]"
                >
                  Fahrenheit
                </label>
                <div className="relative mt-1">
                  <input
                    id="popover-temp-f"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={fahrenheitInput}
                    onChange={(e) => handleFahrenheitChange(e.target.value)}
                    placeholder="356"
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F7F8F5] py-2 pl-3 pr-8 font-mono text-sm font-semibold tabular-nums text-[#1F2933] focus:bg-white focus:outline-none focus:ring-2 ${
                      conversionState.hasError
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-[#D6DFD8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/20'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#616E7C]">
                    °F
                  </span>
                </div>
              </div>
            </div>

            {/* Only render feedback when there is a range error OR fractional approximation */}
            {conversionState.hasError ? (
              <p role="alert" className="text-xs font-medium leading-snug text-rose-600">
                {t.temperature.rangeValidationError}
              </p>
            ) : (
              conversionState.fractionalHint && (
                <p className="font-mono text-xs font-medium tabular-nums text-[#2D6A4F]">
                  {conversionState.fractionalHint}
                </p>
              )
            )}
          </div>

          {/* Single compact row of 5 pastry presets */}
          <div className="grid grid-cols-5 gap-1.5">
            {activePresets.map((preset) => {
              const currentValue =
                preferredUnit === 'C'
                  ? conversionState.activeC
                  : conversionState.activeF;
              const isSelected =
                currentValue !== null && Math.abs(currentValue - preset) < 0.05;

              return (
                <button
                  key={`${preferredUnit}-${preset}`}
                  type="button"
                  onClick={() => handleSelectPreset(preset, preferredUnit)}
                  className={`min-h-[34px] rounded-full border px-1.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#1B4332] bg-[#1B4332] text-white'
                      : 'border-[#E3E8E2] bg-[#F7F8F5] text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E7F0EA]'
                  }`}
                >
                  {preset}°
                </button>
              );
            })}
          </div>

          {/* Quiet footer line: independent preferred display unit (°C | °F) */}
          <div className="flex items-center justify-between border-t border-[#EDF1EC] pt-3">
            <span className="text-xs font-medium text-[#52606D]">
              {t.temperature.preferredUnitLabel}
            </span>
            <div
              role="group"
              aria-label={t.temperature.preferredUnitLabel}
              className="inline-flex items-center rounded-full border border-[#DCE5DF] bg-[#F3F5F1] p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                onClick={() => setPreferredUnit('C')}
                aria-pressed={preferredUnit === 'C'}
                className={`rounded-full px-3 py-1 transition-all cursor-pointer ${
                  preferredUnit === 'C'
                    ? 'bg-[#1B4332] text-white shadow-xs'
                    : 'text-[#52606D] hover:text-[#1B4332]'
                }`}
              >
                °C
              </button>
              <button
                type="button"
                onClick={() => setPreferredUnit('F')}
                aria-pressed={preferredUnit === 'F'}
                className={`rounded-full px-3 py-1 transition-all cursor-pointer ${
                  preferredUnit === 'F'
                    ? 'bg-[#1B4332] text-white shadow-xs'
                    : 'text-[#52606D] hover:text-[#1B4332]'
                }`}
              >
                °F
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
