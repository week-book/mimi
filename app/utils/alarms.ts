import type { Alarm } from '~/types'
import { formatClock } from './time'

export const DEFAULT_ALARM_LABEL = 'Будильник'
export const SNOOZE_OPTIONS = [5, 10, 15] as const

// Порядок как в макете: Пн … Вс (ISO-номера 1…7)
export const WEEK_DAYS = [
  { iso: 1, short: 'Пн', full: 'понедельник' },
  { iso: 2, short: 'Вт', full: 'вторник' },
  { iso: 3, short: 'Ср', full: 'среда' },
  { iso: 4, short: 'Чт', full: 'четверг' },
  { iso: 5, short: 'Пт', full: 'пятница' },
  { iso: 6, short: 'Сб', full: 'суббота' },
  { iso: 7, short: 'Вс', full: 'воскресенье' },
] as const

/** День недели по ISO: понедельник = 1, воскресенье = 7 */
export const isoWeekday = (d: Date) => ((d.getDay() + 6) % 7) + 1

export const alarmTime = (a: Pick<Alarm, 'hour' | 'minute'>, hour12 = false) => formatClock(a.hour, a.minute, hour12)

/** «Пн Вт Ср Чт Пт», «Сб Вс», «Каждый день», «Один раз» */
export function describeDays(days: number[]): string {
  if (days.length === 0) return 'Один раз'
  if (days.length === 7) return 'Каждый день'
  return WEEK_DAYS.filter((d) => days.includes(d.iso))
    .map((d) => d.short)
    .join(' ')
}

/**
 * Ближайшее срабатывание строго после `from`.
 * Тот же алгоритм написан в Java (AlarmStore.nextTrigger): если меняешь здесь, поменяй и там.
 */
export function nextOccurrence(a: Pick<Alarm, 'hour' | 'minute' | 'days'>, from: Date): Date | null {
  for (let i = 0; i < 8; i++) {
    const t = new Date(from)
    t.setDate(t.getDate() + i)
    t.setHours(a.hour, a.minute, 0, 0)
    if (t.getTime() <= from.getTime()) continue
    if (a.days.length === 0 || a.days.includes(isoWeekday(t))) return t
  }
  return null
}

/** Самый ближайший из включённых будильников */
export function findNext(alarms: Alarm[], from: Date): { alarm: Alarm; at: Date } | null {
  let best: { alarm: Alarm; at: Date } | null = null
  for (const alarm of alarms) {
    if (!alarm.enabled) continue
    const at = nextOccurrence(alarm, from)
    if (at && (!best || at < best.at)) best = { alarm, at }
  }
  return best
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** «Сегодня, 07:30», «Завтра, 07:30», «Пн, 07:30» */
export function formatWhen(at: Date, now: Date, hour12 = false): string {
  const dayDiff = daysBetween(now, at)
  const time = formatClock(at.getHours(), at.getMinutes(), hour12)
  if (dayDiff === 0) return `Сегодня, ${time}`
  if (dayDiff === 1) return `Завтра, ${time}`
  const day = WEEK_DAYS.find((d) => d.iso === isoWeekday(at))!
  return `${day.short}, ${time}`
}

const MINUTE = 60_000

/**
 * «Через сколько»: «через 8 ч 12 мин», «через 12 мин», «меньше минуты», от суток «через 2 д 3 ч».
 * Минуты округляются вверх, чтобы совпадать с часами на экране (в 07:42:30 они ещё показывают 07:42).
 * Разница считается по настоящему времени, поэтому переход на летнее время учтён.
 */
export function formatUntil(at: Date, now: Date): string {
  const ms = at.getTime() - now.getTime()
  if (ms < MINUTE) return 'меньше минуты'
  const total = Math.ceil(ms / MINUTE)
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  // от суток минуты уже не важны
  const parts = days ? [[days, 'д'], [hours, 'ч']] : [[hours, 'ч'], [total % 60, 'мин']]
  return `через ${parts.filter(([n]) => n).map((p) => p.join(' ')).join(' ')}`
}

/** «Прозвенит через 8 ч 12 мин» */
export function ringsIn(at: Date, now: Date): string {
  const until = formatUntil(at, now)
  return until === 'меньше минуты' ? 'Прозвенит меньше чем через минуту' : `Прозвенит ${until}`
}

const ON_WEEKDAY = ['в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу', 'в воскресенье']

const daysBetween = (from: Date, to: Date) => Math.round((startOfDay(to) - startOfDay(from)) / 86_400_000)

/** Подпись под повтором в редакторе: «Прозвенит завтра в 07:30» */
export function ringsAt(at: Date, now: Date, hour12 = false): string {
  const diff = daysBetween(now, at)
  const day = diff === 0 ? 'сегодня' : diff === 1 ? 'завтра' : diff >= 7 ? 'через неделю' : ON_WEEKDAY[isoWeekday(at) - 1]!
  return `Прозвенит ${day} в ${formatClock(at.getHours(), at.getMinutes(), hour12)}`
}

/** Подпись повтора на карточке: «Один раз · Завтра», «Пн Вт Ср», «Пн Ср Пт · Выключен» */
export function describeRepeat(a: Pick<Alarm, 'hour' | 'minute' | 'days' | 'enabled'>, now: Date | null): string {
  const days = describeDays(a.days)
  if (!a.enabled) return `${days} · Выключен`
  if (a.days.length || !now) return days
  const at = nextOccurrence(a, now)!
  return `${days} · ${daysBetween(now, at) === 0 ? 'Сегодня' : 'Завтра'}`
}

export type RepeatPreset = 'once' | 'weekdays' | 'weekend' | 'custom'

export const REPEAT_PRESETS: { value: RepeatPreset; label: string }[] = [
  { value: 'once', label: 'Один раз' },
  { value: 'weekdays', label: 'Будни' },
  { value: 'weekend', label: 'Выходные' },
  { value: 'custom', label: 'Свои' },
]

/** Дни, которые выбирает пресет. У «Свои» своего набора нет. */
export const PRESET_DAYS: Record<Exclude<RepeatPreset, 'custom'>, readonly number[]> = {
  once: [],
  weekdays: [1, 2, 3, 4, 5],
  weekend: [6, 7],
}

/** Какому пресету отвечает набор дней. Все семь дней — это «Свои». */
export function presetFor(days: number[]): RepeatPreset {
  const key = [...days].sort((a, b) => a - b).join()
  const found = (['once', 'weekdays', 'weekend'] as const).find((p) => PRESET_DAYS[p].join() === key)
  return found ?? 'custom'
}
