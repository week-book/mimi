export type DayPart = 'morning' | 'day' | 'evening' | 'night'

// Границы по местным часам: утро 5–11, день 11–17, вечер 17–23, ночь 23–5.
// Приветствие на «Часах» и настроение Мими берут их отсюда, чтобы они не расходились.
const MORNING_FROM = 5
const DAY_FROM = 11
const EVENING_FROM = 17
const NIGHT_FROM = 23

export function dayPartFor(d: Date): DayPart {
  const h = d.getHours()
  if (h >= MORNING_FROM && h < DAY_FROM) return 'morning'
  if (h >= DAY_FROM && h < EVENING_FROM) return 'day'
  if (h >= EVENING_FROM && h < NIGHT_FROM) return 'evening'
  return 'night'
}
