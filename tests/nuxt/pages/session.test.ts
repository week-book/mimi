import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage } from '../helpers/fakeStorage'
import SessionPage from '~/pages/session.vue'
import { resetSettings, useSettings } from '~/composables/useSettings'
import { runBackHandlers } from '~/composables/useBackHandler'

// Страница сессии целиком, с настоящими useTimer и useBreathing. Эти тесты писались как страховка перед тем,
// как логику страницы вынесли в composables/useSessionFlow.ts: до и после выноса они проходят одинаково.

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
mockNuxtImport('navigateTo', () => navigate)

let wrapper: VueWrapper | null = null

beforeEach(() => {
  vi.useFakeTimers()
  installFakeAudio()
  installFakeStorage()
  navigate.mockReset()
  resetSettings()
  // сессия на 1 минуту, ритм 3-0-4 (цикл 7 с), без эмбиента
  const s = useSettings()
  s.setDuration(1)
  s.setBreath({ preset: 'custom', inhale: 3, hold: 0, exhale: 4 })
  s.setAmbient(false)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open() {
  wrapper = await mountSuspended(SessionPage)
  return wrapper
}

/** Идём вперёд по времени и даём Vue перерисовать страницу */
async function sec(n: number) {
  await vi.advanceTimersByTimeAsync(n * 1000)
  await nextTick()
}

const q = (w: VueWrapper, sel: string) => w.find(sel).text().replace(/\u00a0/g, '').trim()
const title = (w: VueWrapper) => q(w, '.session__title')
const count = (w: VueWrapper) => q(w, '.session__count')
const pill = (w: VueWrapper) => q(w, '.session__pill')
const primary = (w: VueWrapper) => q(w, '.btn--primary')
const hint = (w: VueWrapper) => q(w, '.session__hint')
const buttons = (w: VueWrapper) => w.findAll('button').map((b) => b.text())

describe('экран сессии: подготовка', () => {
  it('сначала «Устройтесь поудобнее» и обратный отсчёт с 5', async () => {
    const w = await open()
    expect(title(w)).toBe('Устройтесь поудобнее')
    expect(count(w)).toBe('5')
    expect(primary(w)).toBe('Отмена')
    expect(hint(w)).toBe('Через несколько секунд начнём')
    expect(pill(w)).toBe('01:00')
    expect(buttons(w)).toEqual(['Отмена'])
  })

  it('отсчёт идёт по секундам, на нуле начинается дыхание', async () => {
    const w = await open()
    await sec(2)
    expect(count(w)).toBe('3')
    await sec(3)
    expect(title(w)).toBe('Вдох')
    expect(primary(w)).toBe('Пауза')
  })

  it('«Отмена» уходит на «Покой» и гасит все таймеры', async () => {
    const w = await open()
    await w.find('.btn--primary').trigger('click')
    expect(navigate).toHaveBeenCalledWith('/calm')
    await sec(30) // отсчёт подготовки остановлен: дыхание не начинается
    expect(title(w)).toBe('Устройтесь поудобнее')
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('чипы показывают настройки: эмбиент выкл и тон', async () => {
    const w = await open()
    const chips = w.findAll('.session__chip').map((c) => c.text())
    expect(chips).toEqual(['Эмбиент: выкл', 'Сигнал: тон'])
  })
})

describe('экран сессии: ход, пауза, продолжение', () => {
  it('идёт: фазы сменяются, оставшееся время убывает', async () => {
    const w = await open()
    await sec(5)
    expect(title(w)).toBe('Вдох')
    expect(count(w)).toBe('3')
    expect(pill(w)).toBe('01:00')
    await sec(3)
    expect(title(w)).toBe('Выдох')
    expect(count(w)).toBe('4')
    expect(pill(w)).toBe('00:57')
    expect(buttons(w)).toEqual(['Пауза', 'Закончить'])
    expect(hint(w)).toBe('Сессия мягко дождётся конца выдоха и только потом закончится')
  })

  it('пауза замораживает время и дыхание, продолжение начинает с вдоха', async () => {
    const w = await open()
    await sec(5 + 10)
    await w.find('.btn--primary').trigger('click')
    expect(title(w)).toBe('Пауза')
    expect(primary(w)).toBe('Продолжить')
    expect(hint(w)).toBe('Сессия на паузе, время не идёт')
    expect(buttons(w)).toEqual(['Продолжить', 'Закончить'])
    const frozen = pill(w)
    await sec(40)
    expect(pill(w)).toBe(frozen)

    await w.find('.btn--primary').trigger('click')
    expect(title(w)).toBe('Вдох')
    expect(count(w)).toBe('3')
    expect(primary(w)).toBe('Пауза')
    await sec(1)
    expect(pill(w)).not.toBe(frozen)
  })

  it('пауза на вдохе: после продолжения отсчёт фазы снова с 3', async () => {
    const w = await open()
    await sec(5 + 1) // идёт вдох, осталось 2
    await w.find('.btn--primary').trigger('click')
    await w.find('.btn--primary').trigger('click')
    expect(title(w)).toBe('Вдох')
    expect(count(w)).toBe('3')
  })
})

const finale = (w: VueWrapper) => w.find('.finale')
const spent = (w: VueWrapper) => w.find('.finale__time').text()

describe('экран сессии: конец', () => {
  it('порядок кадров: выдох, финал, улыбка на 0,8 с, возврат на 7-й секунде', async () => {
    const w = await open()
    await sec(5 + 60) // таймер вышел, идёт выдох
    expect(primary(w)).toBe('Пропустить')
    expect(finale(w).exists()).toBe(false)
    await sec(3)
    expect(finale(w).text()).toContain('Хорошо подышали')
    expect(finale(w).text()).toContain('Возвращаемся на «Покой»')
    expect(spent(w)).toBe('1 мин')
    expect(w.find('.mimi__smile').exists()).toBe(false)
    await sec(0.8)
    expect(w.find('.mimi__smile').exists()).toBe(true)
    await sec(6.1)
    expect(navigate).not.toHaveBeenCalled()
    await sec(0.1)
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/calm')
  })

  it('«Закончить» на вдохе ждёт конца выдоха и ведёт в тот же финал', async () => {
    const w = await open()
    await sec(5 + 22) // четвёртый цикл, вдох
    await w.findAll('button')[1]!.trigger('click')
    expect(primary(w)).toBe('Пропустить')
    expect(navigate).not.toHaveBeenCalled()
    await sec(6) // остаток вдоха и выдох
    expect(finale(w).exists()).toBe(true)
    expect(spent(w)).toBe('30 с')
  })

  it('«Закончить» на паузе: финал сразу, пауза в длительность не входит', async () => {
    const w = await open()
    await sec(5 + 20)
    await w.find('.btn--primary').trigger('click')
    await sec(100)
    await w.findAll('button')[1]!.trigger('click')
    expect(spent(w)).toBe('20 с')
  })

  it('«Пропустить» ведёт в финал, не дожидаясь выдоха', async () => {
    const w = await open()
    await sec(5 + 60)
    await w.find('.btn--primary').trigger('click')
    expect(finale(w).exists()).toBe(true)
    await sec(30)
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('«Назад» в финале уходит на «Покой» без вопроса и без второго перехода', async () => {
    const w = await open()
    await sec(5 + 63)
    expect(runBackHandlers()).toBe(true)
    await sec(10)
    expect(w.find('[role="dialog"]').exists()).toBe(false)
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('уход со страницы любым способом снимает все таймеры', async () => {
    const w = await open()
    await sec(5 + 10)
    w.unmount()
    wrapper = null
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('экран сессии: «Назад» (Спринт 22)', () => {
  const dialog = (w: VueWrapper) => w.find('[role="dialog"]')
  const back = async () => {
    const handled = runBackHandlers()
    await nextTick()
    return handled
  }

  async function running() {
    const w = await open()
    await sec(5) // подготовка кончилась, дыхание идёт
    await sec(2)
    return w
  }

  it('на ходу: пауза и вопрос «Закончить сессию?», время стоит', async () => {
    const w = await running()
    const before = pill(w)
    expect(await back()).toBe(true)
    expect(title(w)).toBe('Пауза')
    expect(dialog(w).exists()).toBe(true)
    expect(dialog(w).text()).toContain('Закончить сессию?')
    expect(dialog(w).findAll('button').map((b) => b.text())).toEqual(['Продолжить', 'Закончить'])
    await sec(10)
    expect(pill(w)).toBe(before)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('пока открыт вопрос, остальной экран недоступен (inert), потом снова доступен', async () => {
    const w = await running()
    expect(w.find('.session__body').attributes('inert')).toBeUndefined()
    await back()
    expect(w.find('.session__body').attributes('inert')).toBeDefined()
    expect(dialog(w).attributes('aria-modal')).toBe('true')
    await back() // закрыли вопросом «Назад»
    expect(w.find('.session__body').attributes('inert')).toBeUndefined()
  })

  it('«Продолжить» возобновляет сессию и закрывает вопрос', async () => {
    const w = await running()
    await back()
    await dialog(w).findAll('button')[0]!.trigger('click')
    expect(dialog(w).exists()).toBe(false)
    expect(title(w)).toBe('Вдох')
    expect(primary(w)).toBe('Пауза')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('«Закончить» в вопросе ведёт в общий финал', async () => {
    const w = await running()
    await back()
    await dialog(w).findAll('button')[1]!.trigger('click')
    expect(dialog(w).exists()).toBe(false)
    expect(w.find('.finale').exists()).toBe(true)
    expect(navigate).not.toHaveBeenCalled()
    await sec(7)
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/calm')
  })

  it('второе «Назад» на вопросе то же, что «Продолжить», если паузу поставили мы', async () => {
    const w = await running()
    await back()
    expect(await back()).toBe(true)
    expect(dialog(w).exists()).toBe(false)
    expect(primary(w)).toBe('Пауза') // сессия снова идёт
    expect(navigate).not.toHaveBeenCalled()
  })

  it('человек сам стоял на паузе: «Назад» открывает вопрос, второе «Назад» закрывает его, пауза остаётся', async () => {
    const w = await running()
    await w.find('.btn--primary').trigger('click') // сам нажал «Пауза»
    expect(primary(w)).toBe('Продолжить')
    await back()
    expect(dialog(w).exists()).toBe(true)
    await back()
    expect(dialog(w).exists()).toBe(false)
    expect(title(w)).toBe('Пауза')
    expect(primary(w)).toBe('Продолжить')
  })

  it('на паузе у человека кнопка «Продолжить» в вопросе всё равно возобновляет', async () => {
    const w = await running()
    await w.find('.btn--primary').trigger('click')
    await back()
    await dialog(w).findAll('button')[0]!.trigger('click')
    expect(primary(w)).toBe('Пауза')
  })

  it('подготовка: «Назад» отменяет сразу, без вопроса', async () => {
    const w = await open()
    expect(await back()).toBe(true)
    expect(dialog(w).exists()).toBe(false)
    expect(navigate).toHaveBeenCalledWith('/calm')
  })

  it('«время вышло» и финал: «Назад» уходит на «Покой» без вопроса', async () => {
    const w = await running()
    await sec(58) // 65-я секунда: время вышло, идёт выдох
    expect(primary(w)).toBe('Пропустить')
    expect(await back()).toBe(true)
    expect(dialog(w).exists()).toBe(false)
    expect(navigate).toHaveBeenCalledWith('/calm')
  })

  it('после ухода со страницы «Назад» её уже не касается', async () => {
    await running()
    wrapper?.unmount()
    wrapper = null
    expect(runBackHandlers()).toBe(false)
  })
})
