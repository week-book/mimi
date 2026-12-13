import { dayPartFor } from './dayPart'
import type { DayPart } from './dayPart'

export const pad2 = (n: number) => String(n).padStart(2, '0')

const GREETINGS: Record<DayPart, { title: string; phrase: string }> = {
  morning: { title: 'Доброе утро', phrase: 'Доброе утро! Не спеши, сегодня можно мягко' },
  day: { title: 'Добрый день', phrase: 'Попей водички и расправь плечики' },
  evening: { title: 'Добрый вечер', phrase: 'Вечер — самое время замедлиться' },
  night: { title: 'Доброй ночи', phrase: 'Пора глазкам отдыхать' },
}

export const greetingFor = (d: Date) => ({ ...GREETINGS[dayPartFor(d)] })

export const formatDate = (d: Date) =>
  d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })

/** Часы и метка раздельно: на крупных циферблатах «AM»/«PM» пишется меньше */
export function clockParts(hour: number, minute: number, hour12: boolean) {
  return hour12
    ? { time: `${hour % 12 || 12}:${pad2(minute)}`, period: hour < 12 ? 'AM' : 'PM' }
    : { time: `${pad2(hour)}:${pad2(minute)}`, period: '' }
}

/** Время одной строкой: «07:30» или «7:30 AM» */
export function formatClock(hour: number, minute: number, hour12: boolean) {
  const { time, period } = clockParts(hour, minute, hour12)
  return period ? `${time} ${period}` : time
}

const cache = new Map<string, Intl.DateTimeFormat>()

/** Сколько дышали, с точностью до 10 с: «5 мин», «3 мин 20 с», «40 с». Меньше 10 с не показываем */
export function formatBreathed(ms: number) {
  const total = Math.max(10, Math.round(ms / 10_000) * 10)
  const m = Math.floor(total / 60)
  const s = total % 60
  return [m && `${m} мин`, s && `${s} с`].filter(Boolean).join(' ')
}

/** Дата и часы в часовом поясе. Всегда 0..23: это числа для расчётов, а не текст для экрана */
export function wallClock(d: Date, tz: string) {
  let f = cache.get(tz)
  if (!f)
    cache.set(
      tz,
      (f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hourCycle: 'h23',
      })),
    )
  const parts = f.formatToParts(d)
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value)
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') }
}

/** Время в часовом поясе, например «14:05» или «2:05 PM» */
export function timeIn(d: Date, tz: string, hour12 = false) {
  const { hour, minute } = wallClock(d, tz)
  return formatClock(hour, minute, hour12)
}

/** Смещение пояса сейчас (с учётом летнего времени): «UTC+1», «UTC−5», «UTC+5:30» */
export function utcOffset(d: Date, tz: string) {
  const w = wallClock(d, tz)
  const local = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute)
  const total = Math.round((local - Math.floor(d.getTime() / 60_000) * 60_000) / 60_000)
  const abs = Math.abs(total)
  const minutes = abs % 60 ? `:${pad2(abs % 60)}` : ''
  return `UTC${total < 0 ? '−' : '+'}${Math.floor(abs / 60)}${minutes}`
}
