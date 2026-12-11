import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DayPicker from '~/components/DayPicker.vue'
import { vModel } from '../helpers/vModel'

async function mountDays(initial: number[]) {
  const m = vModel(initial)
  const wrapper = await mountSuspended(DayPicker, { props: m.props })
  m.attach(wrapper)
  return { wrapper, m }
}

const buttons = (w: Awaited<ReturnType<typeof mountDays>>['wrapper']) => w.findAll('button')
const pressed = (w: Awaited<ReturnType<typeof mountDays>>['wrapper']) =>
  buttons(w).map((b) => b.attributes('aria-pressed') === 'true')

describe('DayPicker: разметка и доступность', () => {
  it('семь кнопок Пн … Вс в этом порядке', async () => {
    const { wrapper } = await mountDays([])
    expect(buttons(wrapper).map((b) => b.text())).toEqual(['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'])
  })

  it('aria-label у каждой кнопки: видимое сокращение и полное название дня', async () => {
    const { wrapper } = await mountDays([])
    expect(buttons(wrapper).map((b) => b.attributes('aria-label'))).toEqual([
      'Пн, понедельник',
      'Вт, вторник',
      'Ср, среда',
      'Чт, четверг',
      'Пт, пятница',
      'Сб, суббота',
      'Вс, воскресенье',
    ])
  })

  it('кнопки в группе с подписью и с type="button"', async () => {
    const { wrapper } = await mountDays([])
    const group = wrapper.find('[role="group"]')
    expect(group.exists()).toBe(true)
    expect(group.attributes('aria-label')).toBe('Повтор по дням недели')
    expect(buttons(wrapper).every((b) => b.attributes('type') === 'button')).toBe(true)
  })

  it('aria-pressed и класс совпадают с выбранными днями', async () => {
    const { wrapper } = await mountDays([1, 3, 7])
    expect(pressed(wrapper)).toEqual([true, false, true, false, false, false, true])
    const on = buttons(wrapper).map((b) => b.classes().includes('day--on'))
    expect(on).toEqual([true, false, true, false, false, false, true])
  })

  it('пустой массив: ни один день не нажат', async () => {
    const { wrapper } = await mountDays([])
    expect(pressed(wrapper)).toEqual(Array(7).fill(false))
  })
})

describe('DayPicker: клики', () => {
  it('клик по невыбранному дню добавляет его', async () => {
    const { wrapper, m } = await mountDays([])
    await buttons(wrapper)[2]!.trigger('click') // среда
    expect(m.log).toEqual([[3]])
    expect(pressed(wrapper)[2]).toBe(true)
  })

  it('клик по выбранному дню убирает его', async () => {
    const { wrapper, m } = await mountDays([1, 3])
    await buttons(wrapper)[0]!.trigger('click') // понедельник
    expect(m.log).toEqual([[3]])
    expect(pressed(wrapper)[0]).toBe(false)
  })

  it('результат отсортирован, даже если дни выбирали в обратном порядке', async () => {
    const { wrapper, m } = await mountDays([])
    await buttons(wrapper)[6]!.trigger('click') // Вс
    await buttons(wrapper)[0]!.trigger('click') // Пн
    await buttons(wrapper)[3]!.trigger('click') // Чт
    expect(m.log.at(-1)).toEqual([1, 4, 7])
  })

  it('добавление в неотсортированный массив тоже даёт отсортированный результат', async () => {
    const { wrapper, m } = await mountDays([5, 2])
    await buttons(wrapper)[3]!.trigger('click') // Чт
    expect(m.log).toEqual([[2, 4, 5]])
  })

  it('можно выбрать все семь и снять все', async () => {
    const { wrapper, m } = await mountDays([])
    for (const b of buttons(wrapper)) await b.trigger('click')
    expect(m.log.at(-1)).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (const b of buttons(wrapper)) await b.trigger('click')
    expect(m.log.at(-1)).toEqual([])
  })

  it('двойной клик возвращает исходное состояние', async () => {
    const { wrapper, m } = await mountDays([2, 4])
    await buttons(wrapper)[5]!.trigger('click')
    await buttons(wrapper)[5]!.trigger('click')
    expect(m.log).toEqual([[2, 4, 6], [2, 4]])
  })

  it('не меняет массив, который пришёл от родителя (создаёт новый)', async () => {
    const original = [1, 2]
    const m = vModel(original)
    const wrapper = await mountSuspended(DayPicker, { props: m.props })
    m.attach(wrapper)
    await wrapper.findAll('button')[4]!.trigger('click')
    expect(original).toEqual([1, 2])
    expect(m.log[0]).not.toBe(original)
  })

  it('значение, изменённое снаружи, перерисовывается', async () => {
    const { wrapper } = await mountDays([1])
    await wrapper.setProps({ modelValue: [2, 3] })
    expect(pressed(wrapper)).toEqual([false, true, true, false, false, false, false])
  })
})
