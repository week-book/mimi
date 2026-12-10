import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ChipSelect from '~/components/ChipSelect.vue'
import DayPicker from '~/components/DayPicker.vue'
import NumberStepper from '~/components/NumberStepper.vue'
import TimeWheel from '~/components/TimeWheel.vue'
import ToggleSwitch from '~/components/ToggleSwitch.vue'
import { setHapticsEnabled } from '~/utils/haptics'

// Звук вызывается один раз за действие: нажимаем настоящие компоненты, слушатель плагина тот же, что в приложении.
const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
mockNuxtImport('useUiSounds', () => () => sounds)

const buzz = vi.fn()
const calls = () =>
  Object.fromEntries(
    Object.entries(sounds).flatMap(([name, fn]) =>
      'mock' in fn && fn.mock.calls.length ? [[name, fn.mock.calls.length]] : [],
    ),
  )

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: buzz })
  vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(() => {})
  setHapticsEnabled(true)
})
afterEach(() => {
  vi.restoreAllMocks()
})

// attachTo: клик должен дойти до слушателя на document
const mount: typeof mountSuspended = (c, o) => mountSuspended(c, { ...o, attachTo: document.body })

describe('отклик нажатий', () => {
  it('чип: один select и 10 мс', async () => {
    const w = await mount(ChipSelect, { props: { label: 'x', modelValue: 1, options: [{ value: 5, label: '5' }] } })
    await w.find('button').trigger('click')
    expect(calls()).toEqual({ select: 1 })
    expect(buzz.mock.calls).toEqual([[10]])
    w.unmount()
  })

  it('день недели: один select', async () => {
    const w = await mount(DayPicker, { props: { modelValue: [] } })
    await w.find('button').trigger('click')
    expect(calls()).toEqual({ select: 1 })
    w.unmount()
  })

  it('счётчик: один tap и 8 мс', async () => {
    const w = await mount(NumberStepper, { props: { label: 'Вдох', min: 1, max: 20, modelValue: 4 } })
    await w.findAll('button')[1]!.trigger('click')
    expect(calls()).toEqual({ tap: 1 })
    expect(buzz.mock.calls).toEqual([[8]])
    w.unmount()
  })

  it('переключатель: только toggle, без tap', async () => {
    const w = await mount(ToggleSwitch, { props: { label: 'x', modelValue: false } })
    await w.find('button').trigger('click')
    expect(calls()).toEqual({ toggle: 1 })
    expect(buzz.mock.calls).toEqual([[15]])
    w.unmount()
  })

  it('вибрация выключена: звук есть, вибрации нет', async () => {
    setHapticsEnabled(false)
    const w = await mount(DayPicker, { props: { modelValue: [] } })
    await w.find('button').trigger('click')
    expect(calls()).toEqual({ select: 1 })
    expect(buzz).not.toHaveBeenCalled()
    w.unmount()
  })

  it('барабан: тик на шаг стрелкой и щелчком по строке, при открытии и смене значения снаружи тихо', async () => {
    const w = await mount(TimeWheel, { props: { label: 'Часы', max: 24, modelValue: 7 } })
    await w.setProps({ modelValue: 9 })
    expect(sounds.tick).not.toHaveBeenCalled()

    await w.find('.wheel__list').trigger('keydown', { key: 'ArrowDown' })
    expect(calls()).toEqual({ tick: 1 })

    // щелчок по уже выбранной цифре шагом не считается
    await w.find('.wheel__item--on').trigger('click')
    expect(sounds.tick).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('барабан: прокрутка пальцем даёт один тик на новую цифру', async () => {
    const w = await mount(TimeWheel, { props: { label: 'Часы', max: 24, modelValue: 7 } })
    const list = w.find('.wheel__list').element as HTMLElement
    list.scrollTop = (48 + 8 - 1) * 56 // в центре 08 среднего круга
    await w.find('.wheel__list').trigger('scroll')
    await new Promise((r) => setTimeout(r, 200)) // кадр и settle
    expect(sounds.tick).toHaveBeenCalledTimes(1)
    w.unmount()
  })
})
