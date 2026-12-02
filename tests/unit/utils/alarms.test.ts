import { describe, expect, it } from 'vitest'
import type { Alarm } from '~/types'
import {
  alarmTime,
  DEFAULT_ALARM_LABEL,
  describeDays,
  findNext,
  formatWhen,
  isoWeekday,
  nextOccurrence,
  SNOOZE_OPTIONS,
  WEEK_DAYS,
} from '../../../app/utils/alarms'

// Только обычные случаи: они должны давать одинаковый результат в любом часовом поясе (npm run test:tz).
// Смена летнего и зимнего времени проверяется векторами в nextOccurrence.vectors.test.ts
// и несколькими тестами ниже, привязанными к поясу Europe/Stockholm.

const at = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) => new Date(y, mo - 1, d, h, mi, s)
// 15 июня 2026 — понедельник
const MON = at(2026, 6, 15)

const alarm = (over: Partial<Alarm> = {}): Alarm => ({
  id: 1,
  hour: 7,
  minute: 30,
  label: '',
  days: [],
  enabled: true,
  melody: 'bell',
  gentleWake: false,
  snoozeMinutes: 10,
  ...over,
})

describe('isoWeekday', () => {
  it.each([
    [15, 1],
    [16, 2],
    [17, 3],
    [18, 4],
    [19, 5],
    [20, 6],
    [21, 7],
  ])('%i июня 2026 → %i', (day, iso) => {
    expect(isoWeekday(at(2026, 6, day, 12))).toBe(iso)
  })

  it('воскресенье = 7, а не 0', () => {
    expect(isoWeekday(at(2026, 6, 14))).toBe(7)
  })
})

describe('nextOccurrence', () => {
  it('время ровно сейчас: звонок строго после, значит завтра', () => {
    const got = nextOccurrence({ hour: 7, minute: 30, days: [] }, at(2026, 6, 15, 7, 30))
    expect(got).toEqual(at(2026, 6, 16, 7, 30))
  })

  it('секунды и миллисекунды у результата обнулены', () => {
    const got = nextOccurrence({ hour: 7, minute: 30, days: [] }, at(2026, 6, 15, 6, 0, 45))!
    expect(got.getSeconds()).toBe(0)
    expect(got.getMilliseconds()).toBe(0)
  })

  it('исходная дата не меняется', () => {
    const from = at(2026, 6, 15, 6)
    const copy = from.getTime()
    nextOccurrence({ hour: 7, minute: 30, days: [1] }, from)
    expect(from.getTime()).toBe(copy)
  })

  it('пустые дни: одноразовый на ближайшее наступление времени', () => {
    expect(nextOccurrence({ hour: 7, minute: 30, days: [] }, at(2026, 6, 15, 6))).toEqual(at(2026, 6, 15, 7, 30))
    expect(nextOccurrence({ hour: 7, minute: 30, days: [] }, at(2026, 6, 15, 8))).toEqual(at(2026, 6, 16, 7, 30))
  })

  it('по будням из субботы: понедельник', () => {
    expect(nextOccurrence({ hour: 7, minute: 30, days: [1, 2, 3, 4, 5] }, at(2026, 6, 13, 10))).toEqual(
      at(2026, 6, 15, 7, 30),
    )
  })

  it('воскресенье → понедельник (ISO 7 → 1)', () => {
    expect(nextOccurrence({ hour: 7, minute: 30, days: [1] }, at(2026, 6, 14, 12))).toEqual(at(2026, 6, 15, 7, 30))
  })

  it('все семь дней: ближайшее срабатывание не дальше суток', () => {
    const all = [1, 2, 3, 4, 5, 6, 7]
    for (let d = 15; d <= 21; d++) {
      const from = at(2026, 6, d, 12)
      const got = nextOccurrence({ hour: 7, minute: 30, days: all }, from)!
      expect(got).toEqual(at(2026, 6, d + 1, 7, 30))
    }
  })

  it('тот же день недели после времени: ровно через неделю', () => {
    expect(nextOccurrence({ hour: 7, minute: 30, days: [1] }, at(2026, 6, 15, 8))).toEqual(at(2026, 6, 22, 7, 30))
  })

  it('дни вне 1-7 никогда не совпадают: null', () => {
    expect(nextOccurrence({ hour: 7, minute: 30, days: [0] }, MON)).toBeNull()
    expect(nextOccurrence({ hour: 7, minute: 30, days: [8] }, MON)).toBeNull()
  })

  it('результат всегда строго позже from', () => {
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 1, 29, 30, 59]) {
        const from = at(2026, 6, 15, h, m)
        const got = nextOccurrence({ hour: h, minute: m, days: [] }, from)!
        expect(got.getTime()).toBeGreaterThan(from.getTime())
        expect(got.getTime() - from.getTime()).toBeLessThanOrEqual(25 * 3_600_000)
      }
    }
  })
})

// Смена времени. Пояс Europe/Stockholm: 29 марта 2026 в 02:00 часы идут на 03:00, 25 октября в 03:00 идут на 02:00.
// Тесты фиксируют ТЕКУЩЕЕ поведение, оно не обязательно «правильное» (см. «Решения» в ROADMAP).
describe.skipIf(Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Europe/Stockholm')(
  'nextOccurrence: смена времени (Europe/Stockholm)',
  () => {
    const ONE = (hour: number, minute: number) => ({ hour, minute, days: [] as number[] })

    it('весна: 02:30 в ночь на 29 марта нет, звонок в 03:30', () => {
      const got = nextOccurrence(ONE(2, 30), at(2026, 3, 28, 12))!
      expect(got.getDate()).toBe(29)
      expect([got.getHours(), got.getMinutes()]).toEqual([3, 30])
    })

    it('весна: сдвинутый звонок идёт ПОСЛЕ будильника на 03:00 (порядок «02:30 раньше 03:00» нарушается)', () => {
      const from = new Date('2026-03-29T00:30:00Z') // 01:30 по местному, ещё до перевода
      const shifted = nextOccurrence(ONE(2, 30), from)!
      const regular = nextOccurrence(ONE(3, 0), from)!
      expect(regular.getTime()).toBeLessThan(shifted.getTime())
    })

    it('весна: findNext тоже выбирает 03:00, а не «более раннее» 02:30', () => {
      const from = new Date('2026-03-29T00:30:00Z')
      const a = alarm({ id: 1, hour: 2, minute: 30 })
      const b = alarm({ id: 2, hour: 3, minute: 0 })
      expect(findNext([a, b], from)!.alarm.id).toBe(2)
    })

    it('осень: 02:30 бывает дважды, но звонок один и в первый раз', () => {
      const first = nextOccurrence(ONE(2, 30), at(2026, 10, 24, 12))!
      expect(first.toISOString()).toBe('2026-10-25T00:30:00.000Z') // 02:30 по летнему времени
      // после первого звонка следующий уже на следующие сутки, второго 02:30 (01:30 UTC) не будет
      const next = nextOccurrence(ONE(2, 30), first)!
      expect(next.toISOString()).toBe('2026-10-26T01:30:00.000Z')
    })

    it('осень: ночь переводится на час назад, а formatWhen всё равно считает «Завтра» по календарю', () => {
      expect(formatWhen(at(2026, 10, 25, 2, 30), at(2026, 10, 24, 22))).toBe('Завтра, 02:30')
    })
  },
)

describe('findNext', () => {
  const from = at(2026, 6, 15, 6)

  it('пустой список → null', () => {
    expect(findNext([], from)).toBeNull()
  })

  it('все выключены → null', () => {
    expect(findNext([alarm({ enabled: false }), alarm({ id: 2, enabled: false })], from)).toBeNull()
  })

  it('выключенный пропускается, даже если он ближе всех', () => {
    const near = alarm({ id: 1, hour: 6, minute: 30, enabled: false })
    const far = alarm({ id: 2, hour: 9, minute: 0 })
    expect(findNext([near, far], from)!.alarm.id).toBe(2)
  })

  it('из нескольких берётся ближайший, порядок в списке не важен', () => {
    const a = alarm({ id: 1, hour: 9, minute: 0 })
    const b = alarm({ id: 2, hour: 7, minute: 0 })
    const c = alarm({ id: 3, hour: 8, minute: 0 })
    expect(findNext([a, b, c], from)!.alarm.id).toBe(2)
    expect(findNext([c, b, a], from)!.alarm.id).toBe(2)
    expect(findNext([a, b, c], from)!.at).toEqual(at(2026, 6, 15, 7))
  })

  it('учитывает дни: будильник «на завтра» ближе будильника «на среду»', () => {
    const wed = alarm({ id: 1, hour: 6, minute: 30, days: [3] })
    const tomorrow = alarm({ id: 2, hour: 22, minute: 0, days: [2] })
    expect(findNext([wed, tomorrow], from)!.alarm.id).toBe(2)
  })

  it('при одинаковом времени побеждает первый в списке', () => {
    const a = alarm({ id: 1 })
    const b = alarm({ id: 2 })
    expect(findNext([a, b], from)!.alarm.id).toBe(1)
    expect(findNext([b, a], from)!.alarm.id).toBe(2)
  })

  it('будильник без срабатывания (дни вне 1-7) пропускается', () => {
    const broken = alarm({ id: 1, days: [9] })
    const ok = alarm({ id: 2, hour: 20, minute: 0 })
    expect(findNext([broken, ok], from)!.alarm.id).toBe(2)
    expect(findNext([broken], from)).toBeNull()
  })
})

describe('describeDays', () => {
  it('пусто → «Один раз»', () => expect(describeDays([])).toBe('Один раз'))
  it('семь дней → «Каждый день»', () => expect(describeDays([1, 2, 3, 4, 5, 6, 7])).toBe('Каждый день'))
  it('будни', () => expect(describeDays([1, 2, 3, 4, 5])).toBe('Пн Вт Ср Чт Пт'))
  it('выходные', () => expect(describeDays([6, 7])).toBe('Сб Вс'))
  it('один день', () => expect(describeDays([3])).toBe('Ср'))
  it('порядок входа не важен: всегда Пн … Вс', () => expect(describeDays([7, 1, 5])).toBe('Пн Пт Вс'))
  it('неизвестные номера игнорируются', () => expect(describeDays([0, 8, 3])).toBe('Ср'))
  it('шесть дней без воскресенья', () => expect(describeDays([1, 2, 3, 4, 5, 6])).toBe('Пн Вт Ср Чт Пт Сб'))

  // Находка: проверка «каждый день» смотрит на длину массива, а не на состав.
  // Из приложения такой массив не придёт (useAlarms чистит дубли, Спринт 10), но сама функция ошибается.
  it('СЕЙЧАС: семь одинаковых элементов считаются «Каждый день» (фиксируем текущее поведение)', () => {
    expect(describeDays([1, 1, 1, 1, 1, 1, 1])).toBe('Каждый день')
  })
})

describe('alarmTime', () => {
  it.each([
    [0, 0, '00:00'],
    [7, 5, '07:05'],
    [7, 30, '07:30'],
    [12, 0, '12:00'],
    [23, 59, '23:59'],
  ])('%i:%i → %s', (hour, minute, text) => {
    expect(alarmTime({ hour, minute })).toBe(text)
  })
})

describe('formatWhen', () => {
  const now = at(2026, 6, 15, 12) // понедельник

  it('сегодня', () => expect(formatWhen(at(2026, 6, 15, 18, 5), now)).toBe('Сегодня, 18:05'))
  it('завтра', () => expect(formatWhen(at(2026, 6, 16, 7, 30), now)).toBe('Завтра, 07:30'))
  it('через два дня: день недели', () => expect(formatWhen(at(2026, 6, 17, 7, 30), now)).toBe('Ср, 07:30'))

  it.each([
    [17, 'Ср'],
    [18, 'Чт'],
    [19, 'Пт'],
    [20, 'Сб'],
    [21, 'Вс'],
    [22, 'Пн'],
  ])('%i июня → %s', (day, short) => {
    expect(formatWhen(at(2026, 6, day, 8, 0), now)).toBe(`${short}, 08:00`)
  })

  it('через переход полуночи: 23:50 → 00:10 это уже «Завтра»', () => {
    expect(formatWhen(at(2026, 6, 16, 0, 10), at(2026, 6, 15, 23, 50))).toBe('Завтра, 00:10')
  })

  it('ровно в полночь: 00:00 следующих суток тоже «Завтра»', () => {
    expect(formatWhen(at(2026, 6, 16, 0, 0), at(2026, 6, 15, 23, 59))).toBe('Завтра, 00:00')
  })

  it('23:59 сегодня всё ещё «Сегодня»', () => {
    expect(formatWhen(at(2026, 6, 15, 23, 59), at(2026, 6, 15, 0, 0))).toBe('Сегодня, 23:59')
  })

  it('граница месяца и года', () => {
    expect(formatWhen(at(2026, 7, 1, 7, 30), at(2026, 6, 30, 20))).toBe('Завтра, 07:30')
    expect(formatWhen(at(2027, 1, 1, 7, 30), at(2026, 12, 31, 20))).toBe('Завтра, 07:30')
  })

  it('сутки в дни перевода часов (23 и 25 часов) считаются по календарю', () => {
    expect(formatWhen(at(2026, 3, 29, 12), at(2026, 3, 28, 12))).toBe('Завтра, 12:00')
    expect(formatWhen(at(2026, 10, 25, 12), at(2026, 10, 24, 12))).toBe('Завтра, 12:00')
    expect(formatWhen(at(2026, 3, 29, 23, 59), at(2026, 3, 29, 0, 1))).toBe('Сегодня, 23:59')
  })
})

describe('константы', () => {
  it('WEEK_DAYS: семь дней, ISO 1…7 по порядку, Пн первый', () => {
    expect(WEEK_DAYS.map((d) => d.iso)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(WEEK_DAYS[0]!.short).toBe('Пн')
    expect(WEEK_DAYS[6]!.full).toBe('воскресенье')
  })

  it('варианты откладывания и название по умолчанию', () => {
    expect([...SNOOZE_OPTIONS]).toEqual([5, 10, 15])
    expect(DEFAULT_ALARM_LABEL).toBe('Будильник')
  })
})
