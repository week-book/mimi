import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeAudioContext, installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'

// Звук мы не проверяем (это на слух). Проверяем только то, что можно проверить без ушей:
// start/stop, что не плодятся лишние AudioContext (решение Спринта 3) и что без Web Audio ничего не падает.

// Модульное состояние у useAlarmMelody, useUiSounds и useMeditationAudio: берём свежие копии.
async function freshMelody() {
  vi.resetModules()
  return (await import('~/composables/useAlarmMelody')).useAlarmMelody()
}
async function freshUiSounds() {
  vi.resetModules()
  return (await import('~/composables/useUiSounds')).useUiSounds()
}
async function freshMeditationAudio() {
  vi.resetModules()
  return (await import('~/composables/useMeditationAudio')).useMeditationAudio
}

const ctxs = () => FakeAudioContext.instances
const oscCount = () => ctxs().reduce((n, c) => n + c.oscillators.length, 0)

let ls: FakeStorage

beforeEach(() => {
  vi.useFakeTimers()
  installFakeAudio()
  ls = installFakeStorage()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useBreathCue', () => {
  it('стиль по умолчанию «tone», setStyle его меняет', () => {
    const cue = useBreathCue()
    expect(cue.style.value).toBe('tone')
    cue.setStyle('pulses')
    expect(cue.style.value).toBe('pulses')
  })

  it('tone: один звук на фазу, частота зависит от фазы', () => {
    const cue = useBreathCue()
    cue.playCue('inhale')
    cue.playCue('hold')
    cue.playCue('exhale')
    const freqs = ctxs()[0]!.oscillators.map((o) => o.frequency.value)
    expect(freqs).toEqual([520, 340, 260])
    for (const o of ctxs()[0]!.oscillators) {
      expect(o.start).toHaveBeenCalledTimes(1)
      expect(o.stop).toHaveBeenCalledTimes(1)
    }
  })

  it('off: тишина и AudioContext даже не создаётся', () => {
    const cue = useBreathCue()
    cue.setStyle('off')
    cue.playCue('inhale')
    cue.playCue('exhale')
    vi.advanceTimersByTime(2000)
    expect(ctxs()).toHaveLength(0)
  })

  it.each([
    ['inhale', 1],
    ['hold', 2],
    ['exhale', 3],
  ] as const)('pulses: на фазе «%s» %s импульса(ов) с шагом 160 мс', (phase, count) => {
    const cue = useBreathCue()
    cue.setStyle('pulses')
    cue.playCue(phase)
    expect(oscCount()).toBe(0) // даже первый импульс стоит на таймере (0 мс)
    vi.advanceTimersByTime(0)
    expect(oscCount()).toBe(1)
    vi.advanceTimersByTime(1000)
    expect(oscCount()).toBe(count)
  })

  it('interval: два звука; вдох идёт вверх, выдох вниз', () => {
    const up = useBreathCue()
    up.setStyle('interval')
    up.playCue('inhale')
    vi.advanceTimersByTime(300)
    expect(ctxs()[0]!.oscillators.map((o) => o.frequency.value)).toEqual([260, 520])

    FakeAudioContext.instances = []
    const down = useBreathCue()
    down.setStyle('interval')
    down.playCue('exhale')
    vi.advanceTimersByTime(300)
    expect(ctxs()[0]!.oscillators.map((o) => o.frequency.value)).toEqual([520, 260])
  })

  it('не плодит AudioContext: десятки сигналов, один контекст', () => {
    const cue = useBreathCue()
    cue.setStyle('pulses')
    for (let i = 0; i < 20; i++) cue.playCue('exhale')
    vi.advanceTimersByTime(2000)
    expect(ctxs()).toHaveLength(1)
  })

  it('preview играет заданный стиль и не меняет выбранный', () => {
    const cue = useBreathCue()
    cue.setStyle('tone')
    cue.preview('inhale', 'off')
    expect(ctxs()).toHaveLength(0)
    cue.preview('inhale', 'tone')
    expect(oscCount()).toBe(1)
    expect(cue.style.value).toBe('tone')
  })

  it('усыплённый контекст «будится»', () => {
    const cue = useBreathCue()
    cue.playCue('inhale')
    ctxs()[0]!.state = 'suspended'
    cue.playCue('inhale')
    expect(ctxs()[0]!.resume).toHaveBeenCalledTimes(1)
  })

  it('без Web Audio не падает', () => {
    vi.stubGlobal('AudioContext', undefined)
    const cue = useBreathCue()
    cue.setStyle('interval')
    expect(() => {
      cue.playCue('inhale')
      vi.advanceTimersByTime(500)
    }).not.toThrow()
  })
})

describe('useLofi', () => {
  it('start / stop: флаг playing и один AudioContext', () => {
    const lofi = useLofi()
    expect(lofi.playing.value).toBe(false)
    lofi.start()
    expect(lofi.playing.value).toBe(true)
    expect(ctxs()).toHaveLength(1)
    lofi.stop()
    expect(lofi.playing.value).toBe(false)
  })

  it('пока не играет, AudioContext не создаётся', () => {
    useLofi()
    expect(ctxs()).toHaveLength(0)
  })

  it('планировщик работает, пока играет, и замолкает после stop', () => {
    const lofi = useLofi()
    lofi.start()
    vi.advanceTimersByTime(100)
    const played = oscCount()
    expect(played).toBeGreaterThan(0) // пошли ноты
    lofi.stop()
    const timersAfterStop = vi.getTimerCount()
    vi.advanceTimersByTime(5000)
    expect(oscCount()).toBe(played) // новых нот нет
    expect(vi.getTimerCount()).toBeLessThanOrEqual(timersAfterStop)
  })

  it('stop гасит планировщик: интервалов не остаётся', () => {
    const lofi = useLofi()
    lofi.start()
    lofi.stop()
    vi.advanceTimersByTime(1000) // дожить до таймера «остановить треск»
    expect(vi.getTimerCount()).toBe(0)
  })

  it('повторный start во время игры ничего не дублирует', () => {
    const lofi = useLofi()
    lofi.start()
    const timers = vi.getTimerCount()
    lofi.start()
    expect(vi.getTimerCount()).toBe(timers)
    expect(ctxs()).toHaveLength(1)
  })

  it('stop без start безопасен', () => {
    const lofi = useLofi()
    expect(() => lofi.stop()).not.toThrow()
    expect(lofi.playing.value).toBe(false)
  })

  it('несколько циклов start / stop: контекст всё равно один', () => {
    const lofi = useLofi()
    for (let i = 0; i < 5; i++) {
      lofi.start()
      vi.advanceTimersByTime(200)
      lofi.stop()
      vi.advanceTimersByTime(1000)
    }
    expect(ctxs()).toHaveLength(1)
  })

  it('toggle включает и выключает', () => {
    const lofi = useLofi()
    lofi.toggle()
    expect(lofi.playing.value).toBe(true)
    lofi.toggle()
    expect(lofi.playing.value).toBe(false)
  })

  it('setVolume меняет громкость до старта и во время игры', () => {
    const lofi = useLofi()
    expect(lofi.volume.value).toBe(0.5)
    lofi.setVolume(0.2)
    expect(lofi.volume.value).toBe(0.2)
    lofi.start()
    expect(() => lofi.setVolume(0.9)).not.toThrow()
    expect(lofi.volume.value).toBe(0.9)
  })

  it('усыплённый контекст «будится» на старте', () => {
    const lofi = useLofi()
    lofi.start()
    lofi.stop()
    ctxs()[0]!.state = 'suspended'
    lofi.start()
    expect(ctxs()[0]!.resume).toHaveBeenCalledTimes(1)
  })

  it('без Web Audio start тихо ничего не делает', () => {
    vi.stubGlobal('AudioContext', undefined)
    const lofi = useLofi()
    expect(() => lofi.start()).not.toThrow()
    expect(lofi.playing.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('useMeditationAudio: один экземпляр на всё приложение', () => {
  it('повторные вызовы отдают те же lofi и cue', async () => {
    const useMeditationAudio = await freshMeditationAudio()
    const a = useMeditationAudio()
    const b = useMeditationAudio()
    expect(a.lofi).toBe(b.lofi)
    expect(a.cue).toBe(b.cue)
  })

  it('заход на экраны «Покой» и «Сессия» много раз не плодит контексты: по одному на lofi и на сигналы', async () => {
    const useMeditationAudio = await freshMeditationAudio()
    for (let i = 0; i < 6; i++) {
      const { lofi, cue } = useMeditationAudio()
      lofi.start()
      cue.playCue('inhale')
      lofi.stop()
    }
    expect(ctxs()).toHaveLength(2)
  })
})

describe('useAlarmMelody', () => {
  it('start (по кругу) и stop', async () => {
    const m = await freshMelody()
    expect(m.playing.value).toBe(false)
    m.start({ loop: true })
    expect(m.playing.value).toBe(true)
    expect(ctxs()).toHaveLength(1)
    m.stop()
    expect(m.playing.value).toBe(false)
  })

  it('по кругу играет, пока не остановят: через 5 минут всё ещё playing', async () => {
    const m = await freshMelody()
    m.start({ loop: true })
    vi.advanceTimersByTime(5 * 60_000)
    expect(m.playing.value).toBe(true)
    expect(ctxs()).toHaveLength(1)
  })

  it('один проход (предпрослушивание) сам заканчивается примерно через 14 секунд', async () => {
    const m = await freshMelody()
    m.start()
    vi.advanceTimersByTime(14_000)
    expect(m.playing.value).toBe(true)
    vi.advanceTimersByTime(400)
    expect(m.playing.value).toBe(false)
  })

  it('stop сразу останавливает и таймеры, и флаг; после затухания шина отключается', async () => {
    const m = await freshMelody()
    m.start({ loop: true })
    m.stop()
    expect(m.playing.value).toBe(false)
    vi.advanceTimersByTime(500)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stop без start безопасен', async () => {
    const m = await freshMelody()
    expect(() => m.stop()).not.toThrow()
  })

  it('повторный start перезапускает мелодию, но AudioContext один (общий на всё приложение)', async () => {
    const m = await freshMelody()
    for (let i = 0; i < 5; i++) m.start({ loop: true })
    expect(m.playing.value).toBe(true)
    expect(ctxs()).toHaveLength(1)
  })

  it('перезапуск не оставляет старый «цикл»: после остановки таймеров нет', async () => {
    const m = await freshMelody()
    m.start({ loop: true })
    m.start({ loop: true })
    m.stop()
    vi.advanceTimersByTime(1000)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('toggle включает и выключает', async () => {
    const m = await freshMelody()
    m.toggle({ loop: true })
    expect(m.playing.value).toBe(true)
    m.toggle()
    expect(m.playing.value).toBe(false)
  })

  it('обычный подъём: громкость сразу 1; мягкий: нарастает за 60 секунд', async () => {
    const plain = await freshMelody()
    plain.start({ loop: true })
    const plainBus = ctxs()[0]!.gains[0]!
    expect(plainBus.gain.value).toBe(1)
    expect(plainBus.gain.exponentialRampToValueAtTime).not.toHaveBeenCalled()
    plain.stop()

    FakeAudioContext.instances = []
    const gentle = await freshMelody()
    gentle.start({ loop: true, gentle: true })
    const gentleBus = ctxs()[0]!.gains[0]!
    expect(gentleBus.gain.setValueAtTime).toHaveBeenCalledWith(0.03, 0)
    expect(gentleBus.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(1, 60)
  })

  it('усыплённый контекст «будится»', async () => {
    const m = await freshMelody()
    m.start({ loop: true })
    ctxs()[0]!.state = 'suspended'
    m.start({ loop: true })
    expect(ctxs()[0]!.resume).toHaveBeenCalledTimes(1)
  })

  it('без Web Audio start ничего не делает', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const m = await freshMelody()
    expect(() => m.start({ loop: true })).not.toThrow()
    expect(m.playing.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('useUiSounds', () => {
  // Таймеры не нужны, а watch сохранения срабатывает на микрозадаче
  const flush = () => vi.advanceTimersByTimeAsync(0)

  it('по умолчанию включены', async () => {
    const s = await freshUiSounds()
    expect(s.enabled.value).toBe(true)
  })

  it('читает сохранённое «выключено»', async () => {
    ls.seed('mimi:uisounds:v1', 'off')
    const s = await freshUiSounds()
    expect(s.enabled.value).toBe(false)
  })

  it('мусор в хранилище трактуется как «включено»', async () => {
    ls.seed('mimi:uisounds:v1', '{"что-то":1}')
    const s = await freshUiSounds()
    expect(s.enabled.value).toBe(true)
  })

  it('хранилище бросает исключение на чтении: звуки остаются включёнными', async () => {
    ls.failGet = true
    const s = await freshUiSounds()
    expect(s.enabled.value).toBe(true)
  })

  it('смена настройки сохраняется', async () => {
    const s = await freshUiSounds()
    s.enabled.value = false
    await flush()
    expect(ls.peek('mimi:settings:v1')).toContain('"sounds":false')
    s.enabled.value = true
    await flush()
    expect(ls.peek('mimi:settings:v1')).toContain('"sounds":true')
  })

  it('хранилище бросает исключение на записи: не падаем', async () => {
    const s = await freshUiSounds()
    ls.failSet = true
    s.enabled.value = false
    await expect(flush()).resolves.not.toThrow()
    expect(s.enabled.value).toBe(false)
  })

  it('выключены: ни звука, ни AudioContext', async () => {
    ls.seed('mimi:uisounds:v1', 'off')
    const s = await freshUiSounds()
    s.tap()
    s.toggle(true)
    s.giggle()
    s.yawn()
    expect(ctxs()).toHaveLength(0)
  })

  it('tap: один короткий звук', async () => {
    const s = await freshUiSounds()
    s.tap()
    expect(oscCount()).toBe(1)
    expect(ctxs()[0]!.oscillators[0]!.start).toHaveBeenCalledTimes(1)
  })

  it('toggle: звук скользит вверх при включении и вниз при выключении', async () => {
    const s = await freshUiSounds()
    s.toggle(true)
    s.toggle(false)
    const [on, off] = ctxs()[0]!.oscillators
    expect(on!.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(990, expect.any(Number))
    expect(off!.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(480, expect.any(Number))
  })

  it('giggle: три нотки, yawn: одна длинная', async () => {
    const s = await freshUiSounds()
    s.giggle()
    expect(oscCount()).toBe(3)
    s.yawn()
    expect(oscCount()).toBe(4)
  })

  it('не плодит AudioContext: сотня касаний, один контекст', async () => {
    const s = await freshUiSounds()
    for (let i = 0; i < 100; i++) s.tap()
    expect(ctxs()).toHaveLength(1)
  })

  it('усыплённый контекст «будится»', async () => {
    const s = await freshUiSounds()
    s.tap()
    ctxs()[0]!.state = 'suspended'
    s.tap()
    expect(ctxs()[0]!.resume).toHaveBeenCalledTimes(1)
  })

  it('tick не чаще раза в 60 мс', async () => {
    const s = await freshUiSounds()
    s.tick()
    s.tick()
    await vi.advanceTimersByTimeAsync(59)
    s.tick()
    expect(oscCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    s.tick()
    expect(oscCount()).toBe(2)
  })

  it('select: один звук, success: два; контекст тот же', async () => {
    const s = await freshUiSounds()
    s.select()
    expect(oscCount()).toBe(1)
    s.success()
    expect(oscCount()).toBe(3)
    expect(ctxs()).toHaveLength(1)
  })

  it('выключены: tick, select и success молчат', async () => {
    ls.seed('mimi:uisounds:v1', 'off')
    const s = await freshUiSounds()
    s.tick()
    s.select()
    s.success()
    expect(ctxs()).toHaveLength(0)
  })

  it('без Web Audio не падает', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const s = await freshUiSounds()
    expect(() => {
      s.tap()
      s.giggle()
    }).not.toThrow()
  })
})
