import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage } from '../helpers/fakeStorage'
import SessionPage from '~/pages/session.vue'
import { resetSettings, useSettings } from '~/composables/useSettings'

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

  it('«Закончить» уходит на «Покой» (на ходу и на паузе)', async () => {
    const w = await open()
    await sec(5 + 2)
    const before = pill(w)
    await w.findAll('button')[1]!.trigger('click')
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/calm')
    await sec(70) // таймер остановлен: время не идёт, сессия не заканчивается сама
    expect(pill(w)).toBe(before)
    expect(navigate).toHaveBeenCalledTimes(1)
  })
})

describe('экран сессии: конец', () => {
  it('время вышло посреди выдоха: «Пропустить», после выдоха «Сессия завершена», через 6 с возврат', async () => {
    const w = await open()
    await sec(5 + 60) // таймер вышел, идёт выдох (кончится на 68-й секунде)
    expect(title(w)).toBe('Выдох')
    expect(primary(w)).toBe('Пропустить')
    expect(hint(w)).toBe('Дышим до конца выдоха')
    expect(pill(w)).toBe('00:00')
    expect(buttons(w)).toEqual(['Пропустить'])

    await sec(3)
    expect(title(w)).toBe('Сессия завершена')
    expect(primary(w)).toBe('Вернуться')
    expect(hint(w)).toBe('Не спешите возвращаться')
    expect(navigate).not.toHaveBeenCalled()

    await sec(5.9)
    expect(navigate).not.toHaveBeenCalled()
    await sec(0.1)
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/calm')
  })

  it('«Пропустить» во время завершающего выдоха уходит сразу', async () => {
    const w = await open()
    await sec(5 + 60)
    await w.find('.btn--primary').trigger('click')
    expect(navigate).toHaveBeenCalledWith('/calm')
    await sec(30) // отложенный возврат отменён: второго перехода нет
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('время вышло на вдохе: ждём выдоха, потом завершаем', async () => {
    // ритм 5-0-3 (цикл 8 с): 60 mod 8 = 4, то есть минута кончается на 4-й секунде пятисекундного вдоха
    useSettings().setBreath({ preset: 'custom', inhale: 5, hold: 0, exhale: 3 })
    const w = await open()
    await sec(5 + 60)
    expect(title(w)).toBe('Вдох')
    expect(primary(w)).toBe('Пропустить')
    await sec(1)
    expect(title(w)).toBe('Выдох') // выдох договаривается, сессия ещё не закончилась
    expect(primary(w)).toBe('Пропустить')
    await sec(3)
    expect(title(w)).toBe('Сессия завершена')
  })

  it('«Вернуться» на экране завершения не вызывает переход дважды, когда потом сработает таймер возврата', async () => {
    const w = await open()
    await sec(5 + 60 + 3)
    await w.find('.btn--primary').trigger('click')
    await sec(10)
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
