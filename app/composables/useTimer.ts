import { ref, computed } from 'vue'

export function useTimer(initialMinutes = 5) {
  const totalSeconds = ref(initialMinutes * 60)
  const remaining = ref(totalSeconds.value)
  const running = ref(false)

  let intervalId: ReturnType<typeof setInterval> | null = null

  const display = computed(() => {
    const m = Math.floor(remaining.value / 60)
      .toString()
      .padStart(2, '0')
    const s = (remaining.value % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  })

  let chimeCtx: AudioContext | null = null

  function playChime() {
    // переиспользуем один AudioContext на весь жизненный цикл композабла —
    // раньше здесь создавался новый контекст при каждом завершении сессии
    // и никогда не закрывался; это ограниченный браузером ресурс
    // (например, Safari жёстко лимитирует число одновременно живых
    // AudioContext), поэтому после нескольких медитаций подряд звук
    // мог перестать проигрываться вовсе
    if (!chimeCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return
      chimeCtx = new AudioCtx()
    }
    const ctx = chimeCtx
    if (ctx.state === 'suspended') ctx.resume()

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 528
    osc.type = 'sine'
    gain.gain.setValueAtTime(0.3, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 3)
    osc.start()
    osc.stop(ctx.currentTime + 3)
  }

  // Время считаем по часам, а не по числу тиков: если WebView притормозит интервал (свёрнутое приложение,
  // сон экрана), следующий тик всё равно покажет настоящий остаток, и сессия не растянется.
  let endAt = 0
  let finishCallback: (() => void) | undefined

  // Округляем, а не берём потолок: интервал срабатывает чуть раньше или позже ровной секунды, и без этого
  // секунда на экране то зависала бы, то перепрыгивала, а конец сессии мог сдвинуться на тик.
  function sync() {
    remaining.value = Math.max(0, Math.round((endAt - Date.now()) / 1000))
    if (remaining.value <= 0) {
      stop()
      playChime()
      finishCallback?.()
    }
  }

  function start(onFinish?: () => void) {
    if (running.value) return
    // если предыдущая сессия уже завершилась (remaining дошёл до 0),
    // перед повторным запуском откатываем время к полной длительности —
    // иначе таймер тут же уйдёт в минус и мгновенно завершится снова
    if (remaining.value <= 0) {
      remaining.value = totalSeconds.value
    }
    finishCallback = onFinish
    endAt = Date.now() + remaining.value * 1000
    running.value = true
    intervalId = setInterval(sync, 1000)
  }

  // Остаток при остановке сохраняется, поэтому следующий start() продолжает с него. Полный возврат делает reset().
  function stop() {
    running.value = false
    if (intervalId) clearInterval(intervalId)
    intervalId = null
  }

  // Пауза сначала сверяется с часами: интервал мог притормозить, и сохранять устаревший остаток нельзя.
  // Если время уже вышло, пауза заканчивает сессию, а не растягивает её.
  function pause() {
    if (running.value) sync()
    stop()
  }

  function reset() {
    stop()
    remaining.value = totalSeconds.value
  }

  function setDuration(minutes: number) {
    stop()
    totalSeconds.value = minutes * 60
    remaining.value = totalSeconds.value
  }

  return { totalSeconds, remaining, running, display, start, pause, stop, reset, setDuration }
}
