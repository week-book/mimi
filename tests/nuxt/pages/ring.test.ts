import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { installFakeStorage } from '../helpers/fakeStorage'

// Экран звонка и прощальный кадр (Спринт 22): приложение открыл сам звонок → «Хорошего дня» и сворачивание.

const cap = vi.hoisted(() => ({
  plugin: {
    sync: vi.fn(),
    dismiss: vi.fn(),
    snooze: vi.fn(),
    getRinging: vi.fn(),
    leaveApp: vi.fn(),
    setTimer: vi.fn(),
    cancelTimer: vi.fn(),
    consumeFired: vi.fn(),
    addListener: vi.fn(),
  },
  replace: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
  registerPlugin: () => cap.plugin,
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), cancel: vi.fn(), schedule: vi.fn() },
}))

let wrapper: VueWrapper | null = null

beforeEach(() => {
  // сторож маршрутов, который запустил плагин приложения, здесь мешает: переходы экрана проверяем сами
  stopAlarmRuntime()
  vi.useFakeTimers()
  installFakeStorage()
  cap.replace.mockReset().mockResolvedValue(undefined)
  cap.plugin.consumeFired.mockReset().mockResolvedValue({ ids: [] })
  cap.plugin.sync.mockReset().mockResolvedValue({ count: 0 })
  cap.plugin.addListener.mockReset().mockResolvedValue({ remove: vi.fn() })
  for (const fn of [cap.plugin.dismiss, cap.plugin.snooze, cap.plugin.leaveApp, cap.plugin.setTimer, cap.plugin.cancelTimer]) fn.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  // общее состояние звонка живёт между тестами: чистим
  const ringer = useRinger()
  ringer.applyNative({ ringing: false })
  ringer.farewell.value = null
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function ringWith(openedByRing: boolean, snoozeMinutes = 5) {
  // приложение при старте само спрашивает Android про звонок, поэтому ответ должен быть полным
  cap.plugin.getRinging
    .mockReset()
    .mockResolvedValue({ ringing: true, id: 1, label: 'Работа', hour: 7, minute: 30, snoozeMinutes, openedByRing })
  useRinger().applyNative({ ringing: true, id: 1, label: 'Работа', hour: 7, minute: 30, snoozeMinutes })
  wrapper = await mountSuspended((await import('~/pages/ring.vue')).default)
  // настоящий роутер Nuxt, но переходы только записываем (ставим после монтирования: mountSuspended сам делает replace)
  vi.spyOn(useRouter(), 'replace').mockImplementation(cap.replace)
  return wrapper
}

const flush = async () => {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}

describe('экран звонка: прощальный кадр', () => {
  it('приложение открыл звонок: после «Выключить» кадр «Хорошего дня», через 2 с «Часы» и сворачивание', async () => {
    const w = await ringWith(true)
    await w.find('.ring__wake').trigger('click')
    await flush()
    expect(w.text()).toContain('Хорошего дня')
    expect(w.text()).toContain('Будильник выключен')
    expect(w.text()).toContain('Приложение закроется само')
    expect(w.find('.ring__wake').exists()).toBe(false)
    expect(cap.replace).not.toHaveBeenCalledWith('/') // экран держится, пока идёт кадр
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(FAREWELL_MS - 1)
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await flush()
    expect(cap.replace).toHaveBeenCalledWith('/')
    expect(cap.plugin.leaveApp).toHaveBeenCalledTimes(1)
    expect(useRinger().farewell.value).toBeNull()
  })

  it('«Отложить» говорит, на сколько отложено', async () => {
    const w = await ringWith(true, 10)
    await w.find('.ring__more').trigger('click')
    await flush()
    expect(w.text()).toContain('Отложено на 10 мин')
    expect(w.text()).toContain('Хорошего дня')
    expect(cap.plugin.snooze).toHaveBeenCalledTimes(1)
  })

  it('человек был в приложении сам: кадра нет, приложение не сворачивается', async () => {
    const w = await ringWith(false)
    await w.find('.ring__wake').trigger('click')
    await flush()
    expect(w.text()).not.toContain('Хорошего дня')
    await vi.advanceTimersByTimeAsync(FAREWELL_MS * 3)
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
  })

  it('уход со страницы во время кадра гасит таймер: сворачивание не вызывается дважды', async () => {
    const w = await ringWith(true)
    await w.find('.ring__wake').trigger('click')
    await flush()
    w.unmount()
    wrapper = null
    await vi.advanceTimersByTimeAsync(FAREWELL_MS * 2)
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled()
  })
})
