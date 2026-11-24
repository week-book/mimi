export const pad2 = (n: number) => String(n).padStart(2, '0')

export function greetingFor(d: Date) {
  const h = d.getHours()
  if (h >= 5 && h < 11)
    return { title: 'Доброе утро', phrase: 'Ты уже молодец, что проснулась. Не спеши, сегодня можно мягко' }
  if (h >= 11 && h < 17)
    return { title: 'Добрый день', phrase: 'Попей водички и расправь плечики' }
  if (h >= 17 && h < 23)
    return { title: 'Добрый вечер', phrase: 'Вечер — самое время замедлиться' }
  return { title: 'Доброй ночи', phrase: 'Пора глазкам отдыхать' }
}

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
