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
  const dayDiff = Math.round((startOfDay(at) - startOfDay(now)) / 86_400_000)
  const time = formatClock(at.getHours(), at.getMinutes(), hour12)
  if (dayDiff === 0) return `Сегодня, ${time}`
  if (dayDiff === 1) return `Завтра, ${time}`
  const day = WEEK_DAYS.find((d) => d.iso === isoWeekday(at))!
  return `${day.short}, ${time}`
}
