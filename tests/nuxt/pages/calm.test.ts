import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { installFakeStorage } from '../helpers/fakeStorage'
import CalmPage from '~/pages/calm.vue'
import { resetSettings, useSettings } from '~/composables/useSettings'

// Страница «Покой» целиком. Звук подменён: проверяем, что экран делает с настройками, лоу-фаем и сигналами.
// Писалось как страховка перед выносом логики в composables/useCalmSettings.ts и useCuePreview.ts.

const audio = vi.hoisted(() => ({
  lofi: { start: vi.fn(), stop: vi.fn(), setVolume: vi.fn() },
  cue: { preview: vi.fn(), setStyle: vi.fn(), playCue: vi.fn() },
  navigate: vi.fn(),
}))
mockNuxtImport('useMeditationAudio', () => () => ({ lofi: audio.lofi, cue: audio.cue }))
mockNuxtImport('navigateTo', () => audio.navigate)

let wrapper: VueWrapper | null = null

beforeEach(() => {
  vi.useFakeTimers()
  installFakeStorage()
  resetSettings()
  Object.values(audio.lofi).forEach((f) => f.mockReset())
  Object.values(audio.cue).forEach((f) => f.mockReset())
  audio.navigate.mockReset()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open() {
  wrapper = await mountSuspended(CalmPage)
  return wrapper
}

async function sec(n: number) {
  await vi.advanceTimersByTimeAsync(n * 1000)
  await nextTick()
}

const chip = (w: VueWrapper, group: string, label: string) =>
  w.find(`[aria-label="${group}"]`).findAll('button').find((b) => b.text() === label)!
const pressed = (w: VueWrapper, group: string) =>
  w.find(`[aria-label="${group}"]`).findAll('button').filter((b) => b.attributes('aria-pressed') === 'true').map((b) => b.text())
const listenBtn = (w: VueWrapper) => w.find('.calm__listen')
const summary = (w: VueWrapper) => w.find('.calm__summary').text()

describe('экран «Покой»: длительность', () => {
  it('по умолчанию выбрано 5 мин', async () => {
    const w = await open()
    expect(pressed(w, 'Длительность')).toEqual(['5 мин'])
  })

  it('выбор сохраняется в настройках', async () => {
    const w = await open()
    await chip(w, 'Длительность', '15 мин').trigger('click')
    expect(useSettings().settings.durationMinutes).toBe(15)
    expect(pressed(w, 'Длительность')).toEqual(['15 мин'])
  })
})

describe('экран «Покой»: ритм дыхания', () => {
  it('по умолчанию 4-4, описание ритма на месте, шаговых полей нет', async () => {
    const w = await open()
    expect(pressed(w, 'Ритм дыхания')).toEqual(['4-4'])
    expect(summary(w)).toBe('вдох 4 сек · выдох 4 сек')
    expect(w.find('.calm__steppers').exists()).toBe(false)
  })

  it('готовый ритм подставляет свои числа', async () => {
    const w = await open()
    await chip(w, 'Ритм дыхания', '4-7-8').trigger('click')
    expect(useSettings().settings.breath).toEqual({ preset: '4-7-8', inhale: 4, hold: 7, exhale: 8 })
    expect(summary(w)).toBe('вдох 4 сек · задержка 7 сек · выдох 8 сек')
  })

  it('«Своё» начинает с чисел прежнего ритма и показывает шаговые поля', async () => {
    const w = await open()
    await chip(w, 'Ритм дыхания', '6-6').trigger('click')
    await chip(w, 'Ритм дыхания', 'Своё').trigger('click')
    expect(useSettings().settings.breath).toEqual({ preset: 'custom', inhale: 6, hold: 0, exhale: 6 })
    expect(w.find('.calm__steppers').exists()).toBe(true)
  })

  it('шаговые поля меняют числа сразу, ритм остаётся «Своё»', async () => {
    const w = await open()
    await chip(w, 'Ритм дыхания', 'Своё').trigger('click')
    await w.find('[aria-label="Вдох: больше"]').trigger('click')
    await w.find('[aria-label="Задержка: больше"]').trigger('click')
    await w.find('[aria-label="Выдох: меньше"]').trigger('click')
    expect(useSettings().settings.breath).toEqual({ preset: 'custom', inhale: 5, hold: 1, exhale: 3 })
    expect(summary(w)).toBe('вдох 5 сек · задержка 1 сек · выдох 3 сек')
  })

  it('возврат на готовый ритм прячет шаговые поля', async () => {
    const w = await open()
    await chip(w, 'Ритм дыхания', 'Своё').trigger('click')
    await chip(w, 'Ритм дыхания', '4-4').trigger('click')
    expect(w.find('.calm__steppers').exists()).toBe(false)
  })
})

describe('экран «Покой»: сигналы дыхания', () => {
  it('выбор сигнала сохраняется', async () => {
    const w = await open()
    expect(pressed(w, 'Сигналы дыхания')).toEqual(['Тон'])
    await chip(w, 'Сигналы дыхания', 'Пульсы').trigger('click')
    expect(useSettings().settings.breathCueStyle).toBe('pulses')
  })

  it('«Тишина» блокирует кнопку прослушивания, и она ничего не играет', async () => {
    const w = await open()
    await chip(w, 'Сигналы дыхания', 'Тишина').trigger('click')
    expect(listenBtn(w).attributes('disabled')).toBeDefined()
    await listenBtn(w).trigger('click')
    await sec(10)
    expect(audio.cue.preview).not.toHaveBeenCalled()
  })

  it('прослушивание: вдох в нулевую секунду, выдох через 1,6 с, потом кнопка свободна', async () => {
    const w = await open()
    await listenBtn(w).trigger('click')
    expect(listenBtn(w).text()).toContain('Слушаем')
    expect(listenBtn(w).attributes('disabled')).toBeDefined()
    await sec(0)
    expect(audio.cue.preview.mock.calls).toEqual([['inhale', 'tone']])
    await sec(1.6)
    expect(audio.cue.preview.mock.calls).toEqual([['inhale', 'tone'], ['exhale', 'tone']])
    await sec(1.5)
    expect(listenBtn(w).text()).toContain('Слушаем')
    await sec(0.1)
    expect(listenBtn(w).text()).toContain('Послушать вдох и выдох')
    expect(listenBtn(w).attributes('disabled')).toBeUndefined()
  })

  it('у ритма с задержкой звучит и сигнал задержки, в выбранном стиле', async () => {
    const w = await open()
    await chip(w, 'Ритм дыхания', '4-7-8').trigger('click')
    await chip(w, 'Сигналы дыхания', 'Интервал').trigger('click')
    await listenBtn(w).trigger('click')
    await sec(5)
    expect(audio.cue.preview.mock.calls).toEqual([
      ['inhale', 'interval'],
      ['hold', 'interval'],
      ['exhale', 'interval'],
    ])
    expect(listenBtn(w).attributes('disabled')).toBeUndefined()
  })

  it('уход со страницы во время прослушивания отменяет остальные сигналы', async () => {
    const w = await open()
    await listenBtn(w).trigger('click')
    await sec(0)
    w.unmount()
    wrapper = null
    await sec(5)
    expect(audio.cue.preview).toHaveBeenCalledTimes(1)
  })
})

describe('экран «Покой»: эмбиент', () => {
  it('при открытии громкость лоу-фая берётся из настроек', async () => {
    useSettings().setMusicVolume(0.2)
    await open()
    expect(audio.lofi.setVolume).toHaveBeenCalledWith(0.2)
  })

  it('выключатель сразу включает и гасит музыку и запоминает выбор', async () => {
    const w = await open()
    const sw = w.find('[aria-label="Эмбиент"]')
    await sw.trigger('click') // по умолчанию включён → выключаем
    expect(useSettings().settings.ambientOn).toBe(false)
    expect(audio.lofi.stop).toHaveBeenCalledTimes(1)
    expect(audio.lofi.start).not.toHaveBeenCalled()
    await sw.trigger('click')
    expect(useSettings().settings.ambientOn).toBe(true)
    expect(audio.lofi.start).toHaveBeenCalledTimes(1)
  })

  it('ползунок громкости меняет и лоу-фай, и настройку; при выключенном эмбиенте он заблокирован', async () => {
    const w = await open()
    const range = w.find('input[type="range"]')
    expect(range.attributes('disabled')).toBeUndefined()
    await range.setValue(0.8)
    expect(audio.lofi.setVolume).toHaveBeenLastCalledWith(0.8)
    expect(useSettings().settings.musicVolume).toBe(0.8)
    await w.find('[aria-label="Эмбиент"]').trigger('click')
    expect(w.find('input[type="range"]').attributes('disabled')).toBeDefined()
  })
})

describe('экран «Покой»: начать и уйти', () => {
  it('«Начать» запускает музыку (если включена) и открывает сессию', async () => {
    const w = await open()
    await w.find('.calm__start').trigger('click')
    expect(audio.lofi.start).toHaveBeenCalledTimes(1)
    expect(audio.navigate).toHaveBeenCalledWith('/session')
  })

  it('«Начать» без эмбиента музыку не запускает', async () => {
    useSettings().setAmbient(false)
    const w = await open()
    await w.find('.calm__start').trigger('click')
    expect(audio.lofi.start).not.toHaveBeenCalled()
    expect(audio.navigate).toHaveBeenCalledWith('/session')
  })

  it('после «Начать» музыка передаётся сессии и при уходе не стихает', async () => {
    const w = await open()
    await w.find('.calm__start').trigger('click')
    w.unmount()
    wrapper = null
    expect(audio.lofi.stop).not.toHaveBeenCalled()
  })

  it('уход без «Начать» (например, на другую вкладку) гасит музыку', async () => {
    const w = await open()
    w.unmount()
    wrapper = null
    expect(audio.lofi.stop).toHaveBeenCalledTimes(1)
  })
})
