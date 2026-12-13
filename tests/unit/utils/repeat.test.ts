import { describe, expect, it } from 'vitest'
import { describeRepeat, formatUntil, presetFor, ringsAt, ringsIn } from '~/utils/alarms'
import { greetingFor } from '~/utils/time'

// воскресенье 22 ноября 2026, 07:42 — тот же момент, что в макете
const now = new Date(2026, 10, 22, 7, 42)
const after = (ms: number) => new Date(now.getTime() + ms)
const MIN = 60_000

describe('formatUntil', () => {
  it.each([
    [1, 'меньше минуты'],
    [MIN - 1, 'меньше минуты'],
    [MIN, 'через 1 мин'],
    [MIN + 1, 'через 2 мин'],
    [12 * MIN, 'через 12 мин'],
    [60 * MIN, 'через 1 ч'],
    [(8 * 60 + 12) * MIN, 'через 8 ч 12 мин'],
    [24 * 60 * MIN, 'через 1 д'],
    [(2 * 24 + 3) * 60 * MIN + 5 * MIN, 'через 2 д 3 ч'],
  ])('%i мс → %s', (ms, text) => expect(formatUntil(after(ms), now)).toBe(text))

  it('через полночь', () => {
    expect(formatUntil(new Date(2026, 10, 23, 0, 10), new Date(2026, 10, 22, 23, 50))).toBe('через 20 мин')
  })

  it('смена времени: считается по настоящим минутам, а не по цифрам на часах', () => {
    // в Европе, США и Новой Зеландии в эти сутки часы переводят; в Токио нет
    for (const [m, d] of [[2, 8], [2, 29], [8, 27], [9, 25], [10, 1], [3, 5]] as const) {
      const from = new Date(2026, m, d - 1, 12, 0)
      const to = new Date(2026, m, d, 12, 0)
      const hours = (to.getTime() - from.getTime()) / 3_600_000
      const expected = hours === 24 ? 'через 1 д' : hours > 24 ? `через 1 д ${hours - 24} ч` : `через ${hours} ч`
      expect(formatUntil(to, from)).toBe(expected)
    }
  })

  it('фраза «Прозвенит…» остаётся грамотной меньше чем за минуту', () => {
    expect(ringsIn(after(5 * MIN), now)).toBe('Прозвенит через 5 мин')
    expect(ringsIn(after(1000), now)).toBe('Прозвенит меньше чем через минуту')
  })
})

describe('подписи повтора', () => {
  it('в редакторе', () => {
    expect(ringsAt(new Date(2026, 10, 22, 9, 0), now)).toBe('Прозвенит сегодня в 09:00')
    expect(ringsAt(new Date(2026, 10, 23, 7, 30), now)).toBe('Прозвенит завтра в 07:30')
    expect(ringsAt(new Date(2026, 10, 24, 7, 30), now, true)).toBe('Прозвенит во вторник в 7:30 AM')
    expect(ringsAt(new Date(2026, 10, 29, 7, 30), now)).toBe('Прозвенит через неделю в 07:30')
  })

  it('на карточке', () => {
    const a = { hour: 9, minute: 0, days: [] as number[], enabled: true }
    expect(describeRepeat(a, now)).toBe('Один раз · Сегодня')
    expect(describeRepeat({ ...a, hour: 7 }, now)).toBe('Один раз · Завтра')
    expect(describeRepeat({ ...a, days: [1, 3, 5] }, now)).toBe('Пн Ср Пт')
    expect(describeRepeat({ ...a, days: [1, 3, 5], enabled: false }, now)).toBe('Пн Ср Пт · Выключен')
  })

  it.each([
    [[], 'once'],
    [[1, 2, 3, 4, 5], 'weekdays'],
    [[7, 6], 'weekend'],
    [[1, 2, 3, 4, 5, 6, 7], 'custom'],
    [[1], 'custom'],
  ])('дни %j → %s', (days, preset) => expect(presetFor(days)).toBe(preset))
})

describe('нейтральные тексты', () => {
  it('утренняя реплика без родовых форм', () => {
    expect(greetingFor(now).phrase).toBe('Доброе утро! Не спеши, сегодня можно мягко')
  })
})
