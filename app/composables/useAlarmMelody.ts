import { ref } from 'vue'

// «Утренний колокольчик». Ноты и тембр те же, что в scripts/make-alarm-sound.py:
// оттуда берётся WAV, который звонит на Android. Если меняешь здесь, меняй и там.
const BPM = 72
const BEAT = 60 / BPM
const LOOP_SECONDS = 16 * BEAT

// [доля такта, MIDI-нота, громкость]
const BELLS: [number, number, number][] = [
  [0, 76, 1.0], [1, 79, 0.8], [2, 84, 0.9], [3, 79, 0.7],
  [4, 74, 1.0], [5, 79, 0.8], [6, 81, 0.9], [7, 79, 0.7],
  [8, 76, 1.0], [9, 81, 0.8], [10, 84, 0.9], [11, 88, 0.8],
  [12, 86, 1.0], [13, 84, 0.8], [14, 81, 0.7], [15, 79, 0.6],
]
const PADS: [number, number, number][] = [[0, 60, 0.7], [4, 55, 0.7], [8, 57, 0.7], [12, 53, 0.7]]

// [множитель частоты, громкость, постоянная затухания в секундах]
const BELL_PARTIALS: [number, number, number][] = [[1, 1, 1.1], [2, 0.3, 0.6], [3, 0.1, 0.35], [4.2, 0.05, 0.2]]
const PAD_PARTIALS: [number, number, number][] = [[1, 0.5, 1.4]]

const NOTE_LEVEL = 0.22 // общий уровень: в WAV громкость выровнена иначе, здесь достаточно «приятно на слух»
const GENTLE_RAMP_SECONDS = 60

const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

// Один экземпляр на всё приложение: AudioContext не копятся (та же причина, что у useMeditationAudio).
const playing = ref(false)
let ctx: AudioContext | null = null
let bus: GainNode | null = null
let loopTimer: ReturnType<typeof setTimeout> | null = null
let endTimer: ReturnType<typeof setTimeout> | null = null

function ensureContext(): AudioContext | null {
  if (ctx) return ctx
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  ctx = new AudioCtx()
  return ctx
}

function playNote(
  audio: AudioContext,
  out: AudioNode,
  at: number,
  midi: number,
  velocity: number,
  partials: [number, number, number][],
  attack: number,
) {
  for (const [mult, gain, tau] of partials) {
    const osc = audio.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = midiToFreq(midi) * mult

    const g = audio.createGain()
    const peak = NOTE_LEVEL * velocity * gain
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak, at + attack)
    g.gain.setTargetAtTime(0, at + attack, tau)

    osc.connect(g)
    g.connect(out)
    osc.start(at)
    osc.stop(at + Math.min(5.5, 6 * tau))
  }
}

function schedulePass(audio: AudioContext, out: AudioNode, startAt: number) {
  for (const [beat, midi, vel] of BELLS) playNote(audio, out, startAt + beat * BEAT, midi, vel, BELL_PARTIALS, 0.006)
  for (const [beat, midi, vel] of PADS) playNote(audio, out, startAt + beat * BEAT, midi, vel, PAD_PARTIALS, 0.15)
}

export interface MelodyOptions {
  /** громкость нарастает за минуту вместо мгновенной */
  gentle?: boolean
  /** играть по кругу (звонок); иначе один проход (предпрослушивание) */
  loop?: boolean
}

function stop() {
  if (loopTimer) clearTimeout(loopTimer)
  if (endTimer) clearTimeout(endTimer)
  loopTimer = endTimer = null
  if (ctx && bus) {
    const old = bus
    old.gain.cancelScheduledValues(ctx.currentTime)
    old.gain.setValueAtTime(old.gain.value, ctx.currentTime)
    old.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3)
    // уже запланированные ноты доиграют в тишину; шину отключаем чуть позже
    setTimeout(() => old.disconnect(), 400)
  }
  bus = null
  playing.value = false
}

function start(options: MelodyOptions = {}) {
  const audio = ensureContext()
  if (!audio) return
  stop()
  if (audio.state === 'suspended') void audio.resume()

  const out = audio.createGain()
  out.connect(audio.destination)
  bus = out
  const now = audio.currentTime
  if (options.gentle) {
    out.gain.setValueAtTime(0.03, now)
    out.gain.exponentialRampToValueAtTime(1, now + GENTLE_RAMP_SECONDS)
  } else {
    out.gain.value = 1
  }

  const firstPass = now + 0.08
  schedulePass(audio, out, firstPass)
  playing.value = true

  if (options.loop) {
    let nextPass = firstPass + LOOP_SECONDS
    const queue = () => {
      if (!ctx || bus !== out) return
      schedulePass(ctx, out, nextPass)
      nextPass += LOOP_SECONDS
      // следующий проход планируем за секунду до его начала
      loopTimer = setTimeout(queue, Math.max(0, (nextPass - ctx.currentTime - 1) * 1000))
    }
    loopTimer = setTimeout(queue, Math.max(0, (nextPass - audio.currentTime - 1) * 1000))
  } else {
    endTimer = setTimeout(stop, (LOOP_SECONDS + 1) * 1000)
  }
}

export function useAlarmMelody() {
  return {
    playing,
    start,
    stop,
    toggle(options?: MelodyOptions) {
      if (playing.value) stop()
      else start(options)
    },
  }
}
