import { describe, expect, it } from 'vitest'
import vectors from '../../vectors/next-occurrence.json'

// pad2 и WEEK_DAYS приходят из автоимпортов Nuxt, поэтому тест живёт в окружении nuxt.
// Векторы общие с Android (Спринт 13): здесь проверяется TypeScript-версия nextOccurrence.

interface VectorCase {
  name: string
  tz: string
  alarm: { hour: number; minute: number; days: number[] }
  from: string
  expected: string | null
}

const LOCAL = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?$/

/** «…Z» — абсолютный момент, иначе местное «настенное» время в поясе теста */
function parse(s: string): Date {
  if (s.endsWith('Z')) return new Date(s)
  const m = LOCAL.exec(s)
  if (!m) throw new Error(`Не понял дату в векторе: ${s}`)
  const [, y, mo, d, h, mi, sec] = m
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(sec ?? 0))
}

const currentTz = Intl.DateTimeFormat().resolvedOptions().timeZone
const cases = vectors.cases as VectorCase[]
// пояса, которые прогоняет scripts/test-tz.mjs
const ZONES = ['Europe/Stockholm', 'Asia/Tokyo', 'America/New_York', 'Pacific/Auckland']

describe('векторы расписания (next-occurrence.json)', () => {
  it('файл не пустой и в нём есть случаи на полночь, воскресенье и смену времени', () => {
    expect(cases.length).toBeGreaterThan(20)
    expect(cases.some((c) => c.alarm.hour === 0 && c.alarm.minute === 0)).toBe(true)
    expect(cases.some((c) => c.alarm.days.includes(7))).toBe(true)
    expect(cases.some((c) => c.tz !== 'any')).toBe(true)
  })

  it('каждый случай со сменой времени привязан к поясу из test:tz', () => {
    for (const c of cases) {
      if (c.tz !== 'any') expect(ZONES, c.name).toContain(c.tz)
    }
  })

  // случай привязан к другому поясу: он проверится в своём прогоне test:tz и здесь помечается пропущенным
  for (const c of cases) {
    it.skipIf(c.tz !== 'any' && c.tz !== currentTz)(c.name, () => {
      const got = nextOccurrence(c.alarm, parse(c.from))
      const want = c.expected === null ? null : parse(c.expected)
      expect(got?.toISOString() ?? null).toBe(want?.toISOString() ?? null)
    })
  }
})
