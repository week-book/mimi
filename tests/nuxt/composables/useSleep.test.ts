import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'

// Напоминание о сне ставится через @capacitor/local-notifications. Подменяем его вместе с Capacitor,
// чтобы увидеть, что useSleep.persist действительно вызывает syncSleepReminder.
const cap = vi.hoisted(() => ({
  isNative: false,
  platform: 'web',
  permission: 'granted' as string,
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
  createChannel: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => cap.isNative,
    getPlatform: () => cap.platform,
  },
  registerPlugin: () => ({}),
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: cap.checkPermissions,
    requestPermissions: cap.requestPermissions,
    cancel: cap.cancel,
    schedule: cap.schedule,
    createChannel: cap.createChannel,
  },
}))

const KEY = 'mimi:sleep:v1'

const DEFAULTS = {
  bedHour: 22,
  bedMinute: 30,
  wakeHour: 7,
  wakeMinute: 30,
  reminderOn: true,
  leadMinutes: 30,
}

let ls: FakeStorage

async function fresh() {
  vi.resetModules()
  return await import('~/composables/useSleep')
}

async function loadWith(saved: unknown) {
  ls.seed(KEY, saved)
  const { useSleep } = await fresh()
  return useSleep().sleep
}

const plain = (o: object) => JSON.parse(JSON.stringify(o))

/** Включает «Android» с выданным разрешением на уведомления */
function goNative(permission = 'granted') {
  cap.isNative = true
  cap.platform = 'android'
  cap.permission = permission
}

beforeEach(() => {
  ls = installFakeStorage()
  cap.isNative = false
  cap.platform = 'web'
  cap.permission = 'granted'
  cap.checkPermissions.mockReset().mockImplementation(async () => ({ display: cap.permission }))
  cap.requestPermissions.mockReset().mockImplementation(async () => ({ display: cap.permission }))
  cap.cancel.mockReset().mockResolvedValue(undefined)
  cap.schedule.mockReset().mockResolvedValue({ notifications: [] })
  cap.createChannel.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useSleep: загрузка', () => {
  it('пустое хранилище: значения из макета (отбой 22:30, подъём 07:30, за 30 минут)', async () => {
    const { useSleep } = await fresh()
    expect(plain(useSleep().sleep)).toEqual(DEFAULTS)
    expect(ls.peek(KEY)).toBeNull()
  })

  it('загрузка ничего не отправляет в Android: расписание ставит плагин при запуске', async () => {
    goNative()
    ls.seed(KEY, { ...DEFAULTS, bedHour: 23 })
    const { useSleep } = await fresh()
    useSleep()
    await Promise.resolve()
    expect(cap.cancel).not.toHaveBeenCalled()
    expect(cap.schedule).not.toHaveBeenCalled()
  })

  it('нормальные данные восстанавливаются целиком', async () => {
    const saved = { bedHour: 23, bedMinute: 15, wakeHour: 6, wakeMinute: 45, reminderOn: false, leadMinutes: 60 }
    expect(plain(await loadWith(saved))).toEqual(saved)
  })

  it('состояние общее и загружается один раз', async () => {
    ls.seed(KEY, { bedHour: 21 })
    const { useSleep } = await fresh()
    const a = useSleep()
    ls.seed(KEY, { bedHour: 5 })
    const b = useSleep()
    expect(b.sleep).toBe(a.sleep)
    expect(b.sleep.bedHour).toBe(21)
  })

  describe('мусор вместо данных: значения по умолчанию, ничего не падает', () => {
    it.each([
      ['не JSON', '{сломалось'],
      ['обрезанный JSON', '{"bedHour": 2'],
      ['пустая строка', ''],
      ['null', 'null'],
      ['число', '23'],
      ['строка', '"спать"'],
      ['true', 'true'],
      ['пустой массив', '[]'],
      ['пустой объект', '{}'],
      ['массив вместо объекта', '[{"bedHour":23}]'],
    ])('%s', async (_n, raw) => {
      expect(plain(await loadWith(raw))).toEqual(DEFAULTS)
    })

    it('getItem бросает исключение', async () => {
      ls.failGet = true
      const { useSleep } = await fresh()
      expect(plain(useSleep().sleep)).toEqual(DEFAULTS)
    })

    it('все поля испорчены разом', async () => {
      const s = await loadWith({
        bedHour: '23',
        bedMinute: null,
        wakeHour: 'утро',
        wakeMinute: [],
        reminderOn: 'да',
        leadMinutes: '45',
      })
      expect(plain(s)).toEqual(DEFAULTS)
    })

    it('одно поле испорчено: остальные нормальные загружаются', async () => {
      const s = await loadWith({ bedHour: 'x', bedMinute: 10, wakeHour: 6, reminderOn: false, leadMinutes: 15 })
      expect(plain(s)).toEqual({ ...DEFAULTS, bedMinute: 10, wakeHour: 6, reminderOn: false, leadMinutes: 15 })
    })

    it('лишние неизвестные поля в состояние не попадают', async () => {
      const s = await loadWith({ bedHour: 23, hacker: '<script>' })
      expect(s).not.toHaveProperty('hacker')
    })
  })

  describe('границы часов и минут', () => {
    it.each([
      [0, 0],
      [23, 23],
      [24, 23],
      [99, 23],
      [-1, 0],
      [-50, 0],
      [22.4, 22],
      [22.5, 23],
    ])('часы отбоя %s → %s', async (input, expected) => {
      expect((await loadWith({ bedHour: input })).bedHour).toBe(expected)
    })

    it.each([
      [0, 0],
      [59, 59],
      [60, 59],
      [1000, 59],
      [-5, 0],
      [29.6, 30],
    ])('минуты отбоя %s → %s', async (input, expected) => {
      expect((await loadWith({ bedMinute: input })).bedMinute).toBe(expected)
    })

    it.each([
      [0, 0],
      [23, 23],
      [24, 23],
      [-1, 0],
    ])('часы подъёма %s → %s', async (input, expected) => {
      expect((await loadWith({ wakeHour: input })).wakeHour).toBe(expected)
    })

    it.each([
      [0, 0],
      [59, 59],
      [60, 59],
      [-5, 0],
    ])('минуты подъёма %s → %s', async (input, expected) => {
      expect((await loadWith({ wakeMinute: input })).wakeMinute).toBe(expected)
    })

    it.each([['"7"'], ['null'], ['true'], ['[7]'], ['{}']])('не число (%s) → значение по умолчанию', async (json) => {
      const s = await loadWith(`{"bedHour": ${json}, "bedMinute": ${json}, "wakeHour": ${json}, "wakeMinute": ${json}}`)
      expect(plain(s)).toEqual(DEFAULTS)
    })
  })

  describe('напомнить за N минут (15 / 30 / 45 / 60)', () => {
    it.each([[15], [30], [45], [60]])('%s принимается', async (n) => {
      expect((await loadWith({ leadMinutes: n })).leadMinutes).toBe(n)
    })

    it.each([[0], [10], [20], [31], [90], [-30], ['45'], [null], [45.5], [[45]]])(
      'неизвестное значение %j → 30',
      async (n) => {
        expect((await loadWith({ leadMinutes: n })).leadMinutes).toBe(30)
      },
    )
  })

  describe('reminderOn', () => {
    it('false и true сохраняются', async () => {
      expect((await loadWith({ reminderOn: false })).reminderOn).toBe(false)
      expect((await loadWith({ reminderOn: true })).reminderOn).toBe(true)
    })

    it.each([['"false"'], ['0'], ['null'], ['"нет"']])('не булево (%s) → true', async (json) => {
      expect((await loadWith(`{"reminderOn": ${json}}`)).reminderOn).toBe(true)
    })
  })
})

describe('useSleep: сохранение', () => {
  it('update пишет в ключ mimi:sleep:v1 всё состояние целиком', async () => {
    const { useSleep } = await fresh()
    const api = useSleep()
    api.update({ bedHour: 23, bedMinute: 0 })
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ ...DEFAULTS, bedHour: 23, bedMinute: 0 })
    expect(ls.keys()).toEqual([KEY])
  })

  it('update применяет только переданные поля, остальные не трогает', async () => {
    const { useSleep } = await fresh()
    const api = useSleep()
    api.update({ reminderOn: false })
    expect(plain(api.sleep)).toEqual({ ...DEFAULTS, reminderOn: false })
  })

  it('записанное читается обратно после «перезапуска» (новый модуль)', async () => {
    const first = (await fresh()).useSleep()
    first.update({ bedHour: 0, bedMinute: 20, wakeHour: 8, wakeMinute: 5, reminderOn: false, leadMinutes: 45 })
    const after = (await fresh()).useSleep().sleep
    expect(plain(after)).toEqual({ bedHour: 0, bedMinute: 20, wakeHour: 8, wakeMinute: 5, reminderOn: false, leadMinutes: 45 })
  })

  // update ничего не проверяет: за границы отвечает барабан времени и выбор «за N минут».
  // Но если лишнее всё же попало в хранилище, при следующем запуске оно приводится к границам.
  it('update не проверяет значения, но при следующей загрузке они приводятся к границам', async () => {
    const api = (await fresh()).useSleep()
    api.update({ bedHour: 99, bedMinute: -5, leadMinutes: 20 as 15 })
    expect(api.sleep.bedHour).toBe(99) // в памяти как есть
    const after = (await fresh()).useSleep().sleep
    expect(after).toMatchObject({ bedHour: 23, bedMinute: 0, leadMinutes: 30 })
  })

  it('setItem бросает исключение: приложение не падает, настройки живут до закрытия', async () => {
    const api = (await fresh()).useSleep()
    ls.failSet = true
    expect(() => api.update({ bedHour: 21 })).not.toThrow()
    expect(api.sleep.bedHour).toBe(21)
    expect(ls.peek(KEY)).toBeNull()
  })

  it('после мусора в хранилище первое сохранение перезаписывает его нормальными данными', async () => {
    ls.seed(KEY, '{сломалось')
    const api = (await fresh()).useSleep()
    api.update({ wakeHour: 6 })
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ ...DEFAULTS, wakeHour: 6 })
  })
})

describe('useSleep: вызов syncSleepReminder при сохранении', () => {
  it('в браузере уведомлений нет: к Capacitor не обращаемся, настройки при этом сохраняются', async () => {
    const api = (await fresh()).useSleep()
    api.update({ bedHour: 23 })
    await Promise.resolve()
    expect(cap.cancel).not.toHaveBeenCalled()
    expect(cap.schedule).not.toHaveBeenCalled()
    expect(JSON.parse(ls.peek(KEY)!).bedHour).toBe(23)
  })

  it('Android, напоминание включено: старое снимается, новое ставится на «отбой минус N минут»', async () => {
    goNative()
    const api = (await fresh()).useSleep()
    api.update({ bedHour: 23, bedMinute: 0, leadMinutes: 15, reminderOn: true })
    await vi.waitFor(() => expect(cap.schedule).toHaveBeenCalledTimes(1))
    expect(cap.cancel).toHaveBeenCalledWith({ notifications: [{ id: 3001 }] })
    const [{ notifications }] = cap.schedule.mock.calls[0]!
    expect(notifications).toHaveLength(1)
    expect(notifications[0]).toMatchObject({
      id: 3001,
      channelId: 'mimi-sleep-v1',
      schedule: { on: { hour: 22, minute: 45 }, allowWhileIdle: true },
    })
    expect(notifications[0].body).toContain('23:00')
  })

  it('время напоминания переходит через полночь: отбой 00:10 за 30 минут → 23:40', async () => {
    goNative()
    const api = (await fresh()).useSleep()
    api.update({ bedHour: 0, bedMinute: 10, leadMinutes: 30 })
    await vi.waitFor(() => expect(cap.schedule).toHaveBeenCalled())
    expect(cap.schedule.mock.calls[0]![0].notifications[0].schedule.on).toEqual({ hour: 23, minute: 40 })
  })

  it('напоминание выключено: старое снимается, нового нет', async () => {
    goNative()
    const api = (await fresh()).useSleep()
    api.update({ reminderOn: false })
    await vi.waitFor(() => expect(cap.cancel).toHaveBeenCalledTimes(1))
    expect(cap.cancel).toHaveBeenCalledWith({ notifications: [{ id: 3001 }] })
    expect(cap.schedule).not.toHaveBeenCalled()
  })

  it('нет разрешения на уведомления: старое снимается, нового нет', async () => {
    goNative('denied')
    const api = (await fresh()).useSleep()
    api.update({ bedHour: 23 })
    await vi.waitFor(() => expect(cap.cancel).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(cap.checkPermissions).toHaveBeenCalled())
    expect(cap.schedule).not.toHaveBeenCalled()
  })

  it('смена времени отбоя: каждое сохранение пересчитывает уведомление', async () => {
    goNative()
    const api = (await fresh()).useSleep()
    api.update({ bedHour: 22, bedMinute: 0, leadMinutes: 30 })
    await vi.waitFor(() => expect(cap.schedule).toHaveBeenCalledTimes(1))
    api.update({ bedHour: 23, bedMinute: 30 })
    await vi.waitFor(() => expect(cap.schedule).toHaveBeenCalledTimes(2))
    expect(cap.schedule.mock.calls[0]![0].notifications[0].schedule.on).toEqual({ hour: 21, minute: 30 })
    expect(cap.schedule.mock.calls[1]![0].notifications[0].schedule.on).toEqual({ hour: 23, minute: 0 })
  })

  it('localStorage сломан: напоминание всё равно ставится (сохранение в хранилище не мешает уведомлению)', async () => {
    goNative()
    const api = (await fresh()).useSleep()
    ls.failSet = true
    api.update({ bedHour: 21, bedMinute: 0, leadMinutes: 60 })
    await vi.waitFor(() => expect(cap.schedule).toHaveBeenCalledTimes(1))
    expect(cap.schedule.mock.calls[0]![0].notifications[0].schedule.on).toEqual({ hour: 20, minute: 0 })
  })

  it('плагин уведомлений бросает ошибку: она логируется, update не падает', async () => {
    goNative()
    cap.cancel.mockRejectedValue(new Error('плагин недоступен'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const api = (await fresh()).useSleep()
    expect(() => api.update({ bedHour: 23 })).not.toThrow()
    await vi.waitFor(() => expect(log).toHaveBeenCalled())
    expect(JSON.parse(ls.peek(KEY)!).bedHour).toBe(23)
  })
})
