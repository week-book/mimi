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

  it('на ровной секунде pause и stop оставляют одно и то же', () => {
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

describe('useTimer: остаток обновляется на тике', () => {
  it('между тиками значение на экране не меняется само, даже если системные часы прыгнули', () => {
    const t = useTimer(1)
    t.start()
    sec(1)
    vi.setSystemTime(Date.now() + 30_000)
    expect(t.remaining.value).toBe(59) // пересчёт будет на следующем тике (см. «дрейф» ниже)
  })
})

// Гипотеза из заметок («Исходное состояние», находки Спринта 11) подтвердилась: пока каждый тик вычитал ровно секунду,
// притормозивший интервал (свёрнутое приложение, сон экрана) растягивал сессию. Теперь остаток считается от конечного момента.
// Тормоза воспроизводим так: системные часы уходят вперёд, а интервал за это время срабатывает один раз.
describe('useTimer: притормаживание интервалов (дрейф)', () => {
  const T0 = new Date(2026, 2, 10, 9, 0, 0)

  it('запоздавший тик догоняет настоящее время: остаток считается по часам, а не по числу тиков', () => {
    vi.setSystemTime(T0)
    const t = useTimer(1)
    t.start()
    sec(1)
    vi.setSystemTime(T0.getTime() + 31_000) // 30 секунд интервал «спал»
    sec(1) // и сработал один раз; от старта прошло 32 секунды
    expect(t.remaining.value).toBe(28)
  })

  it('если интервал спал дольше сессии, она заканчивается на первом же тике', () => {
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

  it('пауза после «сна» интервала сохраняет настоящий остаток, а не устаревший', () => {
    vi.setSystemTime(T0)
    const t = useTimer(1)
    t.start()
    vi.setSystemTime(T0.getTime() + 20_000) // тиков не было
    t.pause()
    expect(t.remaining.value).toBe(40)
  })

  it('тик на несколько миллисекунд раньше или позже ровной секунды не создаёт зависаний и скачков', () => {
    vi.setSystemTime(T0)
    const early = useTimer(1)
    early.start()
    vi.setSystemTime(T0.getTime() - 5) // часы чуть отстали: тик придёт на 5 мс «раньше»
    sec(1)
    expect(early.remaining.value).toBe(59)
    sec(1)
    expect(early.remaining.value).toBe(58)
    early.stop()

    vi.setSystemTime(T0)
    const late = useTimer(1)
    late.start()
    vi.setSystemTime(T0.getTime() + 5) // и на 5 мс «позже»
    sec(1)
    expect(late.remaining.value).toBe(59)
    sec(1)
    expect(late.remaining.value).toBe(58)
  })

  it('конец сессии при ровных тиках не сдвигается на лишний тик', () => {
    vi.setSystemTime(T0)
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    vi.setSystemTime(T0.getTime() - 5)
    sec(59)
    expect(onFinish).not.toHaveBeenCalled()
    sec(1)
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('пауза, когда время уже вышло, заканчивает сессию: звонок и onFinish один раз', () => {
    vi.setSystemTime(T0)
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    vi.setSystemTime(T0.getTime() + 90_000)
    t.pause()
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(t.running.value).toBe(false)
    expect(t.remaining.value).toBe(0)
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(1)
  })

  it('pause и stop после конца сессии, а также без запуска, ничего не вызывают повторно', () => {
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.pause()
    t.start(onFinish)
    sec(60)
    t.pause()
    t.stop()
    sec(120)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(1)
  })

  it('продолжение после паузы считает от нового конечного момента: время на паузе не вычитается', () => {
    vi.setSystemTime(T0)
    const onFinish = vi.fn()
    const t = useTimer(1)
    t.start(onFinish)
    sec(10) // осталось 50
    t.pause()
    vi.setSystemTime(Date.now() + 10 * 60_000) // долго стояли на паузе
    t.start(onFinish)
    expect(t.remaining.value).toBe(50)
    sec(49)
    expect(onFinish).not.toHaveBeenCalled()
    sec(1)
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('onFinish прежней сессии не вызывается в следующей, если там колбэка нет', () => {
    const first = vi.fn()
    const t = useTimer(1)
    t.start(first)
    sec(60)
    t.start()
    sec(60)
    expect(first).toHaveBeenCalledTimes(1)
  })
})
