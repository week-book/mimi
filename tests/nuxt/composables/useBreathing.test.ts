import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useBreathing } from '~/composables/useBreathing'

// Состояние useBreathing живёт внутри вызова, модули сбрасывать не нужно.
// Фазы переключаются setTimeout'ами, поэтому всё проверяем «перемоткой» часов.

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const sec = (n: number) => vi.advanceTimersByTime(n * 1000)

/** Дыхание с заданным ритмом (до старта, так что перезапуск по смене ритма не срабатывает) */
function breathing(inhale: number, hold: number, exhale: number) {
  const b = useBreathing()
  b.config.inhale = inhale
  b.config.hold = hold
  b.config.exhale = exhale
  return b
}

describe('useBreathing: начальное состояние и расчёты', () => {
  it('ритм по умолчанию 4-0-4, ничего не идёт', () => {
    const b = useBreathing()
    expect({ ...b.config }).toEqual({ inhale: 4, hold: 0, exhale: 4 })
    expect(b.active.value).toBe(false)
    expect(b.phase.value).toBe('')
    expect(b.phaseVisible.value).toBe(false)
  })

  it('totalDuration и границы фаз в процентах (4-7-8)', () => {
    const b = breathing(4, 7, 8)
    expect(b.totalDuration.value).toBe(19)
    expect(b.inhaleEndPct.value).toBe('21.05')
    expect(b.holdEndPct.value).toBe('57.89')
  })

  it('без задержки граница вдоха и граница задержки совпадают', () => {
    const b = breathing(4, 0, 4)
    expect(b.inhaleEndPct.value).toBe('50.00')
    expect(b.holdEndPct.value).toBe('50.00')
  })
})

describe('useBreathing: порядок фаз', () => {
  it('start сразу показывает «Вдох»', () => {
    const b = useBreathing()
    b.start()
    expect(b.active.value).toBe(true)
    expect(b.phase.value).toBe('Вдох')
    expect(b.phaseVisible.value).toBe(true)
  })

  it('вдох → задержка → выдох → снова вдох', () => {
    const b = breathing(4, 7, 8)
    b.start()
    expect(b.phase.value).toBe('Вдох')
    sec(3.999)
    expect(b.phase.value).toBe('Вдох')
    sec(0.001)
    expect(b.phase.value).toBe('Задержка')
    sec(7)
    expect(b.phase.value).toBe('Выдох')
    sec(8)
    expect(b.phase.value).toBe('Вдох')
    sec(4)
    expect(b.phase.value).toBe('Задержка')
  })

  it('при hold = 0 задержка пропускается', () => {
    const b = breathing(4, 0, 6)
    b.start()
    const seen = [b.phase.value]
    for (const dur of [4, 6, 4, 6]) {
      sec(dur)
      seen.push(b.phase.value)
    }
    expect(seen).toEqual(['Вдох', 'Выдох', 'Вдох', 'Выдох', 'Вдох'])
  })

  it('цикл идёт по кругу сколько угодно раз', () => {
    const b = breathing(4, 0, 4)
    b.start()
    sec(8 * 50)
    expect(b.phase.value).toBe('Вдох')
    expect(b.active.value).toBe(true)
    sec(4)
    expect(b.phase.value).toBe('Выдох')
  })

  it('перед стартом ритм можно менять, ничего при этом не запускается', async () => {
    const b = useBreathing()
    b.config.inhale = 6
    await nextTick()
    expect(b.active.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('useBreathing: смена ритма во время сессии', () => {
  it('перезапускает цикл с новым таймингом: снова «Вдох» и новая длительность', async () => {
    const b = breathing(4, 0, 4)
    b.start()
    sec(2)
    b.config.inhale = 6
    await nextTick()
    expect(b.phase.value).toBe('Вдох')

    sec(2) // старая граница вдоха (4 с от старта) уже прошла, но фаза не должна смениться
    expect(b.phase.value).toBe('Вдох')
    sec(3.999)
    expect(b.phase.value).toBe('Вдох')
    sec(0.001)
    expect(b.phase.value).toBe('Выдох')
  })

  it('старый таймер фазы отменён: двух параллельных циклов нет', async () => {
    const b = breathing(4, 0, 4)
    b.start()
    expect(vi.getTimerCount()).toBe(1)
    b.config.exhale = 5
    await nextTick()
    expect(vi.getTimerCount()).toBe(1)
  })

  it('появившаяся задержка входит в новый цикл', async () => {
    const b = breathing(4, 0, 4)
    b.start()
    b.config.hold = 3
    await nextTick()
    sec(4)
    expect(b.phase.value).toBe('Задержка')
    sec(3)
    expect(b.phase.value).toBe('Выдох')
  })

  it('пропавшая задержка выпадает из нового цикла', async () => {
    const b = breathing(4, 3, 4)
    b.start()
    b.config.hold = 0
    await nextTick()
    sec(4)
    expect(b.phase.value).toBe('Выдох')
  })

  it('смена ритма на остановленном дыхании ничего не запускает', async () => {
    const b = breathing(4, 0, 4)
    b.start()
    b.stopBreathing()
    b.config.inhale = 5
    await nextTick()
    expect(b.active.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('restartIfActive на остановленном дыхании ничего не делает', () => {
    const b = useBreathing()
    b.restartIfActive()
    expect(b.active.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('useBreathing: stopBreathing', () => {
  it('обрывает сразу, посреди фазы', () => {
    const b = breathing(4, 0, 4)
    b.start()
    sec(2)
    b.stopBreathing()
    expect(b.active.value).toBe(false)
    expect(b.phaseVisible.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('после остановки фазы больше не меняются', () => {
    const b = breathing(4, 0, 4)
    b.start()
    sec(2)
    b.stopBreathing()
    const before = b.phase.value
    sec(100)
    expect(b.phase.value).toBe(before)
    expect(b.active.value).toBe(false)
  })

  it('stopBreathing без запуска не падает', () => {
    const b = useBreathing()
    expect(() => b.stopBreathing()).not.toThrow()
    expect(b.active.value).toBe(false)
  })

  it('после остановки можно начать заново с «Вдоха»', () => {
    const b = breathing(4, 0, 4)
    b.start()
    sec(5)
    expect(b.phase.value).toBe('Выдох')
    b.stopBreathing()
    b.start()
    expect(b.phase.value).toBe('Вдох')
    expect(b.phaseVisible.value).toBe(true)
  })

  it('вызывает отложенный колбэк мягкой остановки и только один раз', () => {
    const b = breathing(4, 0, 4)
    const done = vi.fn()
    b.start()
    sec(1)
    b.requestGracefulStop(done)
    b.stopBreathing()
    expect(done).toHaveBeenCalledTimes(1)
    sec(100)
    expect(done).toHaveBeenCalledTimes(1)
  })
})

describe('useBreathing: requestGracefulStop', () => {
  it('когда дыхание не идёт, колбэк вызывается сразу', () => {
    const b = useBreathing()
    const done = vi.fn()
    b.requestGracefulStop(done)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('когда дыхание не идёт, вызов без колбэка не падает', () => {
    const b = useBreathing()
    expect(() => b.requestGracefulStop()).not.toThrow()
  })

  it('дожидается конца текущей фазы и только потом вызывает колбэк', () => {
    const b = breathing(4, 0, 4)
    const done = vi.fn()
    b.start()
    sec(1)
    b.requestGracefulStop(done)

    expect(done).not.toHaveBeenCalled()
    expect(b.active.value).toBe(true)
    expect(b.phase.value).toBe('Вдох')
    expect(b.phaseVisible.value).toBe(true)

    sec(2.999)
    expect(done).not.toHaveBeenCalled() // до конца вдоха ещё миллисекунда
    sec(0.001)
    expect(done).toHaveBeenCalledTimes(1)
    expect(b.active.value).toBe(false)
    expect(b.phaseVisible.value).toBe(false)
  })

  it('следующая фаза после остановки не стартует', () => {
    const b = breathing(4, 0, 4)
    b.start()
    sec(1)
    b.requestGracefulStop()
    sec(3)
    expect(b.phase.value).toBe('Вдох') // «Выдох» не запускался
    expect(vi.getTimerCount()).toBe(0)
    sec(100)
    expect(b.active.value).toBe(false)
  })

  it('в середине задержки ждёт её конца, а не конца вдоха', () => {
    const b = breathing(4, 7, 8)
    const done = vi.fn()
    b.start()
    sec(5) // идёт задержка (с 4-й по 11-ю секунду)
    expect(b.phase.value).toBe('Задержка')
    b.requestGracefulStop(done)
    sec(5.999)
    expect(done).not.toHaveBeenCalled()
    sec(0.001)
    expect(done).toHaveBeenCalledTimes(1)
    expect(b.active.value).toBe(false)
  })

  it('на выдохе ждёт конца выдоха', () => {
    const b = breathing(4, 0, 6)
    const done = vi.fn()
    b.start()
    sec(4)
    expect(b.phase.value).toBe('Выдох')
    b.requestGracefulStop(done)
    sec(6)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('без колбэка тоже останавливается на границе фаз', () => {
    const b = breathing(4, 0, 4)
    b.start()
    b.requestGracefulStop()
    sec(4)
    expect(b.active.value).toBe(false)
  })

  it('после мягкой остановки можно запустить сессию заново, и флаг остановки не «залипает»', () => {
    const b = breathing(4, 0, 4)
    b.start()
    b.requestGracefulStop()
    sec(4)
    expect(b.active.value).toBe(false)

    b.start()
    sec(100)
    expect(b.active.value).toBe(true)
  })

  it('повторный запрос заменяет колбэк: срабатывает последний', () => {
    const b = breathing(4, 0, 4)
    const first = vi.fn()
    const second = vi.fn()
    b.start()
    b.requestGracefulStop(first)
    b.requestGracefulStop(second)
    sec(4)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('сессия «дошла до конца»: таймер сессии вызывает мягкую остановку, дыхание договаривает цикл', () => {
    const b = breathing(4, 0, 4)
    const finished = vi.fn()
    b.start()
    // сессия закончилась на 5-й секунде, то есть посреди выдоха (4-8 с)
    sec(5)
    b.requestGracefulStop(finished)
    expect(finished).not.toHaveBeenCalled()
    sec(3)
    expect(finished).toHaveBeenCalledTimes(1)
    expect(b.phaseVisible.value).toBe(false)
  })
})

describe('useBreathing: находка Спринта 11', () => {
  it('двойной start() заводит два параллельных цикла, а stopBreathing гасит только последний таймер', () => {
    // Тест фиксирует текущее поведение, код не менялся. Из интерфейса двойной старт не приходит,
    // а осиротевший таймер безвреден: step() видит active = false и выходит. Исправление (если нужно) за Спринтом 15.
    const b = useBreathing()
    b.start()
    b.start()
    expect(vi.getTimerCount()).toBe(2)
    b.stopBreathing()
    expect(vi.getTimerCount()).toBe(1) // сирота
    sec(10)
    expect(b.active.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0) // отработал вхолостую и пропал
  })
})
