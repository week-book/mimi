import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import TimeWheel from '~/components/TimeWheel.vue'
import { vModel } from '../helpers/vModel'

// Саму прокрутку барабана (палец, колесо, scroll-snap) здесь не проверяем: в happy-dom нет вёрстки,
// это Спринт 14 в настоящем браузере. Проверяем значения, границы, подписи и то, куда барабан просит прокрутиться.
const ITEM = 56
const CYCLES = 5

let scrollTo: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  scrollTo = vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function mountWheel(initial: number, max: number, label = 'Часы') {
  const m = vModel(initial)
  const wrapper = await mountSuspended(TimeWheel, { props: { ...m.props, max, label } })
  m.attach(wrapper)
  return { wrapper, m }
}

type Wheel = Awaited<ReturnType<typeof mountWheel>>['wrapper']
const list = (w: Wheel) => w.find('.wheel__list')
const items = (w: Wheel) => w.findAll('.wheel__item')
const centered = (w: Wheel) => w.findAll('.wheel__item--on').map((i) => i.text())
const lastTop = () => (scrollTo.mock.calls.at(-1)![0] as ScrollToOptions).top
const lastBehavior = () => (scrollTo.mock.calls.at(-1)![0] as ScrollToOptions).behavior

describe('TimeWheel: значения и границы', () => {
  it('часы: числа 00…23, повторённые пять кругов подряд', async () => {
    const { wrapper } = await mountWheel(7, 24)
    const all = items(wrapper).map((i) => i.text())
    expect(all).toHaveLength(24 * CYCLES)
    expect(all.slice(0, 24)).toEqual(Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')))
    expect(all.slice(24, 48)).toEqual(all.slice(0, 24))
    expect(all[0]).toBe('00')
    expect(all[23]).toBe('23')
  })

  it('минуты: числа 00…59, пять кругов', async () => {
    const { wrapper } = await mountWheel(30, 60, 'Минуты')
    const all = items(wrapper).map((i) => i.text())
    expect(all).toHaveLength(60 * CYCLES)
    expect(all[59]).toBe('59')
    expect(all[60]).toBe('00')
    expect(all).not.toContain('60')
  })

  it('часы: aria-valuemin 0, aria-valuemax 23', async () => {
    const { wrapper } = await mountWheel(7, 24)
    expect(list(wrapper).attributes('aria-valuemin')).toBe('0')
    expect(list(wrapper).attributes('aria-valuemax')).toBe('23')
  })

  it('минуты: aria-valuemax 59', async () => {
    const { wrapper } = await mountWheel(7, 60, 'Минуты')
    expect(list(wrapper).attributes('aria-valuemax')).toBe('59')
  })

  it('aria-valuenow и aria-valuetext: значение и текст с нулём впереди', async () => {
    const { wrapper } = await mountWheel(7, 24)
    expect(list(wrapper).attributes('aria-valuenow')).toBe('7')
    expect(list(wrapper).attributes('aria-valuetext')).toBe('07')
  })

  it('границы значений: 0 и максимум показываются как 00 и 23 / 59', async () => {
    const hours = await mountWheel(0, 24)
    expect(list(hours.wrapper).attributes('aria-valuetext')).toBe('00')
    const hours23 = await mountWheel(23, 24)
    expect(list(hours23.wrapper).attributes('aria-valuetext')).toBe('23')
    const minutes59 = await mountWheel(59, 60, 'Минуты')
    expect(list(minutes59.wrapper).attributes('aria-valuetext')).toBe('59')
  })

  it('барабан доступен как spinbutton, фокусируется и подписан', async () => {
    const { wrapper } = await mountWheel(7, 24, 'Часы')
    expect(list(wrapper).attributes('role')).toBe('spinbutton')
    expect(list(wrapper).attributes('tabindex')).toBe('0')
    expect(list(wrapper).attributes('aria-label')).toBe('Часы')
  })

  it('числа в барабане скрыты от скринридера (он читает только spinbutton)', async () => {
    const { wrapper } = await mountWheel(7, 24)
    expect(items(wrapper).every((i) => i.attributes('aria-hidden') === 'true')).toBe(true)
  })
})

describe('TimeWheel: начальное положение', () => {
  it('при монтировании выбрана строка со значением из v-model, ровно одна', async () => {
    const { wrapper } = await mountWheel(7, 24)
    expect(centered(wrapper)).toEqual(['07'])
  })

  it('барабан сразу ставится на средний круг без анимации', async () => {
    await mountWheel(7, 24)
    const middleIdx = Math.floor(CYCLES / 2) * 24 + 7
    expect(lastTop()).toBe((middleIdx - 1) * ITEM)
    expect(lastBehavior()).toBe('instant')
  })

  it('значение 0 и максимум тоже встают на средний круг', async () => {
    await mountWheel(0, 24)
    expect(lastTop()).toBe((2 * 24 - 1) * ITEM)
    await mountWheel(59, 60, 'Минуты')
    expect(lastTop()).toBe((2 * 60 + 59 - 1) * ITEM)
  })

  it('при монтировании в v-model ничего не отправляется', async () => {
    const { m } = await mountWheel(7, 24)
    expect(m.log).toEqual([])
  })
})

describe('TimeWheel: значение изменили снаружи', () => {
  it('выбранная строка переезжает на новое значение, без анимации', async () => {
    const { wrapper } = await mountWheel(30, 60, 'Минуты')
    await wrapper.setProps({ modelValue: 45 })
    expect(centered(wrapper)).toEqual(['45'])
    expect(lastBehavior()).toBe('instant')
  })

  it('идёт по кратчайшему пути: с 58 на 01 прокручивает вперёд через 00, а не назад на 57 строк', async () => {
    const { wrapper } = await mountWheel(58, 60, 'Минуты')
    const from = 2 * 60 + 58
    await wrapper.setProps({ modelValue: 1 })
    // ближайшая «01» после 58 это следующий круг: from + 3
    expect(lastTop()).toBe((from + 3 - 1) * ITEM)
    expect(centered(wrapper)).toEqual(['01'])
  })

  it('идёт по кратчайшему пути и назад: с 01 на 58', async () => {
    const { wrapper } = await mountWheel(1, 60, 'Минуты')
    const from = 2 * 60 + 1
    await wrapper.setProps({ modelValue: 58 })
    // ближайшая «58» это предыдущий круг: from - 3
    expect(lastTop()).toBe((from - 3 - 1) * ITEM)
  })

  it('то же значение: барабан не прокручивается заново', async () => {
    const { wrapper } = await mountWheel(7, 24)
    scrollTo.mockClear()
    await wrapper.setProps({ modelValue: 7 })
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('aria-valuenow и aria-valuetext обновляются', async () => {
    const { wrapper } = await mountWheel(7, 24)
    await wrapper.setProps({ modelValue: 21 })
    expect(list(wrapper).attributes('aria-valuenow')).toBe('21')
    expect(list(wrapper).attributes('aria-valuetext')).toBe('21')
  })

  it('внешнее изменение не шлёт update:modelValue обратно', async () => {
    const { wrapper } = await mountWheel(7, 24)
    await wrapper.setProps({ modelValue: 12 })
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })
})

describe('TimeWheel: клавиатура и клик', () => {
  function press(w: Wheel, key: string) {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true })
    list(w).element.dispatchEvent(event)
    return event
  }

  it('↓ прокручивает на одну строку вниз, с анимацией', async () => {
    const { wrapper } = await mountWheel(7, 24)
    scrollTo.mockClear()
    const event = press(wrapper, 'ArrowDown')
    const center = 2 * 24 + 7
    expect(lastTop()).toBe(center * ITEM) // (center + 1 - 1) * ITEM
    expect(lastBehavior()).toBe('smooth')
    expect(event.defaultPrevented).toBe(true)
  })

  it('↑ прокручивает на одну строку вверх', async () => {
    const { wrapper } = await mountWheel(7, 24)
    scrollTo.mockClear()
    press(wrapper, 'ArrowUp')
    const center = 2 * 24 + 7
    expect(lastTop()).toBe((center - 2) * ITEM)
    expect(lastBehavior()).toBe('smooth')
  })

  it('другие клавиши ничего не делают и не перехватываются (Tab уходит дальше по странице)', async () => {
    const { wrapper } = await mountWheel(7, 24)
    scrollTo.mockClear()
    const tab = press(wrapper, 'Tab')
    const enter = press(wrapper, 'Enter')
    expect(scrollTo).not.toHaveBeenCalled()
    expect(tab.defaultPrevented).toBe(false)
    expect(enter.defaultPrevented).toBe(false)
  })

  it('клик по строке просит прокрутить именно к ней, с анимацией', async () => {
    const { wrapper } = await mountWheel(7, 24)
    scrollTo.mockClear()
    const target = 2 * 24 + 10
    await items(wrapper)[target]!.trigger('click')
    expect(lastTop()).toBe((target - 1) * ITEM)
    expect(lastBehavior()).toBe('smooth')
    expect(centered(wrapper)).toEqual(['10'])
  })

  it('после снятия компонента отложенных таймеров не остаётся', async () => {
    vi.useFakeTimers()
    try {
      const { wrapper } = await mountWheel(7, 24)
      list(wrapper).element.dispatchEvent(new Event('scroll'))
      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('TimeWheel: короткий список без кольца (AM/PM)', () => {
  const mountPeriod = (value: number) =>
    mountSuspended(TimeWheel, {
      props: { modelValue: value, max: 2, loop: false, label: 'AM или PM', format: (v: number) => (v ? 'PM' : 'AM') },
    })

  it('две строки, без повторов', async () => {
    const w = await mountPeriod(1)
    expect(w.findAll('.wheel__item').map((i) => i.text())).toEqual(['AM', 'PM'])
    expect(w.get('[role="spinbutton"]').attributes('aria-valuetext')).toBe('PM')
  })

  it.each([
    [0, 'ArrowUp', 'AM'],
    [1, 'ArrowDown', 'PM'],
  ])('на краю (%i, %s) значение не уходит по кругу', async (value, key, text) => {
    const w = await mountPeriod(value)
    await w.get('[role="spinbutton"]').trigger('keydown', { key })
    expect(w.get('.wheel__item--on').text()).toBe(text)
    expect(w.emitted('update:modelValue')).toBeUndefined()
  })
})
