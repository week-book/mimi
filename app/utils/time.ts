import { dayPartFor } from './dayPart'
import type { DayPart } from './dayPart'

export const pad2 = (n: number) => String(n).padStart(2, '0')

const GREETINGS: Record<DayPart, { title: string; phrase: string }> = {
  morning: { title: 'Доброе утро', phrase: 'Ты уже молодец, что проснулась. Не спеши, сегодня можно мягко' },
  day: { title: 'Добрый день', phrase: 'Попей водички и расправь плечики' },
  evening: { title: 'Добрый вечер', phrase: 'Вечер — самое время замедлиться' },
  night: { title: 'Доброй ночи', phrase: 'Пора глазкам отдыхать' },
}

export const greetingFor = (d: Date) => ({ ...GREETINGS[dayPartFor(d)] })

export const formatDate = (d: Date) =>
  d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })

const cache = new Map<string, Intl.DateTimeFormat>()

/** Время в часовом поясе, например «14:05» */
export function timeIn(d: Date, tz: string) {
  let f = cache.get(tz)
  if (!f)
    cache.set(tz, (f = new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })))
  return f.format(d)
}
