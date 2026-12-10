import { ref, watch } from 'vue'

// Мягкие звуки интерфейса. Один AudioContext на всё приложение
// (та же причина, что у useMeditationAudio). Звуки тихие и короткие.
const KEY = 'mimi:uisounds:v1'
/** Чаще тик не играет: быстрая прокрутка барабана иначе трещит (таблица отклика) */
export const TICK_GAP_MS = 60
let lastTick = -Infinity
const enabled = ref(true)
let loaded = false
let ctx: AudioContext | null = null

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try {
    enabled.value = localStorage.getItem(KEY) !== 'off'
  } catch {
    /* хранилище недоступно: оставляем включённым */
  }
  watch(enabled, (v) => {
    try {
      localStorage.setItem(KEY, v ? 'on' : 'off')
    } catch {
      /* не страшно */
    }
  })
}

function audio(): AudioContext | null {
  if (ctx) return ctx
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx = new Ctor()
  return ctx
}

/** Один мягкий «бульк»: синус с быстрой атакой и плавным затуханием. */
function blip(freq: number, at: number, dur: number, peak: number, slideTo?: number) {
  const c = audio()
  if (!c) return
  const t = c.currentTime + at
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq, t)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g)
  g.connect(c.destination)
  osc.start(t)
  osc.stop(t + dur + 0.05)
}

function play(fn: () => void) {
  if (!enabled.value) return
  const c = audio()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  fn()
}

export function useUiSounds() {
  load()
  return {
    enabled,
    /** лёгкое касание кнопки или вкладки */
    tap: () => play(() => blip(880, 0, 0.09, 0.05)),
    /** сухой короткий тик: шаг барабана, вкладка сменилась под пальцем */
    tick: () =>
      play(() => {
        const now = Date.now()
        // since < 0: часы перевели назад, тик не должен замолчать
        const since = now - lastTick
        if (since >= 0 && since < TICK_GAP_MS) return
        lastTick = now
        blip(1320, 0, 0.035, 0.035)
      }),
    /** выбор чипа или дня недели: чуть выше tap */
    select: () => play(() => blip(1047, 0, 0.09, 0.05)),
    /** получилось (будильник сохранён): восходящий звоночек */
    success: () =>
      play(() => {
        blip(1047, 0, 0.12, 0.06)
        blip(1568, 0.1, 0.22, 0.05)
      }),
    /** переключатель: вверх при включении, вниз при выключении */
    toggle: (on: boolean) =>
      play(() => (on ? blip(660, 0, 0.1, 0.06, 990) : blip(760, 0, 0.1, 0.05, 480))),
    /** Мими хихикает: три маленькие нотки вверх */
    giggle: () =>
      play(() => {
        blip(784, 0, 0.1, 0.06)
        blip(988, 0.09, 0.1, 0.06)
        blip(1175, 0.18, 0.16, 0.05)
      }),
    /** Мими зевает: длинная нисходящая нота */
    yawn: () => play(() => blip(420, 0, 0.7, 0.04, 260)),
  }
}
