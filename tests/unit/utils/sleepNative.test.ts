import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SleepSettings } from '~/types'
import {
  hasSleepReminders,
  readSleepPermission,
  requestSleepPermission,
  scheduleSleepTest,
  syncSleepReminder,
} from '~/utils/sleepNative'

const cap = vi.hoisted(() => ({
  isNative: false,
  platform: 'web',
  permission: 'granted' as string | undefined,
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

const settings = (over: Partial<SleepSettings> = {}): SleepSettings => ({
  bedHour: 22,
  bedMinute: 30,
  wakeHour: 7,
  wakeMinute: 30,
  reminderOn: true,
  leadMinutes: 30,
  ...over,
})

const go = (platform: 'android' | 'ios' | 'web', permission = 'granted') => {
  cap.isNative = platform !== 'web'
  cap.platform = platform
  cap.permission = permission
}

beforeEach(() => {
  go('web')
  cap.checkPermissions.mockReset().mockImplementation(async () => ({ display: cap.permission }))
  cap.requestPermissions.mockReset().mockImplementation(async () => ({ display: cap.permission }))
  cap.cancel.mockReset().mockResolvedValue(undefined)
  cap.schedule.mockReset().mockResolvedValue({ notifications: [] })
  cap.createChannel.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('hasSleepReminders', () => {
  it('в браузере и PWA напоминания нет', () => expect(hasSleepReminders()).toBe(false))
  it('в сборке Capacitor (Android и iOS) есть', () => {
    go('android')
    expect(hasSleepReminders()).toBe(true)
    go('ios')
    expect(hasSleepReminders()).toBe(true)
  })
})

describe('readSleepPermission / requestSleepPermission', () => {
  it('вне приложения: «n/a» без обращения к плагину', async () => {
    expect(await readSleepPermission()).toBe('n/a')
    expect(await requestSleepPermission()).toBe('n/a')
    expect(cap.checkPermissions).not.toHaveBeenCalled()
    expect(cap.requestPermissions).not.toHaveBeenCalled()
  })

  it.each([['granted'], ['denied'], ['prompt']])('читает состояние «%s»', async (state) => {
    go('android', state)
    expect(await readSleepPermission()).toBe(state)
    expect(await requestSleepPermission()).toBe(state)
  })

  it('ответ без поля display → «prompt»', async () => {
    go('android')
    cap.permission = undefined // go() с undefined подставил бы значение по умолчанию
    expect(await readSleepPermission()).toBe('prompt')
    expect(await requestSleepPermission()).toBe('prompt')
  })

  it('check бросает исключение → «prompt», request бросает → «denied»', async () => {
    go('android')
    cap.checkPermissions.mockRejectedValue(new Error('сбой'))
    cap.requestPermissions.mockRejectedValue(new Error('сбой'))
    expect(await readSleepPermission()).toBe('prompt')
    expect(await requestSleepPermission()).toBe('denied')
  })
})

describe('syncSleepReminder', () => {
  it('вне приложения ничего не делает и не падает', async () => {
    await expect(syncSleepReminder(settings())).resolves.toBeUndefined()
    expect(cap.cancel).not.toHaveBeenCalled()
    expect(cap.schedule).not.toHaveBeenCalled()
  })

  it('Android: сначала снимает старое, потом ставит новое на каждый день', async () => {
    go('android')
    const order: string[] = []
    cap.cancel.mockImplementation(async () => void order.push('cancel'))
    cap.createChannel.mockImplementation(async () => void order.push('channel'))
    cap.schedule.mockImplementation(async () => void order.push('schedule'))
    await syncSleepReminder(settings({ bedHour: 22, bedMinute: 30, leadMinutes: 30 }))
    expect(order).toEqual(['cancel', 'channel', 'schedule'])
    expect(cap.cancel).toHaveBeenCalledWith({ notifications: [{ id: 3001 }] })
    const n = cap.schedule.mock.calls[0]![0].notifications[0]
    expect(n).toMatchObject({
      id: 3001,
      title: 'Мими: скоро спать',
      channelId: 'mimi-sleep-v1',
      smallIcon: 'ic_stat_moon',
      // только час и минута, без даты: так Android повторяет уведомление каждый день
      schedule: { on: { hour: 22, minute: 0 }, allowWhileIdle: true },
    })
    expect(n.schedule).not.toHaveProperty('at')
    expect(n.schedule).not.toHaveProperty('every')
  })

  it('текст уведомления называет время отбоя, а не время напоминания', async () => {
    go('android')
    await syncSleepReminder(settings({ bedHour: 23, bedMinute: 5, leadMinutes: 60 }))
    const n = cap.schedule.mock.calls[0]![0].notifications[0]
    expect(n.body).toContain('23:05')
    expect(n.schedule.on).toEqual({ hour: 22, minute: 5 })
  })

  it('канал создаётся с важностью 4 и вибрацией', async () => {
    go('android')
    await syncSleepReminder(settings())
    expect(cap.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mimi-sleep-v1', importance: 4, visibility: 1, vibration: true }),
    )
  })

  it('iPhone: каналов нет, но уведомление ставится', async () => {
    go('ios')
    await syncSleepReminder(settings())
    expect(cap.createChannel).not.toHaveBeenCalled()
    expect(cap.schedule).toHaveBeenCalledTimes(1)
  })

  it.each([
    [0, 0, 15, 23, 45],
    [0, 10, 30, 23, 40],
    [0, 0, 60, 23, 0],
    [1, 0, 60, 0, 0],
    [22, 30, 45, 21, 45],
  ])('отбой %i:%i за %i минут → %i:%i', async (bh, bm, lead, rh, rm) => {
    go('android')
    await syncSleepReminder(settings({ bedHour: bh, bedMinute: bm, leadMinutes: lead as 15 }))
    expect(cap.schedule.mock.calls[0]![0].notifications[0].schedule.on).toEqual({ hour: rh, minute: rm })
  })

  it('напоминание выключено: снимает старое и больше ничего (разрешение даже не проверяет)', async () => {
    go('android')
    await syncSleepReminder(settings({ reminderOn: false }))
    expect(cap.cancel).toHaveBeenCalledTimes(1)
    expect(cap.checkPermissions).not.toHaveBeenCalled()
    expect(cap.createChannel).not.toHaveBeenCalled()
    expect(cap.schedule).not.toHaveBeenCalled()
  })

  it.each([['denied'], ['prompt']])('разрешение «%s»: старое снято, нового нет', async (state) => {
    go('android', state)
    await syncSleepReminder(settings())
    expect(cap.cancel).toHaveBeenCalledTimes(1)
    expect(cap.schedule).not.toHaveBeenCalled()
    expect(cap.createChannel).not.toHaveBeenCalled()
  })

  it('разрешение не спрашивает у пользователя (только читает)', async () => {
    go('android', 'prompt')
    await syncSleepReminder(settings())
    expect(cap.requestPermissions).not.toHaveBeenCalled()
  })

  it.each([
    ['cancel', () => cap.cancel],
    ['createChannel', () => cap.createChannel],
    ['schedule', () => cap.schedule],
  ])('%s бросает исключение: ошибка логируется, наружу не вылетает', async (_n, get) => {
    go('android')
    get().mockRejectedValue(new Error('сбой'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(syncSleepReminder(settings())).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledTimes(1)
  })
})

describe('scheduleSleepTest', () => {
  const NOW = new Date('2026-06-15T20:00:00Z')

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })

  it('вне приложения → false, ничего не ставит', async () => {
    expect(await scheduleSleepTest(settings())).toBe(false)
    expect(cap.schedule).not.toHaveBeenCalled()
  })

  it('по умолчанию ставит разовое уведомление через 10 секунд, id отличается от основного', async () => {
    go('android')
    expect(await scheduleSleepTest(settings())).toBe(true)
    const n = cap.schedule.mock.calls[0]![0].notifications[0]
    expect(n.id).toBe(3002)
    expect(n.id).not.toBe(3001) // проба не затирает настоящее напоминание
    expect(n.schedule.at).toEqual(new Date(NOW.getTime() + 10_000))
    expect(n.schedule.allowWhileIdle).toBe(true)
    expect(n.channelId).toBe('mimi-sleep-v1')
  })

  it('своё число секунд', async () => {
    go('android')
    await scheduleSleepTest(settings(), 3)
    expect(cap.schedule.mock.calls[0]![0].notifications[0].schedule.at).toEqual(new Date(NOW.getTime() + 3000))
  })

  it('основное напоминание при пробе не снимается', async () => {
    go('android')
    await scheduleSleepTest(settings())
    expect(cap.cancel).not.toHaveBeenCalled()
  })

  it('спрашивает разрешение (в отличие от sync): выдали → true', async () => {
    go('android', 'prompt')
    cap.requestPermissions.mockResolvedValue({ display: 'granted' })
    expect(await scheduleSleepTest(settings())).toBe(true)
    expect(cap.requestPermissions).toHaveBeenCalledTimes(1)
  })

  it.each([['denied'], ['prompt']])('разрешение «%s» → false, уведомления нет', async (state) => {
    go('android', state)
    expect(await scheduleSleepTest(settings())).toBe(false)
    expect(cap.schedule).not.toHaveBeenCalled()
  })

  it('schedule бросает исключение → false, ошибка в логе', async () => {
    go('android')
    cap.schedule.mockRejectedValue(new Error('сбой'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await scheduleSleepTest(settings())).toBe(false)
    expect(log).toHaveBeenCalledTimes(1)
  })
})
