import { watch } from 'vue'
import type { Router } from 'vue-router'

let started = false
// всё, что запустил startAlarmRuntime и что можно снять (для тестов и повторного запуска)
const teardown: (() => void)[] = []

/**
 * Запускается один раз при старте приложения (plugins/alarm-runtime.client.ts).
 *  - Android: забирает у нативного слоя «что звонит» и «какие одноразовые отзвонили», держит расписание в синхроне.
 *  - Браузер: раз в секунду смотрит, не наступило ли время будильника (только пока вкладка открыта).
 *  - Следит, чтобы при звонке открывался экран /ring, а после выключения приложение возвращалось на «Часы»
 *    (если приложение открыл сам звонок, сначала прощальный кадр и сворачивание, см. pages/ring.vue).
 */
export function startAlarmRuntime(router: Router) {
  if (started) return
  started = true

  const { finishOneShots } = useAlarms()
  const ringer = useRinger()
  const onRing = () => router.currentRoute.value.path === '/ring'

  const stopWatch = watch(
    ringer.ringing,
    (now, before) => {
      if (now && !onRing()) void router.replace('/ring')
      // пока показывается прощальный кадр, экран звонка не трогаем: его уберёт сам экран, когда приложение сворачивается
      else if (!now && before && onRing() && !ringer.farewell.value) void router.replace('/')
    },
    { flush: 'post' },
  )
  teardown.push(stopWatch)

  if (hasNativeAlarms()) {
    const refresh = async () => {
      try {
        const [fired, ring] = await Promise.all([MimiAlarm.consumeFired(), MimiAlarm.getRinging()])
        finishOneShots(fired.ids)
        ringer.applyNative(ring)
      } catch (e) {
        console.error('[mimi] не удалось спросить Android про будильники', e)
      }
    }

    // заодно забираем «одноразовые отзвонили», чтобы при следующем сохранении списка они не включились заново
    const listener = MimiAlarm.addListener('ringingChanged', (info) => {
      ringer.applyNative(info)
      void refresh()
    })
    teardown.push(() => void Promise.resolve(listener).then((h) => h?.remove()))
    // после сворачивания и возвращения: пока приложение было свёрнуто, мог пройти звонок
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    teardown.push(() => document.removeEventListener('visibilitychange', onVisible))
    // сначала узнаём, что произошло без нас, и только потом перезаписываем расписание
    void refresh().then(() => syncNativeAlarms(rawAlarms()))
    return
  }

  // Браузер и PWA: звонить умеет только открытая страница
  const minuteKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}-${d.getMinutes()}`
  let lastKey = minuteKey(new Date())
  const watchdog = setInterval(() => {
    const d = new Date()
    const key = minuteKey(d)
    if (key === lastKey) return
    lastKey = key
    const due = rawAlarms().find(
      (a) => a.enabled && a.hour === d.getHours() && a.minute === d.getMinutes() && (a.days.length === 0 || a.days.includes(isoWeekday(d))),
    )
    if (due) ringer.triggerWeb(due)
  }, 1000)
  teardown.push(() => clearInterval(watchdog))
}

/** Для тестов: снимает всё, что поставил `startAlarmRuntime`, и разрешает запустить его заново */
export function stopAlarmRuntime() {
  for (const off of teardown.splice(0)) off()
  started = false
}
