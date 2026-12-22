import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import TimerPage from '~/pages/timer.vue'
import TimeWheel from '~/components/TimeWheel.vue'
import { resetCountdown, useCountdown } from '~/composables/useCountdown'
import { stopCountdownRuntime } from '~/composables/useCountdownRuntime'
import { saveAppSettings } from '~/utils/appSettings'
import { setHapticsEnabled } from '~/utils/haptics'
import { installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage } from '../helpers/fakeStorage'

// Вкладка «Таймер» (Спринт 27): выбор времени, отсчёт, пауза, «Сбросить», отклик на «Старт».
const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
mockNuxtImport('useUiSounds', () => () => sounds)

const buzz = vi.fn()
let wrapper: VueWrapper | null = null
const START = new Date(2026, 2, 10, 7, 42, 0)

const mount = async () => (wrapper = await mountSuspended(TimerPage, { attachTo: document.body }))
const wheels = () => wrapper!.findAll('[role="spinbutton"]').map((w) => Number(w.attributes('aria-valuenow')))
const button = (text: string) => wrapper!.findAll('button').find((b) => b.text() === text)!
const flush = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
  vi.clearAllMocks()
  installFakeAudio()
  installFakeStorage()
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: buzz })
  vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(() => {})
  setHapticsEnabled(true)
  saveAppSettings({ timeFormat: '24' })
  stopCountdownRuntime() // сторож маршрутов мешает: переходы экрана проверяем сами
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

describe('«Таймер»: выбор времени', () => {
  it('три барабана, пять минут по умолчанию, быстрые значения, «Старт»', async () => {
    await mount()
    expect(wrapper!.text()).toContain('Сколько отсчитать?')
    expect(wrapper!.findAllComponents(TimeWheel)).toHaveLength(3)
    expect(wheels()).toEqual([0, 5, 0])
    const chips = wrapper!.findAll('.chip').map((c) => [c.text(), c.attributes('aria-pressed')])
    expect(chips).toEqual([['1 мин', 'false'], ['5 мин', 'true'], ['10 мин', 'false'], ['15 мин', 'false']])
    expect(button('Старт').attributes('disabled')).toBeUndefined()
  })

  it('быстрое значение ставит барабаны', async () => {
    await mount()
    await wrapper!.findAll('.chip')[3]!.trigger('click')
    await flush()
    expect(wheels()).toEqual([0, 15, 0])
    expect(useCountdown().selected.value).toBe(900)
  })

  it('своё значение на барабанах снимает отметку с быстрых', async () => {
    await mount()
    wrapper!.findAllComponents(TimeWheel)[2]!.vm.$emit('update:modelValue', 30)
    await flush()
    expect(wrapper!.findAll('.chip').every((c) => c.attributes('aria-pressed') === 'false')).toBe(true)
    expect(useCountdown().selected.value).toBe(330)
  })

  it('все барабаны на нуле: «Старт» не нажать, а срок не сбрасывается в секунду', async () => {
    await mount()
    wrapper!.findAllComponents(TimeWheel)[1]!.vm.$emit('update:modelValue', 0)
    await flush()
    expect(button('Старт').attributes('disabled')).toBeDefined()
    await button('Старт').trigger('click')
    expect(useCountdown().status.value).toBe('idle')
    expect(wheels()).toEqual([0, 0, 0])
  })

  it('срок с прошлого раза восстановлен', async () => {
    useCountdown().selected.value = 3725 // 1:02:05
    await mount()
    expect(wheels()).toEqual([1, 2, 5])
  })
})

describe('«Таймер»: идёт, пауза, сброс', () => {
  async function started(minutes = 10) {
    await mount()
    await wrapper!.findAll('.chip').find((c) => c.text() === `${minutes} мин`)!.trigger('click')
    await flush()
    await button('Старт').trigger('click')
    await flush()
  }

  it('«Старт»: отсчёт, срок и во сколько закончится', async () => {
    await started()
    expect(wrapper!.text()).toContain('Идёт отсчёт')
    expect(wrapper!.find('[role="timer"]').text()).toBe('10:00')
    expect(wrapper!.text()).toContain('из 10 мин')
    expect(wrapper!.text()).toContain('Закончится в 07:52')
    expect(wrapper!.find('[role="spinbutton"]').exists()).toBe(false)
    expect(button('Пауза')).toBeDefined()
    expect(button('Сбросить')).toBeDefined()
  })

  it('время закончится в 12-часовом формате с AM/PM', async () => {
    saveAppSettings({ timeFormat: '12' })
    await started()
    expect(wrapper!.text()).toContain('Закончится в 7:52 AM')
  })

  it('отсчёт обновляется каждую секунду', async () => {
    await started()
    // экран обновляется по общему тику useNow: он срабатывает чуть позже границы секунды
    await vi.advanceTimersByTimeAsync(1_010)
    expect(wrapper!.find('[role="timer"]').text()).toBe('09:59')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(wrapper!.find('[role="timer"]').text()).toBe('08:59')
  })

  it('кольцо убывает вместе с остатком', async () => {
    await started()
    const arc = () => Number(wrapper!.find('.dial__arc').attributes('stroke-dasharray')!.split(' ')[0])
    const full = arc()
    await vi.advanceTimersByTimeAsync(300_000)
    expect(Math.abs(arc() - full / 2)).toBeLessThan(2) // не точнее секунды тика: 1 с это 1,2 из 741
  })

  it('пауза: остаток стоит, кнопка «Продолжить», подпись «Время остановлено»', async () => {
    await started()
    await vi.advanceTimersByTimeAsync(272_000)
    await button('Пауза').trigger('click')
    await flush()
    expect(wrapper!.text()).toContain('На паузе')
    expect(wrapper!.text()).toContain('Время остановлено')
    expect(wrapper!.find('[role="timer"]').text()).toBe('05:28')
    await vi.advanceTimersByTimeAsync(120_000)
    expect(wrapper!.find('[role="timer"]').text()).toBe('05:28')

    await button('Продолжить').trigger('click')
    await flush()
    await vi.advanceTimersByTimeAsync(28_000)
    expect(wrapper!.find('[role="timer"]').text()).toMatch(/^(05:00|05:01)$/) // тик экрана отстаёт не больше чем на секунду
    expect(wrapper!.text()).toContain('Идёт отсчёт')
  })

  it('«Сбросить»: снова выбор времени, на барабанах прежний срок', async () => {
    await started(15)
    await vi.advanceTimersByTimeAsync(30_000)
    await button('Сбросить').trigger('click')
    await flush()
    expect(wrapper!.text()).toContain('Сколько отсчитать?')
    expect(wheels()).toEqual([0, 15, 0])
    expect(useCountdown().status.value).toBe('idle')
  })

  it('открыли вкладку, пока таймер идёт: сразу виден отсчёт', async () => {
    useCountdown().selected.value = 120
    useCountdown().start()
    await vi.advanceTimersByTimeAsync(20_000)
    await mount()
    expect(wrapper!.find('[role="timer"]').text()).toBe('01:40')
  })

  it('отсчёт длиннее часа показывается с часами', async () => {
    useCountdown().selected.value = 3725
    useCountdown().start()
    await mount()
    expect(wrapper!.find('[role="timer"]').text()).toBe('1:02:05')
    expect(wrapper!.text()).toContain('из 1 ч 2 мин 5 с')
  })
})

describe('«Таймер»: отклик', () => {
  it('«Старт»: один звук success и вибрация успеха, второго звука нет', async () => {
    await mount()
    sounds.tap.mockClear()
    await button('Старт').trigger('click')
    expect(sounds.success).toHaveBeenCalledTimes(1)
    expect(sounds.tap).not.toHaveBeenCalled()
    expect(buzz).toHaveBeenCalledTimes(1)
    expect(buzz).toHaveBeenCalledWith([10, 30, 10])
  })

  it('«Пауза» и «Сбросить» откликаются как обычные кнопки', async () => {
    await mount()
    await button('Старт').trigger('click')
    await flush()
    sounds.tap.mockClear()
    await button('Пауза').trigger('click')
    expect(sounds.tap).toHaveBeenCalledTimes(1)
    await button('Сбросить').trigger('click')
    expect(sounds.tap).toHaveBeenCalledTimes(2)
    expect(sounds.success).toHaveBeenCalledTimes(1) // только от «Старт»
  })

  it('быстрое значение откликается как чип', async () => {
    await mount()
    await wrapper!.findAll('.chip')[0]!.trigger('click')
    expect(sounds.select).toHaveBeenCalledTimes(1)
  })
})
