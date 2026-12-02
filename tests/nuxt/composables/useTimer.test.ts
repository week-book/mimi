import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeAudioContext, installFakeAudio } from '../helpers/fakeAudio'
import { useTimer } from '~/composables/useTimer'

// Состояние useTimer живёт внутри вызова, а не в модуле, поэтому сбрасывать модули не нужно.
// Часы «перематываем»: ждать настоящие минуты в тестах нельзя.

beforeEach(() => {
  vi.useFakeTimers()
  installFakeAudio()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const sec = (n: number) => vi.advanceTimersByTime(n * 1000)

describe('useTimer: старт и отсчёт', () => {
  it('до старта: полная длительность, не запущен', () => {
    const t = useTimer(5)
    expect(t.totalSeconds.value).toBe(300)
    expect(t.remaining.value).toBe(300)
    expect(t.running.value).toBe(false)
    expect(t.display.value).toBe('05:00')
  })

  it('по умолчанию 5 минут', () => {
    expect(useTimer().remaining.value).toBe(300)
  })

  it('после старта каждую секунду вычитается ровно одна', () => {
    const t = useTimer(5)
    t.start()
    expect(t.running.value).toBe(true)
    sec(1)
    expect(t.remaining.value).toBe(299)
    expect(t.display.value).toBe('04:59')
    sec(59)
    expect(t.remaining.value).toBe(240)
    expect(t.display.value).toBe('04:00')
  })

  it('до первой секунды ничего не меняется', () => {
    const t = useTimer(1)
    t.start()
    vi.advanceTimersByTime(999)
    expect(t.remaining.value).toBe(60)
  })

  it('display: ведущие нули у минут и секунд', () => {
    const t = useTimer(1)
    t.start()
    sec(51)
    expect(t.display.value).toBe('00:09')
  })

  it('повторный start во время работы не заводит второй счётчик', () => {
    const t = useTimer(1)
    t.start()
    t.start()
    sec(3)
    expect(t.remaining.value).toBe(57)
  })
})

describe('useTimer: конец сессии', () => {
  it('onFinish вызывается один раз, ровно в конце', () => {
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    sec(59)
    expect(onFinish).not.toHaveBeenCalled()
    sec(1)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(t.running.value).toBe(false)
    expect(t.remaining.value).toBe(0)
    expect(t.display.value).toBe('00:00')
  })

  it('после конца счётчик не уходит в минус и onFinish не повторяется', () => {
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    sec(60)
    sec(120)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(t.remaining.value).toBe(0)
  })

  it('start без onFinish не падает на конце', () => {
    const t = useTimer(1)
    t.start()
    expect(() => sec(60)).not.toThrow()
    expect(t.running.value).toBe(false)
  })

  it('сигнал: один AudioContext, один осциллятор, запущен один раз', () => {
    const t = useTimer(1)
    t.start()
    sec(60)
    expect(FakeAudioContext.instances).toHaveLength(1)
    const osc = FakeAudioContext.instances[0]!.oscillators
    expect(osc).toHaveLength(1)
    expect(osc[0]!.start).toHaveBeenCalledTimes(1)
    expect(osc[0]!.stop).toHaveBeenCalledTimes(1)
    expect(osc[0]!.frequency.value).toBe(528)
  })

  it('сигнал не звучит, пока сессия не дошла до конца', () => {
    const t = useTimer(1)
    t.start()
    sec(59)
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('несколько сессий подряд не плодят AudioContext (решение Спринта 3)', () => {
    const t = useTimer(1)
    for (let i = 0; i < 4; i++) {
      t.start()
      sec(60)
    }
    expect(FakeAudioContext.instances).toHaveLength(1)
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(4)
  })

  it('усыплённый контекст «будится» перед сигналом', () => {
    const t = useTimer(1)
    t.start()
    sec(60)
    const ctx = FakeAudioContext.instances[0]!
    ctx.state = 'suspended'
    t.start()
    sec(60)
    expect(ctx.resume).toHaveBeenCalledTimes(1)
  })

  it('без Web Audio конец сессии всё равно доходит до onFinish', () => {
    vi.stubGlobal('AudioContext', undefined)
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    expect(() => sec(60)).not.toThrow()
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('префиксный webkitAudioContext используется, если основного нет', () => {
    vi.stubGlobal('AudioContext', undefined)
    vi.stubGlobal('webkitAudioContext', FakeAudioContext)
    const t = useTimer(1)
    t.start()
    sec(60)
    expect(FakeAudioContext.instances).toHaveLength(1)
  })
})

describe('useTimer: повторный старт после конца', () => {
  it('начинает с полной длительности, а не с нуля', () => {
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    sec(60)
    expect(t.remaining.value).toBe(0)

    t.start(onFinish)
    expect(t.remaining.value).toBe(60)
    expect(t.running.value).toBe(true)
    sec(1)
    expect(onFinish).toHaveBeenCalledTimes(1) // мгновенно не завершился
    sec(59)
    expect(onFinish).toHaveBeenCalledTimes(2)
  })

  it('после setDuration новая сессия берёт новую длительность', () => {
    const t = useTimer(1)
    t.start()
    sec(60)
    t.setDuration(2)
    t.start()
    expect(t.remaining.value).toBe(120)
  })
})

describe('useTimer: pause, reset, setDuration', () => {
  it('pause останавливает отсчёт и сохраняет остаток', () => {
    const t = useTimer(1)
    t.start()
    sec(10)
    t.pause()
    expect(t.running.value).toBe(false)
    sec(30)
    expect(t.remaining.value).toBe(50)
  })

  it('после pause start продолжает с остатка', () => {
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    sec(10)
    t.pause()
    t.start(onFinish)
    expect(t.remaining.value).toBe(50)
    sec(49)
    expect(onFinish).not.toHaveBeenCalled()
    sec(1)
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('pause и stop ведут себя одинаково (находка из заметок)', () => {
    const a = useTimer(1)
    const b = useTimer(1)
    a.start()
    b.start()
    sec(7)
    a.pause()
    b.stop()
    sec(20)
    expect(a.remaining.value).toBe(b.remaining.value)
    expect(a.running.value).toBe(b.running.value)
  })

  it('pause без запуска ничего не ломает', () => {
    const t = useTimer(1)
    expect(() => t.pause()).not.toThrow()
    expect(t.remaining.value).toBe(60)
  })

  it('pause во время работы не вызывает onFinish позже', () => {
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    sec(10)
    t.pause()
    sec(600)
    expect(onFinish).not.toHaveBeenCalled()
  })

  it('reset: останавливает и возвращает полную длительность', () => {
    const t = useTimer(1)
    t.start()
    sec(25)
    t.reset()
    expect(t.running.value).toBe(false)
    expect(t.remaining.value).toBe(60)
    sec(10)
    expect(t.remaining.value).toBe(60)
  })

  it('reset после конца сессии', () => {
    const t = useTimer(1)
    t.start()
    sec(60)
    t.reset()
    expect(t.remaining.value).toBe(60)
    expect(t.display.value).toBe('01:00')
  })

  it('setDuration: останавливает, меняет длительность и остаток', () => {
    const t = useTimer(1)
    t.start()
    sec(5)
    t.setDuration(10)
    expect(t.running.value).toBe(false)
    expect(t.totalSeconds.value).toBe(600)
    expect(t.remaining.value).toBe(600)
    expect(t.display.value).toBe('10:00')
    sec(5)
    expect(t.remaining.value).toBe(600)
  })

  it('setDuration не оставляет старый счётчик: после него считается одна секунда за тик', () => {
    const t = useTimer(1)
    t.start()
    t.setDuration(2)
    t.start()
    sec(3)
    expect(t.remaining.value).toBe(117)
  })
})

describe('useTimer: время считается по тикам, а не по часам', () => {
  it('прыжок системных часов без тиков остаток не меняет (находка из заметок, не баг)', () => {
    // Если WebView притормозит интервалы (свёрнутое приложение), сессия растянется.
    // Тест фиксирует текущее поведение; на телефоне оно в Спринте 3 работало.
    const t = useTimer(1)
    t.start()
    sec(1)
    vi.setSystemTime(Date.now() + 30_000)
    expect(t.remaining.value).toBe(59)
  })
})

// Гипотеза из заметок («Исходное состояние», находки Спринта 11): каждый тик вычитает ровно секунду, поэтому,
// если WebView притормозит интервалы (свёрнутое приложение, сон экрана), сессия растягивается.
// Тормоза воспроизводим так: системные часы уходят вперёд, а интервал за это время срабатывает один раз.
describe('useTimer: притормаживание интервалов (дрейф)', () => {
  const T0 = new Date(2026, 2, 10, 9, 0, 0)
  // Пока в useTimer остаток считается по тикам, эти тесты падают (it.fails). Исправление отсчётом от конечного момента
  // идёт следующим коммитом и снимает пометку.

  it.fails('запоздавший тик догоняет настоящее время: остаток считается по часам, а не по числу тиков', () => {
    vi.setSystemTime(T0)
    const t = useTimer(1)
    t.start()
    sec(1)
    vi.setSystemTime(T0.getTime() + 31_000) // 30 секунд интервал «спал»
    sec(1) // и сработал один раз; от старта прошло 32 секунды
    expect(t.remaining.value).toBe(28)
  })

  it.fails('если интервал спал дольше сессии, она заканчивается на первом же тике', () => {
    vi.setSystemTime(T0)
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    vi.setSystemTime(T0.getTime() + 120_000)
    sec(1)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(t.remaining.value).toBe(0)
    expect(t.running.value).toBe(false)
  })

  it.fails('пауза после «сна» интервала сохраняет настоящий остаток, а не устаревший', () => {
    vi.setSystemTime(T0)
    const t = useTimer(1)
    t.start()
    vi.setSystemTime(T0.getTime() + 20_000) // тиков не было
    t.pause()
    expect(t.remaining.value).toBe(40)
  })
})
