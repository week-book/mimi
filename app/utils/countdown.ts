// Таймер: состояния и расчёты (Спринт 27). Чистые функции без Vue и без часов: «сейчас» приходит параметром.
// Хранится конечный момент (endAt), а не оставшиеся секунды: так отсчёт не зависит от того,
// как часто WebView будит страницу, и переживает перезапуск приложения.

/** Самое длинное значение барабанов: 23:59:59 */
export const MAX_SECONDS = 24 * 3600 - 1
export const DEFAULT_SECONDS = 5 * 60
export const QUICK_MINUTES = [1, 5, 10, 15]
/** Столько звонок таймера звонит в браузере, если его не выключили (как у будильника) */
export const COUNTDOWN_WEB_RING_MS = 10 * 60_000

export type CountdownState =
  | { status: 'idle' } // «выбран»: время на барабанах, отсчёта нет
  | { status: 'running'; totalMs: number; endAt: number }
  | { status: 'paused'; totalMs: number; remainingMs: number }
  | { status: 'finished'; totalMs: number; endAt: number } // время вышло, ждём «Готово» или «Ещё раз»

export const IDLE: CountdownState = { status: 'idle' }

/** Целое число секунд от 1 до MAX_SECONDS; всё остальное заменяется на `fallback` */
export function clampSeconds(value: unknown, fallback = DEFAULT_SECONDS): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(MAX_SECONDS, Math.max(1, Math.round(value)))
}

export const toSeconds = (h: number, m: number, s: number) => h * 3600 + m * 60 + s
export function fromSeconds(total: number) {
  const t = Math.max(0, Math.floor(total))
  return { h: Math.floor(t / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 }
}

export function startCountdown(seconds: number, now: number): CountdownState {
  const totalMs = clampSeconds(seconds) * 1000
  return { status: 'running', totalMs, endAt: now + totalMs }
}

/** Пауза сверяется с часами: если время уже вышло, пауза заканчивает отсчёт, а не растягивает его */
export function pauseCountdown(s: CountdownState, now: number): CountdownState {
  if (s.status !== 'running') return s
  const remainingMs = s.endAt - now
  if (remainingMs <= 0) return { status: 'finished', totalMs: s.totalMs, endAt: s.endAt }
  return { status: 'paused', totalMs: s.totalMs, remainingMs }
}

export function resumeCountdown(s: CountdownState, now: number): CountdownState {
  if (s.status !== 'paused') return s
  return { status: 'running', totalMs: s.totalMs, endAt: now + s.remainingMs }
}

/** «Ещё раз» на экране «Время вышло»: тот же срок с этого момента */
export function restartCountdown(s: CountdownState, now: number): CountdownState {
  if (s.status !== 'finished') return s
  return { status: 'running', totalMs: s.totalMs, endAt: now + s.totalMs }
}

/** Время вышло? Возвращает то же состояние, если нет (чтобы можно было сравнить по ссылке) */
export function tickCountdown(s: CountdownState, now: number): CountdownState {
  if (s.status === 'running' && now >= s.endAt) return { status: 'finished', totalMs: s.totalMs, endAt: s.endAt }
  return s
}

export function remainingMs(s: CountdownState, now: number): number {
  if (s.status === 'running') return Math.max(0, s.endAt - now)
  if (s.status === 'paused') return s.remainingMs
  return 0
}

/** Сколько осталось в долях от всего срока: 1 в начале, 0 в конце */
export function progressLeft(s: CountdownState, now: number): number {
  if (s.status === 'idle') return 0
  if (s.totalMs <= 0) return 0
  return Math.min(1, remainingMs(s, now) / s.totalMs)
}

/** «04:32», от часа «1:04:32». Секунды округляются вверх: ноль на экране бывает только когда время вышло */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const { h, m, s } = fromSeconds(total)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

/** Срок словами: «10 мин», «1 ч 30 мин», «45 с», «1 мин 30 с» */
export function formatDuration(totalSeconds: number): string {
  const { h, m, s } = fromSeconds(totalSeconds)
  const parts: string[] = []
  if (h) parts.push(`${h} ч`)
  if (m) parts.push(`${m} мин`)
  if (s || !parts.length) parts.push(`${s} с`)
  return parts.join(' ')
}

// ---------- хранилище ----------

export interface SavedCountdown {
  seconds: number
  state: CountdownState
}

const finiteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * Данным из хранилища не доверяем: каждое поле проверяется отдельно, неизвестное состояние становится «выбран».
 * Если часы телефона отвели назад, конечный момент не может быть дальше полного срока от «сейчас».
 */
export function sanitizeCountdown(raw: unknown, now: number): SavedCountdown {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { seconds?: unknown; state?: unknown }
  const seconds = clampSeconds(r.seconds)
  const s = (r.state && typeof r.state === 'object' ? r.state : {}) as Record<string, unknown>
  const totalMs = finiteNumber(s.totalMs) ? Math.min(MAX_SECONDS * 1000, Math.max(1000, Math.round(s.totalMs))) : 0
  if (!totalMs) return { seconds, state: IDLE }

  if (s.status === 'running' && finiteNumber(s.endAt)) {
    return { seconds, state: { status: 'running', totalMs, endAt: Math.min(s.endAt, now + totalMs) } }
  }
  if (s.status === 'paused' && finiteNumber(s.remainingMs)) {
    return { seconds, state: { status: 'paused', totalMs, remainingMs: Math.min(totalMs, Math.max(1, s.remainingMs)) } }
  }
  if (s.status === 'finished' && finiteNumber(s.endAt)) {
    return { seconds, state: { status: 'finished', totalMs, endAt: Math.min(s.endAt, now) } }
  }
  return { seconds, state: IDLE }
}
