import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeAudioContext, installFakeAudio } from '../helpers/fakeAudio'
import { useTimer } from '~/composables/useTimer'
import { useBreathing } from '~/composables/useBreathing'

// Связка useTimer + useBreathing так, как её собирает session.vue (упрощённо): таймер кончился, дыхание договаривает
// текущую фазу и только потом сессия закрывается. Сам экран (подготовка, ожидание выдоха, возврат) покрывают
// Спринты 12 и 14, здесь только логика на уровне композаблов.

beforeEach(() => {
  vi.useFakeTimers()
  installFakeAudio()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const sec = (n: number) => vi.advanceTimersByTime(n * 1000)

/** Сессия на 1 минуту, ритм 3-0-4 (цикл 7 с): на 60-й секунде идёт выдох, который кончится на 63-й */
function session() {
  const timer = useTimer(1)
  const breathing = useBreathing()
  breathing.config.inhale = 3
  breathing.config.hold = 0
  breathing.config.exhale = 4
  const done = vi.fn()
  const begin = () => {
    timer.start(() => breathing.requestGracefulStop(done))
    breathing.start()
  }
  return { timer, breathing, done, begin }
}

describe('сессия дыхания: от старта до конца', () => {
  it('таймер вышел посреди выдоха: колокольчик сразу, конец сессии после выдоха', () => {
    const { timer, breathing, done, begin } = session()
    begin()

    sec(59.999)
    expect(timer.running.value).toBe(true)
    expect(done).not.toHaveBeenCalled()

    sec(0.001) // 60-я секунда: таймер вышел
    expect(timer.running.value).toBe(false)
    expect(timer.remaining.value).toBe(0)
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(1) // колокольчик сыграл
    expect(breathing.phase.value).toBe('Выдох')
    expect(breathing.active.value).toBe(true) // выдох договаривается
    expect(done).not.toHaveBeenCalled()

    sec(2.999) // 62.999
    expect(done).not.toHaveBeenCalled()
    sec(0.001) // 63-я: выдох кончился
    expect(done).toHaveBeenCalledTimes(1)
    expect(breathing.active.value).toBe(false)
    expect(breathing.phaseVisible.value).toBe(false)
  })

  it('после конца сессии ничего не тикает и не вызывается повторно', () => {
    const { breathing, done, begin } = session()
    begin()
    sec(63)
    expect(done).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
    sec(600)
    expect(done).toHaveBeenCalledTimes(1)
    expect(breathing.active.value).toBe(false)
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(1) // колокольчик один
  })

  it('пауза и продолжение: остаток времени сохраняется, цикл дыхания начинается заново со «Вдоха»', () => {
    const { timer, breathing, done, begin } = session()
    begin()
    sec(10) // 10-я секунда: пошёл второй цикл дыхания
    // пауза: как pause() в session.vue
    timer.pause()
    breathing.stopBreathing()
    sec(300)
    expect(timer.remaining.value).toBe(50)
    expect(done).not.toHaveBeenCalled()
    expect(breathing.active.value).toBe(false)

    // продолжение: как resume() в session.vue
    timer.start(() => breathing.requestGracefulStop(done))
    breathing.start()
    expect(breathing.phase.value).toBe('Вдох')

    sec(49.999)
    expect(done).not.toHaveBeenCalled()
    expect(timer.running.value).toBe(true)
    sec(0.001) // время вышло, снова посреди цикла
    expect(timer.running.value).toBe(false)
    sec(10) // дыхание договорило свою фазу
    expect(done).toHaveBeenCalledTimes(1)
    expect(breathing.active.value).toBe(false)
  })

  it('второй сеанс подряд с теми же объектами идёт с полной длительности и снова звонит колокольчик', () => {
    const { timer, breathing, done, begin } = session()
    begin()
    sec(63)
    expect(done).toHaveBeenCalledTimes(1)

    begin()
    expect(timer.remaining.value).toBe(60)
    expect(breathing.phase.value).toBe('Вдох')
    sec(63)
    expect(done).toHaveBeenCalledTimes(2)
    expect(FakeAudioContext.instances).toHaveLength(1) // контекст один (решение Спринта 3)
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(2)
  })
})
