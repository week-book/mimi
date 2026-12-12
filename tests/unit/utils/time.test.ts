import { formatBreathed } from '~/utils/time'
import { describe, expect, it } from 'vitest'
import { formatDate, greetingFor, pad2, timeIn } from '../../../app/utils/time'

const at = (h: number, m = 0) => new Date(2026, 5, 15, h, m)

describe('pad2', () => {
  it.each([
    [0, '00'],
    [7, '07'],
    [10, '10'],
    [59, '59'],
    [100, '100'],
  ])('%i → «%s»', (n, text) => {
    expect(pad2(n)).toBe(text)
  })
})

describe('greetingFor', () => {
  it.each([
    [0, 0, 'Доброй ночи'],
    [4, 59, 'Доброй ночи'],
    [5, 0, 'Доброе утро'],
    [10, 59, 'Доброе утро'],
    [11, 0, 'Добрый день'],
    [16, 59, 'Добрый день'],
    [17, 0, 'Добрый вечер'],
    [22, 59, 'Добрый вечер'],
    [23, 0, 'Доброй ночи'],
    [23, 59, 'Доброй ночи'],
  ] as const)('%i:%i → %s', (h, m, title) => {
    expect(greetingFor(at(h, m)).title).toBe(title)
  })

  it('у каждого приветствия есть непустая фраза', () => {
    for (const h of [2, 8, 13, 19]) expect(greetingFor(at(h)).phrase.length).toBeGreaterThan(0)
  })
})

describe('timeIn', () => {
  it('Токио летом и зимой: без перехода, UTC+9', () => {
    expect(timeIn(new Date('2026-06-15T12:00:00Z'), 'Asia/Tokyo')).toBe('21:00')
    expect(timeIn(new Date('2026-01-15T12:00:00Z'), 'Asia/Tokyo')).toBe('21:00')
  })

  it('Прага: летом UTC+2, зимой UTC+1', () => {
    expect(timeIn(new Date('2026-06-15T12:00:00Z'), 'Europe/Prague')).toBe('14:00')
    expect(timeIn(new Date('2026-01-15T12:00:00Z'), 'Europe/Prague')).toBe('13:00')
  })

  it('полночь выводится как 00:00, а не 24:00', () => {
    expect(timeIn(new Date('2026-06-15T22:00:00Z'), 'Europe/Prague')).toBe('00:00')
  })

  it('минуты и повторный вызов с тем же поясом (кэш форматтера)', () => {
    const d = new Date('2026-06-15T12:05:00Z')
    expect(timeIn(d, 'Asia/Tokyo')).toBe('21:05')
    expect(timeIn(d, 'Asia/Tokyo')).toBe('21:05')
    expect(timeIn(d, 'Europe/Prague')).toBe('14:05')
  })

  it('не зависит от пояса, в котором идут тесты', () => {
    const d = new Date('2026-06-15T12:00:00Z')
    expect(timeIn(d, 'America/New_York')).toBe('08:00')
  })
})

describe('formatDate', () => {
  it('день недели, число и месяц по-русски', () => {
    expect(formatDate(at(12))).toBe('понедельник, 15 июня')
  })
})

describe('formatBreathed', () => {
  it('округляет до 10 с и не показывает ноль', () => {
    expect([0, 34_000, 300_000, 304_000, 198_000].map(formatBreathed)).toEqual(['10 с', '30 с', '5 мин', '5 мин', '3 мин 20 с'])
  })
})
