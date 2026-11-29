import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ToggleSwitch from '~/components/ToggleSwitch.vue'
import { vModel } from '../helpers/vModel'

const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
mockNuxtImport('useUiSounds', () => () => sounds)

afterEach(() => {
  vi.clearAllMocks()
})

async function mountSwitch(initial: boolean, label = 'Эмбиент') {
  const m = vModel(initial)
  const wrapper = await mountSuspended(ToggleSwitch, { props: { ...m.props, label } })
  m.attach(wrapper)
  return { wrapper, m }
}

describe('ToggleSwitch: доступность', () => {
  it('это кнопка с role="switch" и type="button" (не отправляет форму)', async () => {
    const { wrapper } = await mountSwitch(false)
    expect(wrapper.element.tagName).toBe('BUTTON')
    expect(wrapper.attributes('role')).toBe('switch')
    expect(wrapper.attributes('type')).toBe('button')
  })

  it('label уходит в aria-label для скринридера', async () => {
    const { wrapper } = await mountSwitch(false, 'Будильник 07:30 Подъём')
    expect(wrapper.attributes('aria-label')).toBe('Будильник 07:30 Подъём')
  })

  it('aria-checked следует за v-model: выключен', async () => {
    const { wrapper } = await mountSwitch(false)
    expect(wrapper.attributes('aria-checked')).toBe('false')
    expect(wrapper.classes()).not.toContain('switch--on')
  })

  it('aria-checked следует за v-model: включён', async () => {
    const { wrapper } = await mountSwitch(true)
    expect(wrapper.attributes('aria-checked')).toBe('true')
    expect(wrapper.classes()).toContain('switch--on')
  })

  it('aria-checked и класс обновляются, когда значение меняют снаружи', async () => {
    const { wrapper } = await mountSwitch(false)
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.attributes('aria-checked')).toBe('true')
    expect(wrapper.classes()).toContain('switch--on')
    await wrapper.setProps({ modelValue: false })
    expect(wrapper.attributes('aria-checked')).toBe('false')
  })
})

describe('ToggleSwitch: клик', () => {
  it('клик включает: в v-model уходит true', async () => {
    const { wrapper, m } = await mountSwitch(false)
    await wrapper.trigger('click')
    expect(m.log).toEqual([true])
    expect(wrapper.attributes('aria-checked')).toBe('true')
  })

  it('клик выключает: в v-model уходит false', async () => {
    const { wrapper, m } = await mountSwitch(true)
    await wrapper.trigger('click')
    expect(m.log).toEqual([false])
    expect(wrapper.attributes('aria-checked')).toBe('false')
  })

  it('три клика подряд: включил, выключил, включил', async () => {
    const { wrapper, m } = await mountSwitch(false)
    await wrapper.trigger('click')
    await wrapper.trigger('click')
    await wrapper.trigger('click')
    expect(m.log).toEqual([true, false, true])
  })

  it('один клик даёт одно событие и один звук', async () => {
    const { wrapper, m } = await mountSwitch(false)
    await wrapper.trigger('click')
    expect(m.log).toHaveLength(1)
    expect(sounds.toggle).toHaveBeenCalledTimes(1)
  })

  it('без v-model у родителя переключатель всё равно работает сам (локальное значение)', async () => {
    const wrapper = await mountSuspended(ToggleSwitch, { props: { modelValue: false, label: 'Сам по себе' } })
    await wrapper.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
  })
})

describe('ToggleSwitch: звук', () => {
  // Находка Спринта 12: `flip()` читает `model.value` сразу после записи. Пока родитель не перерисовался,
  // там ещё старое значение, и в `sounds.toggle` уходит обратное. Тест фиксирует текущее поведение,
  // исправление (звать `sounds.toggle(!model.value)` до записи) вынесено в Спринт 15.
  it('звук зовётся при каждом клике', async () => {
    const { wrapper } = await mountSwitch(false)
    await wrapper.trigger('click')
    await wrapper.trigger('click')
    expect(sounds.toggle).toHaveBeenCalledTimes(2)
  })

  it('какое значение уходит в sounds.toggle (поведение при v-model у родителя)', async () => {
    const { wrapper } = await mountSwitch(false)
    await wrapper.trigger('click')
    // включили, но звук получил «старое» значение
    expect(sounds.toggle).toHaveBeenLastCalledWith(false)
  })
})
