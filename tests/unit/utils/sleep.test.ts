import { describe, expect, it } from 'vitest'
import {
  bedStatus,
  bedTimeText,
  formatDuration,
  LEAD_OPTIONS,
  reminderTime,
  reminderTimeText,
  sleepMinutes,
  wakeTimeText,
} from '../../../app/utils/sleep'

const at = (h: number, m = 0, s = 0) => new Date(2026, 5, 15, h, m, s)
const bed = (bedHour: number, bedMinute = 0) => ({ bedHour, bedMinute })

describe('sleepMinutes', () => {
  const s = (bedHour: number, bedMinute: number, wakeHour: number, wakeMinute: number) => ({
    bedHour,
    bedMinute,
    wakeHour,
    wakeMinute,
  })

  it('через полночь: 22:30 → 07:30 = 9 ч', () => expect(sleepMinutes(s(22, 30, 7, 30))).toBe(540))
  it('после полуночи: 00:30 → 08:00 = 7,5 ч', () => expect(sleepMinutes(s(0, 30, 8, 0))).toBe(450))
  it('23:00 → 00:00 = 1 ч', () => expect(sleepMinutes(s(23, 0, 0, 0))).toBe(60))
  it('одинаковое время = целые сутки, а не ноль', () => {
    expect(sleepMinutes(s(7, 30, 7, 30))).toBe(1440)
    expect(sleepMinutes(s(0, 0, 0, 0))).toBe(1440)
  })
  it('подъём на минуту позже отбоя = 1 минута', () => expect(sleepMinutes(s(7, 30, 7, 31))).toBe(1))
  it('подъём на минуту раньше отбоя = 23 ч 59 мин', () => expect(sleepMinutes(s(7, 30, 7, 29))).toBe(1439))
  it('днём: 13:00 → 14:30 = 1,5 ч', () => expect(sleepMinutes(s(13, 0, 14, 30))).toBe(90))
  it('никогда не больше суток и не ноль', () => {
    for (let b = 0; b < 24; b++) {
      for (let w = 0; w < 24; w++) {
        const got = sleepMinutes(s(b, 15, w, 45))
        expect(got).toBeGreaterThan(0)
        expect(got).toBeLessThanOrEqual(1440)
      }
    }
  })
})

describe('formatDuration', () => {
  it.each([
    [0, '0 мин'],
    [1, '1 мин'],
    [40, '40 мин'],
    [59, '59 мин'],
    [60, '1 ч'],
    [61, '1 ч 1 мин'],
    [450, '7 ч 30 мин'],
    [540, '9 ч'],
    [1440, '24 ч'],
  ])('%i → «%s»', (min, text) => {
    expect(formatDuration(min)).toBe(text)
  })
})

describe('reminderTime', () => {
  it('00:10 − 30 мин = 23:40 (вчерашние сутки)', () => {
    expect(reminderTime({ ...bed(0, 10), leadMinutes: 30 })).toEqual({ hour: 23, minute: 40 })
  })
  it('00:00 − 15 мин = 23:45', () => {
    expect(reminderTime({ ...bed(0, 0), leadMinutes: 15 })).toEqual({ hour: 23, minute: 45 })
  })
  it('01:00 − 60 мин = 00:00', () => {
    expect(reminderTime({ ...bed(1, 0), leadMinutes: 60 })).toEqual({ hour: 0, minute: 0 })
  })
  it('обычный вечер: 23:00 − 45 мин = 22:15', () => {
    expect(reminderTime({ ...bed(23, 0), leadMinutes: 45 })).toEqual({ hour: 22, minute: 15 })
  })
  it('переход через час: 22:10 − 30 мин = 21:40', () => {
    expect(reminderTime({ ...bed(22, 10), leadMinutes: 30 })).toEqual({ hour: 21, minute: 40 })
  })
  it.each(LEAD_OPTIONS)('для любого варианта «%i мин» результат в пределах суток', (lead) => {
    for (let h = 0; h < 24; h++) {
      const t = reminderTime({ ...bed(h, 5), leadMinutes: lead })
      expect(t.hour).toBeGreaterThanOrEqual(0)
      expect(t.hour).toBeLessThan(24)
      expect(t.minute).toBeGreaterThanOrEqual(0)
      expect(t.minute).toBeLessThan(60)
    }
  })
})

describe('текст времени', () => {
  it('bedTimeText и wakeTimeText с ведущими нулями', () => {
    expect(bedTimeText({ bedHour: 0, bedMinute: 5 })).toBe('00:05')
    expect(wakeTimeText({ wakeHour: 7, wakeMinute: 0 })).toBe('07:00')
    expect(bedTimeText({ bedHour: 23, bedMinute: 59 })).toBe('23:59')
  })
  it('reminderTimeText', () => {
    expect(reminderTimeText({ ...bed(0, 10), leadMinutes: 30 })).toBe('23:40')
    expect(reminderTimeText({ ...bed(23, 0), leadMinutes: 60 })).toBe('22:00')
  })
  it('LEAD_OPTIONS', () => expect([...LEAD_OPTIONS]).toEqual([15, 30, 45, 60]))
})

describe('bedStatus (отбой в 23:00)', () => {
  const s = bed(23, 0)

  it('далеко до отбоя: часы и минуты, не «пора»', () => {
    const r = bedStatus(s, at(15, 0))
    expect(r.due).toBe(false)
    expect(r.headline).toBe('Отбой через 8 ч')
    expect(r.bubble).toContain('ещё есть время')
  })

  it('61 минута до отбоя: ещё «в часах»', () => {
    const r = bedStatus(s, at(21, 59))
    expect(r.due).toBe(false)
    expect(r.headline).toBe('Отбой через 1 ч 1 мин')
    expect(r.bubble).toContain('ещё есть время')
  })

  it('ровно 60 минут до: переходит на «минуты»', () => {
    const r = bedStatus(s, at(22, 0))
    expect(r.due).toBe(false)
    expect(r.headline).toBe('Отбой через 60 мин')
    expect(r.bubble).toContain('ещё чуть-чуть')
  })

  it('59 минут до', () => {
    const r = bedStatus(s, at(22, 1))
    expect(r.due).toBe(false)
    expect(r.headline).toBe('Отбой через 59 мин')
  })

  it('за одну минуту до', () => {
    const r = bedStatus(s, at(22, 59))
    expect(r.due).toBe(false)
    expect(r.headline).toBe('Отбой через 1 мин')
  })

  it('ровно отбой: пора', () => {
    const r = bedStatus(s, at(23, 0))
    expect(r.due).toBe(true)
    expect(r.headline).toBe('Время ложиться, зайка')
    expect(r.bubble).toContain('пора спать')
  })

  it('секунды не влияют: 22:59:59 ещё не отбой, 23:00:00 уже отбой', () => {
    expect(bedStatus(s, at(22, 59, 59)).due).toBe(false)
    expect(bedStatus(s, at(23, 0, 0)).due).toBe(true)
  })

  it('через минуту после отбоя: всё ещё пора', () => {
    expect(bedStatus(s, at(23, 1)).due).toBe(true)
  })

  it('через 119 минут после отбоя (00:59): всё ещё пора', () => {
    expect(bedStatus(s, at(0, 59)).due).toBe(true)
  })

  it('через 120 минут после отбоя (01:00): «пора» заканчивается, снова счёт до следующего отбоя', () => {
    const r = bedStatus(s, at(1, 0))
    expect(r.due).toBe(false)
    expect(r.headline).toBe('Отбой через 22 ч')
  })

  it('утро после ночи: не «пора»', () => {
    expect(bedStatus(s, at(7, 30)).due).toBe(false)
  })
})

describe('bedStatus: отбой после полуночи (00:30)', () => {
  const s = bed(0, 30)

  it('23:30 — до отбоя час', () => {
    const r = bedStatus(s, at(23, 30))
    expect(r.due).toBe(false)
    expect(r.headline).toBe('Отбой через 60 мин')
  })

  it('00:30 — пора', () => expect(bedStatus(s, at(0, 30)).due).toBe(true))
  it('02:29 — 119 минут после, пора', () => expect(bedStatus(s, at(2, 29)).due).toBe(true))
  it('02:30 — 120 минут после, уже нет', () => expect(bedStatus(s, at(2, 30)).due).toBe(false))
})

describe('bedStatus: отбой в 00:00', () => {
  it('23:59 — до отбоя одна минута, 00:00 — пора, 01:59 — пора, 02:00 — нет', () => {
    const s = bed(0, 0)
    expect(bedStatus(s, at(23, 59)).headline).toBe('Отбой через 1 мин')
    expect(bedStatus(s, at(0, 0)).due).toBe(true)
    expect(bedStatus(s, at(1, 59)).due).toBe(true)
    expect(bedStatus(s, at(2, 0)).due).toBe(false)
  })
})
