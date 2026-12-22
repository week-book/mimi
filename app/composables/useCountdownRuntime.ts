import { watch } from 'vue'
import type { Router } from 'vue-router'

let started = false
const teardown: (() => void)[] = []

/**
 * Запускается один раз при старте приложения (plugins/countdown-runtime.client.ts).
 *  - Ставит проверку ровно на конечный момент и повторяет её, когда приложение снова на экране
 *    (в свёрнутом WebView таймеры страницы притормаживают, а конечный момент не врёт).
 *  - Когда время вышло, открывает экран звонка таймера; когда звонок закрыт, возвращает на «Таймер».
 *  - Android: пересылает системный будильник и слушает, звонит ли сейчас таймер.
 */
export function startCountdownRuntime(router: Router) {
  if (started) return
  started = true

  const countdown = useCountdown()
  const onTimerRing = () => router.currentRoute.value.path === '/timer-ring'
  // будильник важнее: его экран не закрываем, к таймеру вернёмся, когда он замолчит (см. useAlarmRuntime)
  const onAlarmRing = () => router.currentRoute.value.path === '/ring'

  let wake: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    clearTimeout(wake)
    const s = countdown.state.value
    if (s.status !== 'running') return
    // +20 мс: проверка по часам не должна сработать за миг до конца
    wake = setTimeout(() => countdown.check(), Math.max(0, s.endAt - Date.now()) + 20)
  }
  teardown.push(() => clearTimeout(wake))

  const stopWatch = watch(
    countdown.state,
    (now, before) => {
      schedule()
      if (now.status === 'finished' && !onTimerRing() && !onAlarmRing()) void router.replace('/timer-ring')
      else if (now.status !== 'finished' && before?.status === 'finished' && onTimerRing()) void router.replace('/timer')
    },
    { flush: 'post', immediate: true },
  )
  teardown.push(stopWatch)

  const onVisible = () => {
    if (document.visibilityState === 'visible') countdown.check()
  }
  document.addEventListener('visibilitychange', onVisible)
  teardown.push(() => document.removeEventListener('visibilitychange', onVisible))

  if (hasNativeAlarms()) {
    const listener = MimiAlarm.addListener('ringingChanged', (info) => {
      if (info.kind === 'timer') countdown.applyNativeRing(info)
    })
    teardown.push(() => void Promise.resolve(listener).then((h) => h?.remove()))
    // Узнаём, звонит ли таймер прямо сейчас: приложение могли открыть звонком. Потом сверяем расписание.
    void (async () => {
      try {
        const ring = await MimiAlarm.getRinging()
        if (ring.kind === 'timer') countdown.applyNativeRing(ring)
      } catch (e) {
        console.error('[mimi] не удалось спросить Android про таймер', e)
      }
      countdown.settleAfterRestore()
      void syncNativeTimer(countdown.state.value)
    })()
  }
}

/** Для тестов: снимает всё, что поставил `startCountdownRuntime`, и разрешает запустить его заново */
export function stopCountdownRuntime() {
  for (const off of teardown.splice(0)) off()
  started = false
}
