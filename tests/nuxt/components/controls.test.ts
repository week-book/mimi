import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ChipSelect from '~/components/ChipSelect.vue'
import NumberStepper from '~/components/NumberStepper.vue'
import RangeSlider from '~/components/RangeSlider.vue'
import { vModel } from '../helpers/vModel'

describe('ChipSelect', () => {
  const options = [
    { value: 5, label: '5 мин' },
    { value: 10, label: '10 мин' },
    { value: 15, label: '15 мин' },
  ]

  async function mountChips<T extends string | number>(initial: T, opts: { value: T; label: string }[] = options as never) {
    const m = vModel<string | number>(initial)
    const wrapper = await mountSuspended(ChipSelect, { props: { ...m.props, label: 'Длительность', options: opts } })
    m.attach(wrapper)
    return { wrapper, m }
  }

  it('рисует по кнопке на каждый вариант, в группе с подписью', async () => {
    const { wrapper } = await mountChips(5)
    expect(wrapper.findAll('button').map((b) => b.text())).toEqual(['5 мин', '10 мин', '15 мин'])
    expect(wrapper.attributes('role')).toBe('group')
    expect(wrapper.attributes('aria-label')).toBe('Длительность')
    expect(wrapper.findAll('button').every((b) => b.attributes('type') === 'button')).toBe(true)
  })

  it('выбран ровно один вариант: aria-pressed и класс', async () => {
    const { wrapper } = await mountChips(10)
    const btns = wrapper.findAll('button')
    expect(btns.map((b) => b.attributes('aria-pressed'))).toEqual(['false', 'true', 'false'])
    expect(btns.map((b) => b.classes().includes('chip--on'))).toEqual([false, true, false])
  })

  it('значение, которого нет в списке: не выбран никто', async () => {
    const { wrapper } = await mountChips(99)
    expect(wrapper.findAll('button').every((b) => b.attributes('aria-pressed') === 'false')).toBe(true)
  })

  it('клик выбирает вариант и отдаёт его значение (число остаётся числом)', async () => {
    const { wrapper, m } = await mountChips(5)
    await wrapper.findAll('button')[2]!.trigger('click')
    expect(m.log).toEqual([15])
    expect(typeof m.log[0]).toBe('number')
    expect(wrapper.findAll('button').map((b) => b.attributes('aria-pressed'))).toEqual(['false', 'false', 'true'])
  })

  it('работает и со строковыми значениями', async () => {
    const strings = [
      { value: 'off', label: 'Без сигнала' },
      { value: 'tone', label: 'Тон' },
    ]
    const { wrapper, m } = await mountChips('off', strings)
    await wrapper.findAll('button')[1]!.trigger('click')
    expect(m.log).toEqual(['tone'])
  })

  it('число 5 и строка "5" не одно и то же (сравнение строгое)', async () => {
    const { wrapper } = await mountChips('5')
    expect(wrapper.findAll('button').every((b) => b.attributes('aria-pressed') === 'false')).toBe(true)
    expect(wrapper.findAll('button').some((b) => b.classes().includes('chip--on'))).toBe(false)
  })

  it('клик по уже выбранному варианту не снимает выбор', async () => {
    const { wrapper } = await mountChips(10)
    await wrapper.findAll('button')[1]!.trigger('click')
    expect(wrapper.findAll('button')[1]!.attributes('aria-pressed')).toBe('true')
  })

  it('пустой список вариантов не падает', async () => {
    const { wrapper } = await mountChips(1, [])
    expect(wrapper.findAll('button')).toHaveLength(0)
  })
})

describe('NumberStepper', () => {
  async function mountStepper(initial: number, min = 1, max = 10) {
    const m = vModel(initial)
    const wrapper = await mountSuspended(NumberStepper, { props: { ...m.props, label: 'Вдох', min, max } })
    m.attach(wrapper)
    return { wrapper, m }
  }
  const minus = (w: Awaited<ReturnType<typeof mountStepper>>['wrapper']) => w.find('[aria-label="Вдох: меньше"]')
  const plus = (w: Awaited<ReturnType<typeof mountStepper>>['wrapper']) => w.find('[aria-label="Вдох: больше"]')

  it('показывает подпись и значение с «сек»', async () => {
    const { wrapper } = await mountStepper(4)
    expect(wrapper.text()).toContain('Вдох')
    expect(wrapper.find('.stepper__value').text()).toBe('4 сек')
  })

  it('кнопки подписаны для скринридера, значение объявляется через aria-live', async () => {
    const { wrapper } = await mountStepper(4)
    expect(minus(wrapper).exists()).toBe(true)
    expect(plus(wrapper).exists()).toBe(true)
    expect(wrapper.find('.stepper__value').attributes('aria-live')).toBe('polite')
  })

  it('«+» прибавляет 1, «−» вычитает 1', async () => {
    const { wrapper, m } = await mountStepper(4)
    await plus(wrapper).trigger('click')
    await minus(wrapper).trigger('click')
    await minus(wrapper).trigger('click')
    expect(m.log).toEqual([5, 4, 3])
    expect(wrapper.find('.stepper__value').text()).toBe('3 сек')
  })

  it('на нижней границе «−» отключена и значение не уходит ниже min', async () => {
    const { wrapper, m } = await mountStepper(1)
    expect(minus(wrapper).attributes('disabled')).toBeDefined()
    expect(plus(wrapper).attributes('disabled')).toBeUndefined()
    await minus(wrapper).trigger('click')
    expect(m.log).toEqual([])
  })

  it('на верхней границе «+» отключена и значение не уходит выше max', async () => {
    const { wrapper, m } = await mountStepper(10)
    expect(plus(wrapper).attributes('disabled')).toBeDefined()
    expect(minus(wrapper).attributes('disabled')).toBeUndefined()
    await plus(wrapper).trigger('click')
    expect(m.log).toEqual([])
  })

  it('доходит до границы и останавливается', async () => {
    const { wrapper, m } = await mountStepper(8)
    for (let i = 0; i < 5; i++) await plus(wrapper).trigger('click')
    expect(m.log).toEqual([9, 10])
    expect(plus(wrapper).attributes('disabled')).toBeDefined()
  })

  it('кнопка снова включается, когда ушли с границы', async () => {
    const { wrapper } = await mountStepper(1)
    await plus(wrapper).trigger('click')
    expect(minus(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('значение вне границ (из испорченных данных) приводится к границе первым же кликом', async () => {
    const { wrapper, m } = await mountStepper(50, 1, 10)
    await minus(wrapper).trigger('click')
    expect(m.log).toEqual([10])
  })

  it('границы min = max: обе кнопки отключены', async () => {
    const { wrapper } = await mountStepper(5, 5, 5)
    expect(minus(wrapper).attributes('disabled')).toBeDefined()
    expect(plus(wrapper).attributes('disabled')).toBeDefined()
  })
})

describe('RangeSlider', () => {
  async function mountSlider(initial: number, extra: Record<string, unknown> = {}) {
    const m = vModel(initial)
    const wrapper = await mountSuspended(RangeSlider, { props: { ...m.props, label: 'Громкость', ...extra } })
    m.attach(wrapper)
    return { wrapper, m }
  }
  const input = (w: Awaited<ReturnType<typeof mountSlider>>['wrapper']) => w.find('input').element as HTMLInputElement

  it('это input type="range" с подписью', async () => {
    const { wrapper } = await mountSlider(0.5)
    expect(wrapper.find('input').attributes('type')).toBe('range')
    expect(wrapper.find('input').attributes('aria-label')).toBe('Громкость')
  })

  it('значения по умолчанию: 0…1, шаг 0.01, не отключён', async () => {
    const { wrapper } = await mountSlider(0.5)
    const el = wrapper.find('input')
    expect(el.attributes('min')).toBe('0')
    expect(el.attributes('max')).toBe('1')
    expect(el.attributes('step')).toBe('0.01')
    expect(el.attributes('disabled')).toBeUndefined()
  })

  it('min, max, step и disabled передаются в input', async () => {
    const { wrapper } = await mountSlider(30, { min: 1, max: 180, step: 1, disabled: true })
    const el = wrapper.find('input')
    expect(el.attributes('min')).toBe('1')
    expect(el.attributes('max')).toBe('180')
    expect(el.attributes('step')).toBe('1')
    expect(el.attributes('disabled')).toBeDefined()
  })

  it('показывает текущее значение из v-model', async () => {
    const { wrapper } = await mountSlider(0.7)
    expect(input(wrapper).value).toBe('0.7')
  })

  it('движение ползунка отдаёт число (не строку) в v-model', async () => {
    const { wrapper, m } = await mountSlider(0.5)
    await wrapper.find('input').setValue('0.25')
    expect(m.log).toEqual([0.25])
    expect(typeof m.log[0]).toBe('number')
  })

  it('значение, изменённое снаружи, двигает ползунок', async () => {
    const { wrapper } = await mountSlider(0.2)
    await wrapper.setProps({ modelValue: 0.9 })
    expect(input(wrapper).value).toBe('0.9')
  })

  it('заполнение дорожки (--fill) считается от min до max', async () => {
    const { wrapper } = await mountSlider(0.25)
    expect(wrapper.find('input').attributes('style')).toContain('--fill: 25%')
  })

  it('--fill с нестандартными границами: середина диапазона 1…180 даёт 50%', async () => {
    const { wrapper } = await mountSlider(90.5, { min: 1, max: 180, step: 0.5 })
    expect(wrapper.find('input').attributes('style')).toContain('--fill: 50%')
  })

  it('--fill на концах: 0% и 100%', async () => {
    const { wrapper } = await mountSlider(0)
    expect(wrapper.find('input').attributes('style')).toContain('--fill: 0%')
    await wrapper.setProps({ modelValue: 1 })
    expect(wrapper.find('input').attributes('style')).toContain('--fill: 100%')
  })

  it('ползунок за пределами диапазона отсекается самим input (браузер держит min и max)', async () => {
    const { wrapper, m } = await mountSlider(0.5)
    await wrapper.find('input').setValue('5')
    expect(m.log).toEqual([1])
  })
})
