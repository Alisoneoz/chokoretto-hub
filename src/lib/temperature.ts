import type { Language } from '../types/database';

export type TemperatureUnit = 'C' | 'F';

export const MIN_TEMP_C = -40;
export const MAX_TEMP_C = 350;
export const MIN_TEMP_F = -40;
export const MAX_TEMP_F = 662;

/**
 * Common pastry & bakery oven presets stored in canonical Celsius.
 */
export const PASTRY_OVEN_PRESETS_C = [150, 160, 170, 175, 180, 200, 220] as const;

/**
 * Converts Celsius to Fahrenheit using the exact linear formula.
 */
export function celsiusToFahrenheit(c: number): number {
  return (c * 9) / 5 + 32;
}

/**
 * Converts Fahrenheit to Celsius using the exact linear formula.
 */
export function fahrenheitToCelsius(f: number): number {
  return ((f - 32) * 5) / 9;
}

/**
 * Validates whether a numeric Celsius value falls within safe pastry/freezer/oven bounds (-40 to 350 °C).
 */
export function isValidCelsius(c: number): boolean {
  return Number.isFinite(c) && c >= MIN_TEMP_C && c <= MAX_TEMP_C;
}

/**
 * Validates whether a numeric Fahrenheit value falls within safe bounds (-40 to 662 °F).
 */
export function isValidFahrenheit(f: number): boolean {
  return Number.isFinite(f) && f >= MIN_TEMP_F && f <= MAX_TEMP_F;
}

/**
 * Validates a temperature value in the specified unit.
 */
export function isValidTemperature(value: number, unit: TemperatureUnit): boolean {
  return unit === 'C' ? isValidCelsius(value) : isValidFahrenheit(value);
}

/**
 * Parses a user-entered temperature string (supporting comma or dot decimals).
 * Distinguishes an empty string from an unparseable value.
 */
export function parseTemperatureInput(raw: string): {
  isEmpty: boolean;
  value: number | null;
} {
  const cleaned = raw.trim().replace(',', '.');
  if (cleaned === '') {
    return { isEmpty: true, value: null };
  }
  const num = Number(cleaned);
  return {
    isEmpty: false,
    value: Number.isFinite(num) ? num : null,
  };
}

/**
 * Rounds a number to 1 decimal place for clean input sync or exact hints.
 */
export function roundToOneDecimal(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Rounds a number to 2 decimal places when storing canonical Celsius converted from Fahrenheit.
 */
export function roundCanonicalCelsius(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats a temperature rounded to the nearest whole oven degree (e.g., "177 °C" or "356 °F").
 */
export function formatWholeDegree(
  value: number,
  unit: TemperatureUnit,
  language: Language
): string {
  const rounded = Math.round(value);
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  const formatted = new Intl.NumberFormat(language === 'es' ? 'es-VE' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(safe);
  return `${formatted} °${unit}`;
}

/**
 * Formats a temperature with 1 decimal place (e.g., "176.7 °C").
 */
export function formatOneDecimalDegree(
  value: number,
  unit: TemperatureUnit,
  language: Language
): string {
  const rounded = roundToOneDecimal(value);
  const formatted = new Intl.NumberFormat(language === 'es' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rounded);
  return `${formatted} °${unit}`;
}

/**
 * Formats a converted temperature as a whole oven degree plus an exact 1-decimal hint
 * whenever the converted value is fractional (e.g., "177 °C (176.7 °C)").
 */
export function formatTemperatureWithHint(
  value: number,
  unit: TemperatureUnit,
  language: Language
): { whole: string; exactHint: string | null; combined: string; isExact: boolean } {
  const whole = formatWholeDegree(value, unit, language);
  const oneDecimal = roundToOneDecimal(value);
  const isExact = Math.abs(oneDecimal - Math.round(oneDecimal)) < 1e-9;

  if (isExact) {
    return {
      whole,
      exactHint: null,
      combined: whole,
      isExact: true,
    };
  }

  const exactHint = formatOneDecimalDegree(oneDecimal, unit, language);
  return {
    whole,
    exactHint,
    combined: `${whole} (${exactHint})`,
    isExact: false,
  };
}

/**
 * Formats a full conversion string from a source value to its counterpart unit,
 * e.g., "350 °F ≈ 177 °C (176.7 °C)" or "180 °C = 356 °F".
 */
export function formatConversionSummary(
  sourceValue: number,
  sourceUnit: TemperatureUnit,
  language: Language
): string {
  const targetUnit: TemperatureUnit = sourceUnit === 'C' ? 'F' : 'C';
  const converted =
    sourceUnit === 'C'
      ? celsiusToFahrenheit(sourceValue)
      : fahrenheitToCelsius(sourceValue);

  const sourceRounded = roundToOneDecimal(sourceValue);
  const sourceIsWhole = Math.abs(sourceRounded - Math.round(sourceRounded)) < 1e-9;
  const sourceFormatted = sourceIsWhole
    ? formatWholeDegree(sourceRounded, sourceUnit, language)
    : formatOneDecimalDegree(sourceRounded, sourceUnit, language);

  const target = formatTemperatureWithHint(converted, targetUnit, language);
  const symbol = target.isExact ? '=' : '≈';

  return `${sourceFormatted} ${symbol} ${target.combined}`;
}

/**
 * Formats a canonical Celsius temperature into primary/secondary strings ordered by
 * the user's preferred display unit (e.g., "180 °C" and "356 °F").
 */
export function formatCanonicalTemperaturePair(
  tempC: number,
  preferredUnit: TemperatureUnit,
  language: Language
): {
  primary: string;
  secondary: string;
  celsiusWhole: string;
  fahrenheitWhole: string;
  tooltip: string;
} {
  const tempF = celsiusToFahrenheit(tempC);
  const cFormatted = formatTemperatureWithHint(tempC, 'C', language);
  const fFormatted = formatTemperatureWithHint(tempF, 'F', language);

  const primary = preferredUnit === 'C' ? cFormatted.whole : fFormatted.whole;
  const secondary = preferredUnit === 'C' ? fFormatted.whole : cFormatted.whole;
  const tooltip =
    preferredUnit === 'C'
      ? `${cFormatted.combined} · ${fFormatted.combined}`
      : `${fFormatted.combined} · ${cFormatted.combined}`;

  return {
    primary,
    secondary,
    celsiusWhole: cFormatted.whole,
    fahrenheitWhole: fFormatted.whole,
    tooltip,
  };
}

/**
 * Formats a numeric value cleanly for a controlled `<input type="number">` value string.
 */
export function formatTemperatureInputString(value: number): string {
  const rounded = roundToOneDecimal(value);
  return String(rounded);
}

/**
 * Detects Postgres `42703` (undefined_column) or PostgREST `PGRST204` (column not found in schema cache)
 * errors specifically related to the optional `temp_horno_c` column before the migration is applied.
 */
export function isMissingTempColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
  const code = typeof errObj.code === 'string' ? errObj.code : '';
  const combinedText = [errObj.message, errObj.details, errObj.hint]
    .filter((part): part is string => typeof part === 'string')
    .join(' ')
    .toLowerCase();

  const mentionsColumn = combinedText.includes('temp_horno_c');
  if (!mentionsColumn) return false;

  return (
    code === '42703' ||
    code === 'PGRST204' ||
    combinedText.includes('column') ||
    combinedText.includes('schema cache')
  );
}
