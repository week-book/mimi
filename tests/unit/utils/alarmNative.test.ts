import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Alarm } from '~/types'
import { ensureAlarmPermissions, readAlarmStatus, syncNativeAlarms } from '~/utils/alarmNative'

const cap = vi.hoisted(() => ({
  isNative: false,
  platform: 'web',
  sync: vi.fn(),
  status: vi.fn(),
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => cap.isNative,
    getPlatform: () => cap.platform,
  },
  registerPlugin: () => ({ sync: cap.sync, status: cap.status }),
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: cap.checkPermissions, requestPermissions: cap.requestPermissions },
}))

const alarm = (over: Partial<Alarm> = {}): Alarm => ({
  id: 1,
  hour: 7,
  minute: 30,
  label: 'Работа',
  days: [1, 2, 3, 4, 5],
  enabled: true,
  melody: 'bell',
  gentleWake: true,
  snoozeMinutes: 10,
  ...over,
})

const goAndroid = () => {
  cap.isNative = true
  cap.platform = 'android'
}

beforeEach(() => {
  cap.isNative = false
  cap.platform = 'web'
  cap.sync.mockReset().mockResolvedValue({ count: 0 })
  cap.status.mockReset().mockResolvedValue({ notifications: true, fullScreenIntent: true })
  cap.checkPermissions.mockReset().mockResolvedValue({ display: 'granted' })
  cap.requestPermissions.mockReset().mockResolvedValue({ display: 'granted' })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('syncNativeAlarms', () => {
  it.each([
    ['браузер', false, 'web'],
    ['iPhone', true, 'ios'],
  ])('вне Android (%s) ничего не делает и не падает', async (_n, native, platform) => {
    cap.isNative = native
    cap.platform = platform
    await expect(syncNativeAlarms([alarm()])).resolves.toBeUndefined()
    expect(cap.sync).not.toHaveBeenCalled()
  })

  it('на Android передаёт ровно один вызов MimiAlarm.sync с JSON-строкой', async () => {
    goAndroid()
    await syncNativeAlarms([alarm()])
    expect(cap.sync).toHaveBeenCalledTimes(1)
    const arg = cap.sync.mock.calls[0]![0]
    expect(Object.keys(arg)).toEqual(['hour12', 'alarms'])
    expect(typeof arg.alarms).toBe('string')
  })

  it('JSON содержит нужные поля; gentleWake уходит как gentle; мелодии в нативном слое нет', async () => {
    goAndroid()
    await syncNativeAlarms([alarm({ id: 7, hour: 6, minute: 5, label: 'Йога', days: [6, 7], enabled: false, gentleWake: false, snoozeMinutes: 5 })])
    expect(JSON.parse(cap.sync.mock.calls[0]![0].alarms)).toEqual([
      { id: 7, hour: 6, minute: 5, label: 'Йога', days: [6, 7], enabled: false, gentle: false, snoozeMinutes: 5 },
    ])
  })

  it('весь список уходит в исходном порядке, включая выключенные', async () => {
    goAndroid()
    await syncNativeAlarms([alarm({ id: 3, enabled: false }), alarm({ id: 1 }), alarm({ id: 2, days: [] })])
    const sent = JSON.parse(cap.sync.mock.calls[0]![0].alarms)
    expect(sent.map((a: { id: number }) => a.id)).toEqual([3, 1, 2])
    expect(sent[0].enabled).toBe(false)
    expect(sent[2].days).toEqual([])
  })

  it('пустой список тоже отправляется («[]»): так Android снимает все системные будильники', async () => {
    goAndroid()
    await syncNativeAlarms([])
    expect(cap.sync.mock.calls[0]![0].alarms).toBe('[]')
  })

  it('кириллица и кавычки в названии не ломают JSON', async () => {
    goAndroid()
    const label = 'Проснуться "рано" и \\ слэш\nперенос'
    await syncNativeAlarms([alarm({ label })])
    expect(JSON.parse(cap.sync.mock.calls[0]![0].alarms)[0].label).toBe(label)
  })

  it('ошибка плагина логируется и наружу не вылетает', async () => {
    goAndroid()
    cap.sync.mockRejectedValue(new Error('плагин не отвечает'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(syncNativeAlarms([alarm()])).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledTimes(1)
  })

  it('синхронное исключение внутри плагина тоже не вылетает', async () => {
    goAndroid()
    cap.sync.mockImplementation(() => {
      throw new Error('мост сломан')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(syncNativeAlarms([alarm()])).resolves.toBeUndefined()
  })
})

describe('ensureAlarmPermissions', () => {
  it('вне Android разрешения не нужны: true без обращения к плагину', async () => {
    expect(await ensureAlarmPermissions()).toBe(true)
    expect(cap.checkPermissions).not.toHaveBeenCalled()
  })

  it('разрешение уже есть: true, повторно не спрашиваем', async () => {
    goAndroid()
    expect(await ensureAlarmPermissions()).toBe(true)
    expect(cap.requestPermissions).not.toHaveBeenCalled()
  })

  it.each([['prompt'], ['prompt-with-rationale'], ['denied']])('состояние «%s»: спрашиваем, выдали → true', async (state) => {
    goAndroid()
    cap.checkPermissions.mockResolvedValue({ display: state })
    cap.requestPermissions.mockResolvedValue({ display: 'granted' })
    expect(await ensureAlarmPermissions()).toBe(true)
    expect(cap.requestPermissions).toHaveBeenCalledTimes(1)
  })

  it('спросили, отказали → false', async () => {
    goAndroid()
    cap.checkPermissions.mockResolvedValue({ display: 'prompt' })
    cap.requestPermissions.mockResolvedValue({ display: 'denied' })
    expect(await ensureAlarmPermissions()).toBe(false)
  })

  it('плагин бросает исключение → false, без падения', async () => {
    goAndroid()
    cap.checkPermissions.mockRejectedValue(new Error('нет плагина'))
    expect(await ensureAlarmPermissions()).toBe(false)
  })

  it('запрос разрешения бросает исключение → false', async () => {
    goAndroid()
    cap.checkPermissions.mockResolvedValue({ display: 'prompt' })
    cap.requestPermissions.mockRejectedValue(new Error('диалог закрыт'))
    expect(await ensureAlarmPermissions()).toBe(false)
  })
})

describe('readAlarmStatus', () => {
  it.each([
    ['браузер', false, 'web'],
    ['iPhone', true, 'ios'],
  ])('вне Android (%s) → null без обращения к плагину', async (_n, native, platform) => {
    cap.isNative = native
    cap.platform = platform
    expect(await readAlarmStatus()).toBeNull()
    expect(cap.status).not.toHaveBeenCalled()
  })

  it('на Android отдаёт ответ плагина как есть', async () => {
    goAndroid()
    cap.status.mockResolvedValue({ notifications: false, fullScreenIntent: true })
    expect(await readAlarmStatus()).toEqual({ notifications: false, fullScreenIntent: true })
  })

  it('плагин бросает исключение → null', async () => {
    goAndroid()
    cap.status.mockRejectedValue(new Error('сбой'))
    expect(await readAlarmStatus()).toBeNull()
  })
})
