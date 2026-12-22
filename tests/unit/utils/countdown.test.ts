import { describe, expect, it } from 'vitest'
import {
  clampSeconds,
  formatDuration,
  formatRemaining,
  fromSeconds,
  IDLE,
  MAX_SECONDS,
  pauseCountdown,
  progressLeft,
  remainingMs,
  restartCountdown,
  resumeCountdown,
  sanitizeCountdown,
  startCountdown,
  tickCountdown,
  toSeconds,
} from '~/utils/countdown'

const T0 = 1_800_000_000_000
const SEC = 1000

describe('startCountdown и tickCountdown', () => {
  it('хранит конечный момент, а не оставшиеся секунды', () => {
    expect(startCountdown(600, T0)).toEqual({ status: 'running', totalMs: 600_000, endAt: T0 + 600_000 })
  })

  it('за миг до конца ещё идёт, в конечный момент и позже закончился', () => {
    const s = startCountdown(10, T0)
    expect(tickCountdown(s, T0 + 9_999)).toBe(s)
    expect(tickCountdown(s, T0 + 10_000)).toEqual({ status: 'finished', totalMs: 10_000, endAt: T0 + 10_000 })
    expect(tickCountdown(s, T0 + 999_999).status).toBe('finished')
  })

  it('«выбран», пауза и «закончился» от времени не меняются', () => {
    const paused = pauseCountdown(startCountdown(60, T0), T0 + 1000)
    const finished = tickCountdown(startCountdown(1, T0), T0 + 5000)
    for (const s of [IDLE, paused, finished]) expect(tickCountdown(s, T0 + 10 ** 9)).toBe(s)
  })

  it('срок ограничен: от секунды до 23:59:59, мусор заменяется значением по умолчанию', () => {
    expect(startCountdown(0, T0)).toMatchObject({ totalMs: 1000 })
    expect(startCountdown(10 ** 9, T0)).toMatchObject({ totalMs: MAX_SECONDS * 1000 })
    expect(clampSeconds(NaN)).toBe(300)
    expect(clampSeconds('5')).toBe(300)
    expect(clampSeconds(Infinity, 42)).toBe(42)
    expect(clampSeconds(12.6)).toBe(13)
  })
})

describe('пауза и продолжение', () => {
  it('пауза запоминает остаток, продолжение отсчитывает именно его', () => {
    const paused = pauseCountdown(startCountdown(600, T0), T0 + 100 * SEC)
    expect(paused).toEqual({ status: 'paused', totalMs: 600_000, remainingMs: 500_000 })
    // сколько ни стоим на паузе, остаток тот же
    expect(remainingMs(paused, T0 + 10 ** 9)).toBe(500_000)
    expect(resumeCountdown(paused, T0 + 3600 * SEC)).toEqual({
      status: 'running',
      totalMs: 600_000,
      endAt: T0 + 3600 * SEC + 500_000,
    })
  })

  it('пауза, застав конец отсчёта, заканчивает его, а не растягивает', () => {
    const s = startCountdown(10, T0)
    expect(pauseCountdown(s, T0 + 10_000)).toEqual({ status: 'finished', totalMs: 10_000, endAt: T0 + 10_000 })
    expect(pauseCountdown(s, T0 + 50_000).status).toBe('finished')
  })

  it('пауза и продолжение в чужом состоянии ничего не делают', () => {
    const paused = pauseCountdown(startCountdown(60, T0), T0)
    const running = startCountdown(60, T0)
    expect(pauseCountdown(IDLE, T0)).toBe(IDLE)
    expect(pauseCountdown(paused, T0)).toBe(paused)
    expect(resumeCountdown(running, T0)).toBe(running)
    expect(resumeCountdown(IDLE, T0)).toBe(IDLE)
  })
})

describe('«Ещё раз»', () => {
  it('тот же срок с этого момента', () => {
    const finished = tickCountdown(startCountdown(600, T0), T0 + 600_000)
    expect(restartCountdown(finished, T0 + 700_000)).toEqual({ status: 'running', totalMs: 600_000, endAt: T0 + 1_300_000 })
  })

  it('работает только на экране «Время вышло»', () => {
    const running = startCountdown(60, T0)
    expect(restartCountdown(running, T0 + 1)).toBe(running)
    expect(restartCountdown(IDLE, T0)).toBe(IDLE)
  })
})

describe('остаток и доля', () => {
  it('остаток не уходит в минус', () => {
    expect(remainingMs(startCountdown(10, T0), T0 + 4000)).toBe(6000)
    expect(remainingMs(startCountdown(10, T0), T0 + 40_000)).toBe(0)
    expect(remainingMs(IDLE, T0)).toBe(0)
  })

  it('доля идёт от 1 до 0 и не выходит за границы', () => {
    const s = startCountdown(10, T0)
    expect(progressLeft(s, T0)).toBe(1)
    expect(progressLeft(s, T0 + 2500)).toBe(0.75)
    expect(progressLeft(s, T0 + 10_000)).toBe(0)
    expect(progressLeft(s, T0 - 5000)).toBe(1) // часы отвели назад
    expect(progressLeft(IDLE, T0)).toBe(0)
  })
})

describe('тексты', () => {
  it.each([
    [0, '00:00'],
    [1, '00:01'],
    [999, '00:01'], // секунды округляются вверх: ноль только когда время вышло
    [1000, '00:01'],
    [272_000, '04:32'],
    [599_001, '10:00'],
    [3_600_000, '1:00:00'],
    [3_872_000, '1:04:32'],
    [86_399_000, '23:59:59'],
    [-5000, '00:00'],
  ])('formatRemaining(%i) = %s', (ms, text) => {
    expect(formatRemaining(ms)).toBe(text)
  })

  it.each([
    [600, '10 мин'],
    [60, '1 мин'],
    [45, '45 с'],
    [90, '1 мин 30 с'],
    [3600, '1 ч'],
    [5400, '1 ч 30 мин'],
    [7510, '2 ч 5 мин 10 с'],
    [MAX_SECONDS, '23 ч 59 мин 59 с'],
    [0, '0 с'],
  ])('formatDuration(%i) = %s', (sec, text) => {
    expect(formatDuration(sec)).toBe(text)
  })

  it('секунды раскладываются на часы, минуты, секунды и обратно', () => {
    expect(fromSeconds(5025)).toEqual({ h: 1, m: 23, s: 45 })
    expect(toSeconds(1, 23, 45)).toBe(5025)
    expect(fromSeconds(MAX_SECONDS)).toEqual({ h: 23, m: 59, s: 59 })
    expect(fromSeconds(-3)).toEqual({ h: 0, m: 0, s: 0 })
  })
})

describe('sanitizeCountdown: подсунули мусор', () => {
  it.each([null, undefined, 42, 'строка', [], {}, { state: 5 }, { state: null }, { seconds: 'х', state: [] }])(
    'мусор %j даёт «выбран» и срок по умолчанию',
    (raw) => {
      expect(sanitizeCountdown(raw, T0)).toEqual({ seconds: 300, state: IDLE })
    },
  )

  it('срок на барабанах проверяется отдельно от состояния', () => {
    expect(sanitizeCountdown({ seconds: 99999999, state: { status: 'idle' } }, T0).seconds).toBe(MAX_SECONDS)
    expect(sanitizeCountdown({ seconds: 0 }, T0).seconds).toBe(1)
    expect(sanitizeCountdown({ seconds: 600 }, T0)).toEqual({ seconds: 600, state: IDLE })
  })

  it('исправное состояние проходит как есть', () => {
    const running = { status: 'running', totalMs: 60_000, endAt: T0 + 30_000 }
    const paused = { status: 'paused', totalMs: 60_000, remainingMs: 20_000 }
    const finished = { status: 'finished', totalMs: 60_000, endAt: T0 - 5000 }
    expect(sanitizeCountdown({ seconds: 60, state: running }, T0).state).toEqual(running)
    expect(sanitizeCountdown({ seconds: 60, state: paused }, T0).state).toEqual(paused)
    expect(sanitizeCountdown({ seconds: 60, state: finished }, T0).state).toEqual(finished)
  })

  it('«идёт» без конечного момента, «пауза» без остатка и неизвестный статус становятся «выбран»', () => {
    expect(sanitizeCountdown({ state: { status: 'running', totalMs: 60_000 } }, T0).state).toBe(IDLE)
    expect(sanitizeCountdown({ state: { status: 'running', totalMs: 60_000, endAt: 'скоро' } }, T0).state).toBe(IDLE)
    expect(sanitizeCountdown({ state: { status: 'paused', totalMs: 60_000, remainingMs: NaN } }, T0).state).toBe(IDLE)
    expect(sanitizeCountdown({ state: { status: 'взорвался', totalMs: 60_000, endAt: T0 } }, T0).state).toBe(IDLE)
    expect(sanitizeCountdown({ state: { status: 'running', endAt: T0 + 1000 } }, T0).state).toBe(IDLE) // нет срока
  })

  it('срок в состоянии ограничен', () => {
    expect(sanitizeCountdown({ state: { status: 'paused', totalMs: 10 ** 12, remainingMs: 10 ** 12 } }, T0).state).toEqual({
      status: 'paused',
      totalMs: MAX_SECONDS * 1000,
      remainingMs: MAX_SECONDS * 1000,
    })
    expect(sanitizeCountdown({ state: { status: 'paused', totalMs: 1, remainingMs: 0 } }, T0).state).toEqual({
      status: 'paused',
      totalMs: 1000,
      remainingMs: 1,
    })
  })

  it('часы телефона отвели назад: конечный момент не дальше полного срока', () => {
    const wrong = { status: 'running', totalMs: 60_000, endAt: T0 + 10 * 3600 * SEC }
    expect(sanitizeCountdown({ state: wrong }, T0).state).toEqual({ status: 'running', totalMs: 60_000, endAt: T0 + 60_000 })
  })

  it('«закончился» не может закончиться в будущем', () => {
    const odd = { status: 'finished', totalMs: 60_000, endAt: T0 + 5000 }
    expect(sanitizeCountdown({ state: odd }, T0).state).toMatchObject({ status: 'finished', endAt: T0 })
  })
})
