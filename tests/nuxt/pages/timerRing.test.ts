import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { resetCountdown, useCountdown } from '~/composables/useCountdown'
import { stopCountdownRuntime } from '~/composables/useCountdownRuntime'
import { saveAppSettings } from '~/utils/appSettings'
import { installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage } from '../helpers/fakeStorage'

// Звонок таймера (Спринт 27): экран «Время вышло», «Готово», «Ещё раз», сворачивание, если приложение открыл звонок.
const cap = vi.hoisted(() => ({
  native: false,
  plugin: { setTimer: vi.fn(), cancelTimer: vi.fn(), dismiss: vi.fn(), getRinging: vi.fn(), leaveApp: vi.fn(), addListener: vi.fn() },
  replace: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => cap.native, getPlatform: () => (cap.native ? 'android' : 'web') },
  registerPlugin: () => cap.plugin,
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), cancel: vi.fn(), schedule: vi.fn() },
}))

let wrapper: VueWrapper | null = null
const START = new Date(2026, 2, 10, 7, 42, 0)
const flush = async () => {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}
const button = (text: RegExp | string) => wrapper!.findAll('button').find((b) => (typeof text === 'string' ? b.text() === text : text.test(b.text())))!

/** Таймер на `minutes` минут, время вышло, открыт экран звонка */
async function ringing(minutes = 10) {
  useCountdown().selected.value = minutes * 60
  useCountdown().start()
  await vi.advanceTimersByTimeAsync(minutes * 60_000 + 100)
  useCountdown().check()
  wrapper = await mountSuspended((await import('~/pages/timer-ring.vue')).default)
  // настоящий роутер Nuxt, но переходы только записываем (ставим после монтирования: mountSuspended сам делает replace)
  vi.spyOn(useRouter(), 'replace').mockImplementation(cap.replace)
  await flush()
  cap.replace.mockClear()
  return wrapper
}

beforeEach(() => {
  stopCountdownRuntime()
  vi.useFakeTimers()
  vi.setSystemTime(START)
  installFakeAudio()
  installFakeStorage()
  cap.native = false
  cap.replace.mockReset().mockResolvedValue(undefined)
  for (const fn of Object.values(cap.plugin)) fn.mockReset().mockResolvedValue(undefined)
  cap.plugin.getRinging.mockResolvedValue({ ringing: false })
  cap.plugin.addListener.mockResolvedValue({ remove: vi.fn() })
  saveAppSettings({ timeFormat: '24' })
  resetCountdown()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  useAlarmMelody().stop()
  resetCountdown()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('экран звонка таймера', () => {
  it('тексты макета: срок, «Время вышло», во сколько закончилось, две кнопки', async () => {
    const w = await ringing()
    expect(w.text()).toContain('Таймер · 10 мин')
    expect(w.find('h1').text()).toBe('Время вышло')
    expect(w.text()).toContain('Закончилось в 07:52')
    expect(w.text()).toContain('Можно отсчитать ещё раз')
    expect(button('Готово')).toBeDefined()
    expect(button('Ещё раз на 10 мин')).toBeDefined()
  })

  it('время в 12-часовом формате', async () => {
    saveAppSettings({ timeFormat: '12' })
    const w = await ringing()
    expect(w.text()).toContain('Закончилось в 7:52 AM')
  })

  it('срок в кнопке и подписи тот же, что у таймера', async () => {
    const w = await ringing(90)
    expect(w.text()).toContain('Таймер · 1 ч 30 мин')
    expect(button(/^Ещё раз на/).text()).toBe('Ещё раз на 1 ч 30 мин')
  })

  it('звук идёт, пока не ответили (браузер)', async () => {
    await ringing()
    expect(useAlarmMelody().playing.value).toBe(true)
  })

  it('«Готово»: таймер снова «выбран», звук стих, уходим на «Таймер»', async () => {
    const w = await ringing()
    await button('Готово').trigger('click')
    await flush()
    expect(useCountdown().status.value).toBe('idle')
    expect(useAlarmMelody().playing.value).toBe(false)
    expect(cap.replace).toHaveBeenCalledWith('/timer')
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled()
    expect(w.exists()).toBe(true)
  })

  it('«Ещё раз»: тот же срок с этого момента, звук стих', async () => {
    await ringing(10)
    await vi.advanceTimersByTimeAsync(20_000)
    await button(/^Ещё раз/).trigger('click')
    await flush()
    expect(useCountdown().status.value).toBe('running')
    expect(useCountdown().remaining()).toBe(600_000)
    expect(useAlarmMelody().playing.value).toBe(false)
    expect(cap.replace).toHaveBeenCalledWith('/timer')
  })

  it('открыли экран без звонка (перезагрузили страницу): уходим на «Таймер»', async () => {
    wrapper = await mountSuspended((await import('~/pages/timer-ring.vue')).default)
    vi.spyOn(useRouter(), 'replace').mockImplementation(cap.replace)
    cap.replace.mockClear()
    wrapper.unmount()
    vi.spyOn(useRouter(), 'replace').mockImplementation(cap.replace)
    wrapper = await mountSuspended((await import('~/pages/timer-ring.vue')).default)
    await flush()
    expect(cap.replace).toHaveBeenCalledWith('/timer')
  })

  it('«Назад» и сторож маршрутов тут ни при чём: экран звонка есть в карте «Назад» как «остаться»', async () => {
    const { resolveBack } = await import('~/utils/backNavigation')
    expect(resolveBack('/timer-ring')).toEqual({ type: 'stay' })
  })
})

describe('экран звонка таймера на Android', () => {
  beforeEach(() => {
    cap.native = true
  })

  it('звонок открыл приложение: после «Готово» оно сворачивается, без кадра прощания', async () => {
    const w = await ringing()
    useCountdown().applyNativeRing({ ringing: true })
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, kind: 'timer', openedByRing: true })
    await button('Готово').trigger('click')
    await flush()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
    expect(cap.replace).toHaveBeenCalledWith('/timer')
    expect(cap.plugin.leaveApp).toHaveBeenCalledTimes(1)
    expect(w.text()).not.toContain('Хорошего дня') // прощание только у будильника
  })

  it('звонок открыл приложение: «Ещё раз» запускает таймер и тоже сворачивает', async () => {
    await ringing()
    useCountdown().applyNativeRing({ ringing: true })
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, kind: 'timer', openedByRing: true })
    await button(/^Ещё раз/).trigger('click')
    await flush()
    expect(useCountdown().status.value).toBe('running')
    expect(cap.plugin.setTimer).toHaveBeenLastCalledWith({ endAt: Date.now() + 600_000, seconds: 600 })
    expect(cap.plugin.leaveApp).toHaveBeenCalledTimes(1)
  })

  it('человек был в приложении сам: звонок выключен, приложение остаётся открытым', async () => {
    await ringing()
    useCountdown().applyNativeRing({ ringing: true })
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, kind: 'timer', openedByRing: false })
    await button('Готово').trigger('click')
    await flush()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled()
  })

  it('мелодию на Android не играет страница: её ведёт сервис', async () => {
    await ringing()
    expect(useAlarmMelody().playing.value).toBe(false)
  })
})
