import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, RotateCcw, Thermometer, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import {
  PASTRY_OVEN_PRESETS_C,
  celsiusToFahrenheit,
  fahrenheitToCelsius,
  formatConversionSummary,
  formatTemperatureInputString,
  formatWholeDegree,
  isValidCelsius,
  isValidFahrenheit,
  parseTemperatureInput,
  type TemperatureUnit,
} from '../lib/temperature';

interface TemperatureConverterPopoverProps {
  variant?: 'light' | 'dark';
  placement?: 'bottom-right' | 'top-left';
}

/**
 * Global navbar popover for instant bidirectional oven temperature conversion (°C <-> °F).
 * Includes synchronized inputs, common pastry presets, range validation, and independent
 * °C | °F display preference persisted to localStorage.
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

  function handleSelectPreset(presetC: number) {
    setLastEdited('C');
    setCelsiusInput(String(presetC));
    setFahrenheitInput(formatTemperatureInputString(celsiusToFahrenheit(presetC)));
  }

  function handleClear() {
    setCelsiusInput('');
    setFahrenheitInput('');
  }

  // Compute live validation & exact fractional hint summary
  const conversionState = useMemo(() => {
    const activeRaw = lastEdited === 'C' ? celsiusInput : fahrenheitInput;
    const parsed = parseTemperatureInput(activeRaw);

    if (parsed.isEmpty) {
      return { hasError: false, summary: null as string | null, activePresetC: null as number | null };
    }

    if (parsed.value === null) {
      return { hasError: true, summary: null as string | null, activePresetC: null as number | null };
    }

    const valid =
      lastEdited === 'C'
        ? isValidCelsius(parsed.value)
        : isValidFahrenheit(parsed.value);

    if (!valid) {
      return { hasError: true, summary: null as string | null, activePresetC: null as number | null };
    }

    const activeC =
      lastEdited === 'C' ? parsed.value : fahrenheitToCelsius(parsed.value);
    const matchingPreset =
      PASTRY_OVEN_PRESETS_C.find((preset) => Math.abs(preset - activeC) < 0.05) ?? null;

    return {
      hasError: false,
      summary: formatConversionSummary(parsed.value, lastEdited, language),
      activePresetC: matchingPreset,
    };
  }, [celsiusInput, fahrenheitInput, lastEdited, language]);

  const triggerClass =
    variant === 'dark'
      ? 'border-white/15 bg-white/10 text-white hover:bg-white/20'
      : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#1B4332] hover:bg-[#E9F2ED]';

  const panelPositionClass =
    placement === 'top-left'
      ? 'bottom-full left-0 mb-2 origin-bottom-left'
      : 'top-full right-0 mt-2 origin-top-right';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={t.temperature.triggerTooltip}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${triggerClass}`}
      >
        <Thermometer className="h-3.5 w-3.5 shrink-0" />
        <span>{t.temperature.triggerLabel}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t.temperature.popoverTitle}
          className={`absolute z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[#DCE5DF] bg-white p-4 text-[#1F2933] shadow-xl sm:w-80 ${panelPositionClass}`}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 border-b border-[#EDF2EE] pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E9F2ED] text-[#1B4332]">
                <Thermometer className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1F2933]">
                  {t.temperature.popoverTitle}
                </h3>
                <p className="text-[11px] text-[#616E7C]">
                  {t.temperature.popoverSubtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={t.common.close}
              className="rounded-lg p-1 text-[#7B8794] hover:bg-[#F7F9F7] hover:text-[#1F2933] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Synchronized °C <-> °F inputs */}
          <div className="mt-3.5 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <label
                htmlFor="popover-temp-c"
                className="block text-[11px] font-semibold text-[#52606D]"
              >
                {t.temperature.celsiusLabel}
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
                  className="w-full rounded-xl border border-[#D4DFD8] bg-[#F7F9F7] py-2 pl-2.5 pr-7 font-mono text-sm font-semibold text-[#1F2933] focus:border-[#2D6A4F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-medium text-[#616E7C]">
                  °C
                </span>
              </div>
            </div>

            <div className="pb-2.5 text-[#2D6A4F]" aria-hidden="true">
              <ArrowLeftRight className="h-4 w-4" />
            </div>

            <div>
              <label
                htmlFor="popover-temp-f"
                className="block text-[11px] font-semibold text-[#52606D]"
              >
                {t.temperature.fahrenheitLabel}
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
                  className="w-full rounded-xl border border-[#D4DFD8] bg-[#F7F9F7] py-2 pl-2.5 pr-7 font-mono text-sm font-semibold text-[#1F2933] focus:border-[#2D6A4F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-medium text-[#616E7C]">
                  °F
                </span>
              </div>
            </div>
          </div>

          {/* Live rounded + exact hint OR validation error */}
          <div className="mt-2.5 min-h-[28px] flex items-center justify-between gap-2">
            {conversionState.hasError ? (
              <p role="alert" className="text-[11px] font-medium text-red-600 leading-snug">
                {t.temperature.rangeValidationError}
              </p>
            ) : conversionState.summary ? (
              <p className="rounded-lg bg-[#E9F2ED] px-2.5 py-1 font-mono text-xs font-semibold text-[#1B4332]">
                {conversionState.summary}
              </p>
            ) : (
              <span className="text-[11px] text-[#829AB1]">—</span>
            )}

            {(celsiusInput !== '' || fahrenheitInput !== '') && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#616E7C] hover:bg-[#F7F9F7] hover:text-[#1F2933] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t.temperature.clearButton}</span>
              </button>
            )}
          </div>

          {/* Common pastry oven preset chips */}
          <div className="mt-3.5 border-t border-[#EDF2EE] pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52606D]">
              {t.temperature.presetsHeading}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PASTRY_OVEN_PRESETS_C.map((presetC) => {
                const isSelected = conversionState.activePresetC === presetC;
                const presetF = formatWholeDegree(
                  celsiusToFahrenheit(presetC),
                  'F',
                  language
                );
                return (
                  <button
                    key={presetC}
                    type="button"
                    onClick={() => handleSelectPreset(presetC)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#1F2933] hover:border-[#2D6A4F] hover:bg-[#E9F2ED]'
                    }`}
                  >
                    <span className="font-mono font-semibold">{presetC}°C</span>
                    <span className={isSelected ? 'text-[#B7E4C7]' : 'text-[#616E7C]'}>
                      {' '}
                      · {presetF}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Independent preferred display unit toggle (°C | °F) */}
          <div className="mt-3.5 flex items-center justify-between border-t border-[#EDF2EE] pt-3">
            <span className="text-xs font-medium text-[#52606D]">
              {t.temperature.preferredUnitLabel}
            </span>
            <div
              role="group"
              aria-label={t.temperature.preferredUnitLabel}
              className="inline-flex items-center rounded-full border border-[#DCE5DF] bg-[#F7F9F7] p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                onClick={() => setPreferredUnit('C')}
                aria-pressed={preferredUnit === 'C'}
                className={`rounded-full px-2.5 py-0.5 transition-all cursor-pointer ${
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
                className={`rounded-full px-2.5 py-0.5 transition-all cursor-pointer ${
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
