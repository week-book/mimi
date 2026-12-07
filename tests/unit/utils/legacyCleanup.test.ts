import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeStorage } from '../../nuxt/helpers/fakeStorage'
import { cleanUpRemovedSleep } from '~/utils/legacyCleanup'

const cap = vi.hoisted(() => ({
  native: true,
  platform: 'android',
  cancel: vi.fn(),
  deleteChannel: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => cap.native, getPlatform: () => cap.platform },
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { cancel: cap.cancel, deleteChannel: cap.deleteChannel },
}))

const SETTINGS = 'mimi:sleep:v1'
const DONE = 'mimi:cleanup:sleep-removed'
let ls: FakeStorage

beforeEach(() => {
  ls = new FakeStorage()
  // в окружении node окна нет: подставляем минимальное, с нашим хранилищем
  vi.stubGlobal('window', { localStorage: ls })
  cap.native = true
  cap.platform = 'android'
  cap.cancel.mockReset().mockResolvedValue(undefined)
  cap.deleteChannel.mockReset().mockResolvedValue(undefined)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('cleanUpRemovedSleep', () => {
  it('запись была: снимает напоминание и канал, удаляет ключ, ставит отметку', async () => {
    ls.seed(SETTINGS, { bedHour: 22, reminderOn: true })
    await cleanUpRemovedSleep()
    expect(cap.cancel).toHaveBeenCalledWith({ notifications: [{ id: 3001 }, { id: 3002 }] })
    expect(cap.deleteChannel).toHaveBeenCalledWith({ id: 'mimi-sleep-v1' })
    expect(ls.peek(SETTINGS)).toBeNull()
    expect(ls.peek(DONE)).toBe('1')
  })

  it('записи не было: напоминание всё равно снимается (оно ставилось по умолчанию)', async () => {
    await cleanUpRemovedSleep()
    expect(cap.cancel).toHaveBeenCalledTimes(1)
    expect(ls.peek(DONE)).toBe('1')
  })

  it('хранилище недоступно: отмена выполняется, ошибок наружу нет', async () => {
    ls.failGet = true
    ls.failSet = true
    await expect(cleanUpRemovedSleep()).resolves.toBeUndefined()
    expect(cap.cancel).toHaveBeenCalledTimes(1)
  })

  it('второй запуск ничего не делает', async () => {
    await cleanUpRemovedSleep()
    cap.cancel.mockClear()
    cap.deleteChannel.mockClear()
    await cleanUpRemovedSleep()
    expect(cap.cancel).not.toHaveBeenCalled()
    expect(cap.deleteChannel).not.toHaveBeenCalled()
  })

  it('отмена не удалась: ключ удалён, отметки нет, следующий запуск повторит', async () => {
    ls.seed(SETTINGS, { reminderOn: true })
    cap.cancel.mockRejectedValueOnce(new Error('плагин недоступен'))
    await cleanUpRemovedSleep()
    expect(ls.peek(SETTINGS)).toBeNull()
    expect(ls.peek(DONE)).toBeNull()
    await cleanUpRemovedSleep()
    expect(cap.cancel).toHaveBeenCalledTimes(2)
    expect(ls.peek(DONE)).toBe('1')
  })

  it('в браузере уведомлений нет: только чистка хранилища', async () => {
    cap.native = false
    ls.seed(SETTINGS, { reminderOn: true })
    await cleanUpRemovedSleep()
    expect(cap.cancel).not.toHaveBeenCalled()
    expect(ls.peek(SETTINGS)).toBeNull()
    expect(ls.peek(DONE)).toBe('1')
  })

  it('не на Android канал не удаляется', async () => {
    cap.platform = 'ios'
    await cleanUpRemovedSleep()
    expect(cap.cancel).toHaveBeenCalledTimes(1)
    expect(cap.deleteChannel).not.toHaveBeenCalled()
  })
})
