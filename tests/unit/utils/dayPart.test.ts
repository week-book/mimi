import { describe, expect, it } from 'vitest'
import { dayPartFor } from '../../../app/utils/dayPart'
import { moodFor } from '../../../app/utils/mood'
import { greetingFor } from '../../../app/utils/time'

const at = (h: number, m = 0, s = 0) => new Date(2026, 2, 10, h, m, s)

describe('dayPartFor', () => {
  it.each([
    [0, 0, 'night'],
    [4, 59, 'night'],
    [5, 0, 'morning'],
    [10, 59, 'morning'],
    [11, 0, 'day'],
    [16, 59, 'day'],
    [17, 0, 'evening'],
    [22, 59, 'evening'],
    [23, 0, 'night'],
    [23, 59, 'night'],
  ] as const)('%i:%i → %s', (h, m, part) => {
    expect(dayPartFor(at(h, m))).toBe(part)
  })

  it('граница включается в новую часть суток, а секунды ничего не меняют', () => {
    expect(dayPartFor(at(4, 59, 59))).toBe('night')
    expect(dayPartFor(at(5, 0, 0))).toBe('morning')
    expect(dayPartFor(at(10, 59, 59))).toBe('morning')
  })

  it('все 24 часа попадают ровно в одну из четырёх частей: 6 + 6 + 6 + 6 часов, ночь делится через полночь', () => {
    const counts: Record<string, number> = {}
    for (let h = 0; h < 24; h++) counts[dayPartFor(at(h))] = (counts[dayPartFor(at(h))] ?? 0) + 1
    expect(counts).toEqual({ night: 6, morning: 6, day: 6, evening: 6 })
  })
})

// Приветствие и настроение Мими берут границы из одного места: в любую минуту суток они согласованы.
describe('приветствие и настроение согласованы', () => {
  const TITLE_BY_PART = {
    morning: 'Доброе утро',
    day: 'Добрый день',
    evening: 'Добрый вечер',
    night: 'Доброй ночи',
  } as const
  const MOOD_BY_PART = { morning: 'sleepy', day: 'lively', evening: 'yawny', night: 'asleep' } as const

  it('на каждой минуте суток', () => {
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 1, 30, 59]) {
        const d = at(h, m)
        const part = dayPartFor(d)
        expect(greetingFor(d).title, `${h}:${m} приветствие`).toBe(TITLE_BY_PART[part])
        expect(moodFor(d), `${h}:${m} настроение`).toBe(MOOD_BY_PART[part])
      }
    }
  })
})
