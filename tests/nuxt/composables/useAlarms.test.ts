import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Alarm } from '~/types'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'

// Подмена Capacitor: по умолчанию «браузер», в отдельных тестах включаем «Android».
// Объекты создаются в vi.hoisted, чтобы мок переживал vi.resetModules().
const cap = vi.hoisted(() => ({
  isNative: false,
  platform: 'web',
  sync: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => cap.isNative,
    getPlatform: () => cap.platform,
  },
  registerPlugin: () => ({ sync: cap.sync }),
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), cancel: cap.cancel, schedule: cap.schedule },
}))

const KEY = 'mimi:alarms:v1'


/** Свежая копия модуля: `state` и `loaded` обнуляются, тесты не влияют друг на друга */
async function fresh() {
  vi.resetModules()
  return await import('~/composables/useAlarms')
}

let ls: FakeStorage
const seed = (value: unknown) => ls.seed(KEY, value)
const stored = () => JSON.parse(ls.peek(KEY)!) as { alarms: Alarm[] }

// Полностью корректная запись; в тестах «мусора» портим по одному полю
const valid = (over: Record<string, unknown> = {}) => ({
  id: 1,
  hour: 7,
  minute: 30,
  label: 'Работа',
  days: [1, 2, 3],
  enabled: true,
  melody: 'bell',
  gentleWake: false,
  snoozeMinutes: 5,
  ...over,
})

beforeEach(() => {
  ls = installFakeStorage()
  cap.isNative = false
  cap.platform = 'web'
  cap.sync.mockReset().mockResolvedValue({ count: 0 })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useAlarms: загрузка', () => {
  it('пустое хранилище: пустой список и ничего не записано', async () => {
    const { useAlarms } = await fresh()
    expect(useAlarms().alarms.value).toEqual([])
    expect(ls.peek(KEY)).toBeNull()
  })

  it('нормальные данные восстанавливаются без изменений', async () => {
    seed({ alarms: [valid(), valid({ id: 2, hour: 6, label: '', days: [], enabled: false })] })
    const { useAlarms } = await fresh()
    const list = useAlarms().alarms.value
    expect(list.map((a) => a.id)).toEqual([2, 1]) // отсортировано по времени: 06:30 раньше 07:30
    expect(list[1]).toEqual(valid())
    expect(list[0]).toMatchObject({ enabled: false, days: [], label: '' })
  })

  it('состояние общее: второй вызов useAlarms видит то же и не перечитывает хранилище', async () => {
    seed({ alarms: [valid()] })
    const { useAlarms } = await fresh()
    const a = useAlarms()
    seed({ alarms: [] }) // подменили хранилище после первой загрузки
    const b = useAlarms()
    expect(b.alarms.value).toHaveLength(1)
    b.remove(1)
    expect(a.alarms.value).toHaveLength(0)
  })

  describe('мусор вместо данных: список пустой, ничего не падает', () => {
    it.each([
      ['не JSON', '{оно сломалось'],
      ['обрезанный JSON', '{"alarms":[{"id":1,'],
      ['пустая строка (falsy)', ''],
      ['null', 'null'],
      ['число', '42'],
      ['строка', '"привет"'],
      ['массив вместо объекта', '[{"id":1,"hour":7}]'],
      ['объект без поля alarms', '{"items":[]}'],
      ['alarms: объект вместо массива', '{"alarms":{"id":1}}'],
      ['alarms: строка', '{"alarms":"нет"}'],
      ['alarms: null', '{"alarms":null}'],
    ])('%s', async (_name, raw) => {
      seed(raw)
      const { useAlarms } = await fresh()
      expect(useAlarms().alarms.value).toEqual([])
    })

    it('localStorage.getItem бросает исключение (например, запрещён в настройках браузера)', async () => {
      ls.failGet = true
      const { useAlarms } = await fresh()
      expect(useAlarms().alarms.value).toEqual([])
    })

    it('после мусора приложение работает: можно добавить и сохранить будильник', async () => {
      seed('{оно сломалось')
      const { useAlarms, newAlarmDraft } = await fresh()
      const api = useAlarms()
      api.add(newAlarmDraft())
      expect(stored().alarms).toHaveLength(1)
    })
  })

  describe('мусор внутри списка: плохие записи отбрасываются, хорошие остаются', () => {
    it.each([
      ['null', null],
      ['число', 5],
      ['строка', 'будильник'],
      ['массив', [1, 2]],
      ['true', true],
    ])('элемент-%s пропускается', async (_n, junk) => {
      seed({ alarms: [junk, valid({ id: 7 })] })
      const { useAlarms } = await fresh()
      expect(useAlarms().alarms.value.map((a) => a.id)).toEqual([7])
    })

    it.each([
      ['нет id', undefined],
      ['id строкой', '5'],
      ['id = null (так NaN и Infinity уходят в JSON)', null],
      ['id объектом', {}],
    ])('запись без нормального id отбрасывается: %s', async (_n, id) => {
      seed({ alarms: [valid({ id }), valid({ id: 2 })] })
      const { useAlarms } = await fresh()
      expect(useAlarms().alarms.value.map((a) => a.id)).toEqual([2])
    })

    // Находка Спринта 10: проверка `id === 0` в sanitize срабатывает только когда id не число.
    // Числовые 0 и отрицательные clampInt поднимает до 1, и запись остаётся.
    it('id: 0 и отрицательный не отбрасываются, а превращаются в 1 (текущее поведение)', async () => {
      seed({ alarms: [valid({ id: 0 })] })
      expect((await (await fresh()).useAlarms().alarms.value)[0]?.id).toBe(1)
      seed({ alarms: [valid({ id: -42 })] })
      expect((await (await fresh()).useAlarms().alarms.value)[0]?.id).toBe(1)
    })

    it('id: 0 вместе с id: 1: вторая запись теряется как дубль (следствие того же)', async () => {
      seed({ alarms: [valid({ id: 0, label: 'первый' }), valid({ id: 1, label: 'второй' })] })
      const { useAlarms } = await fresh()
      const list = useAlarms().alarms.value
      expect(list).toHaveLength(1)
      expect(list[0]!.label).toBe('первый')
    })

    it('дробный id округляется, огромный обрезается до 2 000 000 000', async () => {
      seed({ alarms: [valid({ id: 3.6 }), valid({ id: 9_999_999_999 })] })
      const { useAlarms } = await fresh()
      expect(useAlarms().alarms.value.map((a) => a.id).sort((a, b) => a - b)).toEqual([4, 2_000_000_000])
    })

    it('дубли id: остаётся первая запись, остальные выбрасываются', async () => {
      seed({ alarms: [valid({ id: 5, label: 'раз' }), valid({ id: 5, label: 'два' }), valid({ id: 6, label: 'три' })] })
      const { useAlarms } = await fresh()
      const list = useAlarms().alarms.value
      expect(list.map((a) => a.label).sort()).toEqual(['раз', 'три'])
      expect(new Set(list.map((a) => a.id)).size).toBe(list.length)
    })
  })

  describe('поля: каждое чинится отдельно, остальные не страдают', () => {
    // Загружаем одну запись с испорченным полем и смотрим, что получилось
    const load = async (over: Record<string, unknown>) => {
      seed({ alarms: [valid(over)] })
      const { useAlarms } = await fresh()
      return useAlarms().alarms.value[0]!
    }

    it('строки вместо чисел: берутся значения по умолчанию', async () => {
      const a = await load({ hour: '9', minute: '45' })
      expect(a.hour).toBe(7)
      expect(a.minute).toBe(0)
      expect(a.label).toBe('Работа') // остальное цело
    })

    it('null (так в JSON выглядят NaN и Infinity): значения по умолчанию', async () => {
      const a = await load({ hour: null, minute: null })
      expect([a.hour, a.minute]).toEqual([7, 0])
    })

    it.each([
      [99, 23],
      [24, 23],
      [-1, 0],
      [-100, 0],
      [7.4, 7],
      [7.5, 8],
    ])('hour %s → %s', async (input, expected) => {
      expect((await load({ hour: input })).hour).toBe(expected)
    })

    it.each([
      [-5, 0],
      [60, 59],
      [999, 59],
      [29.6, 30],
    ])('minute %s → %s', async (input, expected) => {
      expect((await load({ minute: input })).minute).toBe(expected)
    })

    it('дни [0, 8, 3, 3, "x"] → [3]', async () => {
      expect((await load({ days: [0, 8, 3, 3, 'x'] })).days).toEqual([3])
    })

    it('дни сортируются и чистятся от дублей, дробные и NaN выбрасываются', async () => {
      expect((await load({ days: [7, 1, 5, 1, 2.5, null, -1, 3] })).days).toEqual([1, 3, 5, 7])
    })

    it.each([
      ['не массив', 'пн'],
      ['объект', { 1: true }],
      ['null', null],
      ['число', 3],
    ])('дни: %s → пустой список («один раз»)', async (_n, days) => {
      expect((await load({ days })).days).toEqual([])
    })

    it('название длиннее 40 символов обрезается до 40', async () => {
      const a = await load({ label: 'я'.repeat(60) })
      expect(a.label).toBe('я'.repeat(40))
    })

    it('название ровно 40 символов остаётся целым', async () => {
      expect((await load({ label: 'ы'.repeat(40) })).label).toHaveLength(40)
    })

    it('пробелы по краям убираются, внутренние остаются', async () => {
      expect((await load({ label: '   Йога  с  утра \n' })).label).toBe('Йога  с  утра')
    })

    it('сначала trim, потом обрезка: пробелы не съедают символы названия', async () => {
      const a = await load({ label: ' '.repeat(10) + 'а'.repeat(40) })
      expect(a.label).toBe('а'.repeat(40))
    })

    it('название не строкой → пусто', async () => {
      expect((await load({ label: 123 })).label).toBe('')
      expect((await load({ label: null })).label).toBe('')
    })

    it('enabled не булево → true (не теряем будильник)', async () => {
      expect((await load({ enabled: 'false' })).enabled).toBe(true)
      expect((await load({ enabled: 0 })).enabled).toBe(true)
    })

    it('enabled: false сохраняется', async () => {
      expect((await load({ enabled: false })).enabled).toBe(false)
    })

    it('неизвестная мелодия → bell', async () => {
      expect((await load({ melody: 'rock' })).melody).toBe('bell')
      expect((await load({ melody: 5 })).melody).toBe('bell')
    })

    it('gentleWake не булево → true', async () => {
      expect((await load({ gentleWake: 'да' })).gentleWake).toBe(true)
    })

    it.each([
      [5, 5],
      [10, 10],
      [15, 15],
      [7, 10],
      [0, 10],
      ['5', 10],
      [null, 10],
    ])('snoozeMinutes %j → %s', async (input, expected) => {
      expect((await load({ snoozeMinutes: input })).snoozeMinutes).toBe(expected)
    })

    it('лишние неизвестные поля не попадают в состояние', async () => {
      const a = await load({ hacker: '<script>', extra: 1 })
      expect(a).not.toHaveProperty('hacker')
      expect(a).not.toHaveProperty('extra')
      expect(Object.keys(a).sort()).toEqual(
        ['days', 'enabled', 'gentleWake', 'hour', 'id', 'label', 'melody', 'minute', 'snoozeMinutes'],
      )
    })

    it('совсем пустой объект (только id) заполняется значениями по умолчанию', async () => {
      seed({ alarms: [{ id: 3 }] })
      const { useAlarms } = await fresh()
      expect(useAlarms().alarms.value[0]).toEqual({
        id: 3,
        hour: 7,
        minute: 0,
        label: '',
        days: [],
        enabled: true,
        melody: 'bell',
        gentleWake: true,
        snoozeMinutes: 10,
      })
    })
  })

  it('смесь хорошего и плохого: подсунули мусор, хорошие записи пережили, ничего не упало', async () => {
    seed({
      alarms: [
        null,
        'x',
        valid({ id: 1, hour: 99, minute: -5, days: [0, 8, 3, 3, 'x'], label: ' ' + 'я'.repeat(50) + ' ' }),
        valid({ id: 1, label: 'дубль' }),
        { hour: 5 },
        valid({ id: 2, hour: 6 }),
      ],
    })
    const { useAlarms } = await fresh()
    const list = useAlarms().alarms.value
    expect(list.map((a) => a.id)).toEqual([2, 1]) // 06:00 раньше 23:00
    const first = list.find((a) => a.id === 1)!
    expect(first).toMatchObject({ hour: 23, minute: 0, days: [3], label: 'я'.repeat(40) })
  })
})

describe('useAlarms: операции', () => {
  const draft = (over: Partial<Omit<Alarm, 'id'>> = {}): Omit<Alarm, 'id'> => ({
    hour: 7,
    minute: 30,
    label: 'Работа',
    days: [1, 2, 3],
    enabled: true,
    melody: 'bell',
    gentleWake: false,
    snoozeMinutes: 5,
    ...over,
  })

  it('newAlarmDraft: 07:30, по будням, мягкое пробуждение, 10 минут', async () => {
    const { newAlarmDraft } = await fresh()
    expect(newAlarmDraft()).toEqual({
      hour: 7,
      minute: 30,
      label: '',
      days: [1, 2, 3, 4, 5],
      enabled: true,
      melody: 'bell',
      gentleWake: true,
      snoozeMinutes: 10,
    })
  })

  it('newAlarmDraft каждый раз отдаёт новый объект (массив дней не общий)', async () => {
    const { newAlarmDraft } = await fresh()
    const a = newAlarmDraft()
    a.days.push(6)
    expect(newAlarmDraft().days).toEqual([1, 2, 3, 4, 5])
  })

  describe('add', () => {
    it('первый будильник получает id 1', async () => {
      const { useAlarms } = await fresh()
      expect(useAlarms().add(draft()).id).toBe(1)
    })

    it('id = max + 1, даже если в списке есть дырки', async () => {
      seed({ alarms: [valid({ id: 2 }), valid({ id: 9 }), valid({ id: 4 })] })
      const { useAlarms } = await fresh()
      expect(useAlarms().add(draft()).id).toBe(10)
    })

    it('после удаления последнего его id используется снова (max + 1)', async () => {
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.add(draft())
      const second = api.add(draft())
      api.remove(second.id)
      expect(api.add(draft()).id).toBe(second.id)
    })

    it('возвращает очищенную запись: название обрезано, дни отсортированы', async () => {
      const { useAlarms } = await fresh()
      const a = useAlarms().add(draft({ label: '  утро  ', days: [5, 1, 1, 9] }))
      expect(a).toMatchObject({ label: 'утро', days: [1, 5] })
    })

    it('мусор в черновике (NaN, hour: 99) тоже чистится', async () => {
      const { useAlarms } = await fresh()
      const a = useAlarms().add(draft({ hour: Number.NaN, minute: Number.POSITIVE_INFINITY }))
      expect([a.hour, a.minute]).toEqual([7, 0])
      expect(useAlarms().add(draft({ hour: 99, minute: -5 }))).toMatchObject({ hour: 23, minute: 0 })
    })

    it('запись попадает в список и в хранилище', async () => {
      const { useAlarms } = await fresh()
      const api = useAlarms()
      const a = api.add(draft())
      expect(api.get(a.id)).toEqual(a)
      expect(stored().alarms).toEqual([a])
    })
  })

  describe('update', () => {
    it('заменяет запись, id остаётся прежним', async () => {
      seed({ alarms: [valid({ id: 3 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.update(3, draft({ hour: 9, label: 'новое' }))
      expect(api.get(3)).toMatchObject({ id: 3, hour: 9, label: 'новое' })
      expect(stored().alarms[0]).toMatchObject({ id: 3, hour: 9 })
    })

    it('несуществующий id: ничего не меняет и ничего не сохраняет', async () => {
      seed({ alarms: [valid({ id: 3 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      const setItem = vi.spyOn(ls, 'setItem')
      api.update(99, draft({ hour: 1 }))
      expect(api.alarms.value).toHaveLength(1)
      expect(api.get(3)!.hour).toBe(7)
      expect(api.get(99)).toBeUndefined()
      expect(setItem).not.toHaveBeenCalled()
      expect(cap.sync).not.toHaveBeenCalled()
    })

    it('мусор в черновике чистится', async () => {
      seed({ alarms: [valid({ id: 3 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.update(3, draft({ snoozeMinutes: 7 as unknown as 5, days: [0, 2] }))
      expect(api.get(3)).toMatchObject({ snoozeMinutes: 10, days: [2] })
    })
  })

  describe('setEnabled', () => {
    it('включает и выключает, сохраняет каждый раз', async () => {
      seed({ alarms: [valid({ id: 1 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.setEnabled(1, false)
      expect(api.get(1)!.enabled).toBe(false)
      expect(stored().alarms[0]!.enabled).toBe(false)
      api.setEnabled(1, true)
      expect(stored().alarms[0]!.enabled).toBe(true)
    })

    it('то же значение: лишней записи в хранилище и в Android нет', async () => {
      seed({ alarms: [valid({ id: 1, enabled: true })] })
      const { useAlarms } = await fresh()
      const setItem = vi.spyOn(ls, 'setItem')
      cap.isNative = true
      cap.platform = 'android'
      useAlarms().setEnabled(1, true)
      expect(setItem).not.toHaveBeenCalled()
      expect(cap.sync).not.toHaveBeenCalled()
    })

    it('несуществующий id ничего не делает', async () => {
      const { useAlarms } = await fresh()
      const setItem = vi.spyOn(ls, 'setItem')
      useAlarms().setEnabled(5, false)
      expect(setItem).not.toHaveBeenCalled()
    })

    it('трогает только нужный будильник', async () => {
      seed({ alarms: [valid({ id: 1 }), valid({ id: 2 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.setEnabled(2, false)
      expect(api.get(1)!.enabled).toBe(true)
    })
  })

  describe('remove', () => {
    it('убирает запись из списка и из хранилища', async () => {
      seed({ alarms: [valid({ id: 1 }), valid({ id: 2 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.remove(1)
      expect(api.alarms.value.map((a) => a.id)).toEqual([2])
      expect(stored().alarms.map((a) => a.id)).toEqual([2])
    })

    it('несуществующий id список не меняет', async () => {
      seed({ alarms: [valid({ id: 1 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.remove(77)
      expect(api.alarms.value).toHaveLength(1)
    })

    it('после удаления Android получает уже новый список', async () => {
      seed({ alarms: [valid({ id: 1 }), valid({ id: 2 })] })
      const { useAlarms } = await fresh()
      cap.isNative = true
      cap.platform = 'android'
      useAlarms().remove(1)
      const sent = JSON.parse(cap.sync.mock.calls[0]![0].alarms) as { id: number }[]
      expect(sent.map((a) => a.id)).toEqual([2])
    })
  })

  describe('finishOneShots', () => {
    const three = () => [
      valid({ id: 1, days: [], label: 'одноразовый' }),
      valid({ id: 2, days: [1, 2, 3], label: 'по будням' }),
      valid({ id: 3, days: [], label: 'второй одноразовый' }),
    ]

    it('выключает только одноразовые из переданных id', async () => {
      seed({ alarms: three() })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.finishOneShots([1, 2])
      expect(api.get(1)!.enabled).toBe(false)
      expect(api.get(2)!.enabled).toBe(true) // повторяющийся не трогаем
      expect(api.get(3)!.enabled).toBe(true) // не назван
      expect(stored().alarms.find((a) => a.id === 1)!.enabled).toBe(false)
    })

    it('повторяющийся будильник не выключается, даже если его id передали', async () => {
      seed({ alarms: three() })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.finishOneShots([2])
      expect(api.get(2)!.enabled).toBe(true)
    })

    it('нечего менять: ни записи, ни синхронизации', async () => {
      seed({ alarms: three() })
      const { useAlarms } = await fresh()
      const setItem = vi.spyOn(ls, 'setItem')
      cap.isNative = true
      cap.platform = 'android'
      const api = useAlarms()
      api.finishOneShots([]) // пустой список
      api.finishOneShots([2]) // только повторяющийся
      api.finishOneShots([404]) // несуществующий
      expect(setItem).not.toHaveBeenCalled()
      expect(cap.sync).not.toHaveBeenCalled()
    })

    it('уже выключенный одноразовый не вызывает записи', async () => {
      seed({ alarms: [valid({ id: 1, days: [], enabled: false })] })
      const { useAlarms } = await fresh()
      const setItem = vi.spyOn(ls, 'setItem')
      useAlarms().finishOneShots([1])
      expect(setItem).not.toHaveBeenCalled()
    })

    it('несколько одноразовых за раз: одно сохранение, а не по записи на каждый', async () => {
      seed({ alarms: three() })
      const { useAlarms } = await fresh()
      const setItem = vi.spyOn(ls, 'setItem')
      useAlarms().finishOneShots([1, 3])
      expect(setItem).toHaveBeenCalledTimes(1)
    })
  })

  describe('порядок списка', () => {
    it('сортируется по времени суток, а не по id и не по порядку добавления', async () => {
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.add(draft({ hour: 22, minute: 0 }))
      api.add(draft({ hour: 6, minute: 45 }))
      api.add(draft({ hour: 6, minute: 5 }))
      api.add(draft({ hour: 0, minute: 0 }))
      expect(api.alarms.value.map((a) => `${a.hour}:${a.minute}`)).toEqual(['0:0', '6:5', '6:45', '22:0'])
    })

    it('одинаковое время: по id', async () => {
      seed({ alarms: [valid({ id: 5 }), valid({ id: 2 }), valid({ id: 9 })] })
      const { useAlarms } = await fresh()
      expect(useAlarms().alarms.value.map((a) => a.id)).toEqual([2, 5, 9])
    })

    it('пересортировывается после update', async () => {
      seed({ alarms: [valid({ id: 1, hour: 7 }), valid({ id: 2, hour: 8 })] })
      const { useAlarms } = await fresh()
      const api = useAlarms()
      api.update(1, draft({ hour: 9 }))
      expect(api.alarms.value.map((a) => a.id)).toEqual([2, 1])
    })

    it('rawAlarms отдаёт тот же список без сортировки', async () => {
      seed({ alarms: [valid({ id: 1, hour: 9 }), valid({ id: 2, hour: 6 })] })
      const { useAlarms, rawAlarms } = await fresh()
      useAlarms()
      expect(rawAlarms().map((a) => a.id)).toEqual([1, 2])
    })
  })
})

describe('useAlarms: persist', () => {
  const added = async () => {
    const { useAlarms, newAlarmDraft } = await fresh()
    const api = useAlarms()
    return { api, alarm: api.add(newAlarmDraft()) }
  }

  it('пишет в ключ mimi:alarms:v1 объект { alarms: [...] }', async () => {
    const { alarm } = await added()
    expect(ls.keys()).toEqual([KEY])
    expect(stored()).toEqual({ alarms: [alarm] })
  })

  it('записанное читается обратно после «перезапуска» (новый модуль)', async () => {
    const { alarm } = await added()
    const { useAlarms } = await fresh()
    expect(useAlarms().alarms.value).toEqual([alarm])
  })

  it('в браузере Android-мост не вызывается', async () => {
    await added()
    expect(cap.sync).not.toHaveBeenCalled()
  })

  it('на iOS (native, но не android) Android-мост не вызывается', async () => {
    cap.isNative = true
    cap.platform = 'ios'
    await added()
    expect(cap.sync).not.toHaveBeenCalled()
  })

  it('на Android вызывает syncNativeAlarms: MimiAlarm.sync получает JSON всего списка', async () => {
    cap.isNative = true
    cap.platform = 'android'
    const { api, alarm } = await added()
    expect(cap.sync).toHaveBeenCalledTimes(1)
    const payload = cap.sync.mock.calls[0]![0] as { alarms: string }
    expect(typeof payload.alarms).toBe('string')
    expect(JSON.parse(payload.alarms)).toEqual([
      {
        id: alarm.id,
        hour: 7,
        minute: 30,
        label: '',
        days: [1, 2, 3, 4, 5],
        enabled: true,
        gentle: true, // в нативном слое поле называется gentle
        snoozeMinutes: 10,
      },
    ])
    api.setEnabled(alarm.id, false)
    expect(cap.sync).toHaveBeenCalledTimes(2)
    expect(JSON.parse(cap.sync.mock.calls[1]![0].alarms)[0].enabled).toBe(false)
  })

  it('localStorage.setItem бросает исключение: приложение не падает, список живёт в памяти', async () => {
    ls.failSet = true
    cap.isNative = true
    cap.platform = 'android'
    const { useAlarms, newAlarmDraft } = await fresh()
    const api = useAlarms()
    let alarm: Alarm | undefined
    expect(() => {
      alarm = api.add(newAlarmDraft())
    }).not.toThrow()
    expect(api.alarms.value).toHaveLength(1)
    expect(api.get(alarm!.id)).toBeDefined()
    // даже без сохранения в браузере будильник всё равно уходит в Android
    expect(cap.sync).toHaveBeenCalledTimes(1)
    expect(() => api.setEnabled(alarm!.id, false)).not.toThrow()
    expect(() => api.remove(alarm!.id)).not.toThrow()
  })

  it('Android-мост отвечает ошибкой: ошибка логируется, add не падает', async () => {
    cap.isNative = true
    cap.platform = 'android'
    cap.sync.mockRejectedValue(new Error('плагин недоступен'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { useAlarms, newAlarmDraft } = await fresh()
    const api = useAlarms()
    expect(() => api.add(newAlarmDraft())).not.toThrow()
    await vi.waitFor(() => expect(log).toHaveBeenCalled())
    expect(api.alarms.value).toHaveLength(1)
    expect(stored().alarms).toHaveLength(1)
  })

  it('сохранённое хранилище после порчи вручную снова читается безопасно (круг «записали → испортили → прочитали»)', async () => {
    await added()
    seed(ls.peek(KEY)!.slice(0, 20))
    const { useAlarms } = await fresh()
    expect(useAlarms().alarms.value).toEqual([])
  })
})
