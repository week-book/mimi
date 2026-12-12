import { computed, readonly, ref, shallowRef } from 'vue'
import {
  clampSeconds,
  COUNTDOWN_WEB_RING_MS,
  DEFAULT_SECONDS,
  IDLE,
  pauseCountdown,
  progressLeft,
  remainingMs,
  restartCountdown,
  resumeCountdown,
  sanitizeCountdown,
  startCountdown,
  tickCountdown,
  type CountdownState,
} from '~/utils/countdown'
import { createJsonStorage } from '~/utils/storage'

// «Таймер» (Спринт 27). Один таймер на всё приложение: его читают вкладка «Таймер», «Часы», экран звонка и сторож маршрутов.
// Состояния: выбран (idle), идёт, пауза, закончился. В хранилище лежит конечный момент, а не оставшиеся секунды.
const storage = createJsonStorage('mimi:timer:v1')

const state = shallowRef<CountdownState>(IDLE)
// срок, выставленный на барабанах; живёт и пока таймер идёт, чтобы «Сбросить» вернул к нему же
const selected = ref(DEFAULT_SECONDS)
// Android сейчас звонит таймером (звук и вибрация идут из нативного сервиса)
const nativeRinging = ref(false)
let webRingTimer: ReturnType<typeof setTimeout> | undefined
let webRinging = false

function applySaved(saved: object) {
  const restored = sanitizeCountdown(saved, Date.now())
  selected.value = restored.seconds
  // пока приложения не было, время могло выйти: показываем «закончился», но не звоним задним числом
  state.value = tickCountdown(restored.state, Date.now())
}

function persist() {
  if (typeof window === 'undefined') return
  storage.save({ seconds: selected.value, state: state.value })
  void syncNativeTimer(state.value)
}

function vibrateRing(on: boolean) {
  try {
    if (typeof navigator !== 'undefined') navigator.vibrate?.(on ? [700, 900, 700, 900, 700, 900, 700] : 0)
  } catch {
    /* вибрация не должна ломать звонок */
  }
}

export function useCountdown() {
  storage.loadOnce(applySaved)
  const melody = useAlarmMelody()

  function stopWebRing() {
    if (!webRinging) return
    webRinging = false
    clearTimeout(webRingTimer)
    melody.stop()
    vibrateRing(false)
  }

  /** В браузере звонит сама страница, на Android звонит нативный сервис: на один таймер один источник звука */
  function startWebRing() {
    if (hasNativeAlarms() || webRinging) return
    webRinging = true
    melody.start({ loop: true })
    vibrateRing(true)
    webRingTimer = setTimeout(stopWebRing, COUNTDOWN_WEB_RING_MS)
  }

  /** Сверка с часами: если время вышло, переходим в «закончился» и звоним (один раз за таймер) */
  function check(now = Date.now()) {
    const next = tickCountdown(state.value, now)
    if (next === state.value) return false
    state.value = next
    persist()
    startWebRing()
    return true
  }

  function begin(next: CountdownState) {
    stopWebRing()
    state.value = next
    persist()
  }

  /** Ответ на звонок: «Готово» (again = false) или «Ещё раз». Возвращает true, если приложение надо свернуть. */
  async function answerRing(again: boolean): Promise<boolean> {
    const finished = state.value
    if (finished.status !== 'finished') return false
    stopWebRing()
    const close = await openedByTimerRing()
    if (nativeRinging.value) await dismissNativeRing()
    nativeRinging.value = false
    begin(again ? restartCountdown(finished, Date.now()) : IDLE)
    return close
  }

  return {
    state: readonly(state),
    status: computed(() => state.value.status),
    /** срок на барабанах, секунды */
    selected: computed({
      get: () => selected.value,
      set: (seconds: number) => {
        selected.value = clampSeconds(seconds, selected.value)
        if (state.value.status === 'idle') persist()
      },
    }),
    nativeRinging: readonly(nativeRinging),

    start() {
      if (state.value.status === 'running') return
      begin(startCountdown(selected.value, Date.now()))
    },
    pause() {
      begin(pauseCountdown(state.value, Date.now()))
      // пауза могла застать конец отсчёта
      if (state.value.status === 'finished') startWebRing()
    },
    resume() {
      begin(resumeCountdown(state.value, Date.now()))
    },
    /** «Сбросить»: возвращает к выбору времени. Звонок, если он идёт, выключается. */
    reset() {
      const wasFinished = state.value.status === 'finished'
      stopWebRing()
      if (wasFinished && nativeRinging.value) void dismissNativeRing()
      nativeRinging.value = false
      begin(IDLE)
    },
    check,
    answerRing,

    remaining: (now = Date.now()) => remainingMs(state.value, now),
    progress: (now = Date.now()) => progressLeft(state.value, now),

    /** Android сообщил, звонит ли таймер. Звонок кончился сам (кнопка в уведомлении, 10 минут): закрываем «Время вышло». */
    applyNativeRing(info: { ringing: boolean }) {
      const was = nativeRinging.value
      nativeRinging.value = info.ringing
      if (was && !info.ringing && state.value.status === 'finished') begin(IDLE)
    },
    /** После запуска: «закончился», но Android не звонит, значит звонок уже был и закрыт без нас */
    settleAfterRestore() {
      if (state.value.status === 'finished' && !nativeRinging.value) begin(IDLE)
    },
  }
}

/** Для тестов: таймер в исходном состоянии, и следующий `useCountdown()` снова прочитает хранилище */
export function resetCountdown() {
  clearTimeout(webRingTimer)
  webRinging = false
  state.value = IDLE
  selected.value = DEFAULT_SECONDS
  nativeRinging.value = false
  storage.reset()
}
