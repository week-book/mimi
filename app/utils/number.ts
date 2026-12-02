/**
 * Целое число в границах [min, max]. Дробное округляется, а всё, что не конечное число
 * (строка, null, NaN, Infinity), заменяется на `fallback`: так читаются данные из localStorage.
 */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback
}
