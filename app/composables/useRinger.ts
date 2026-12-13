import { shallowRef } from 'vue'
import type { Alarm } from '~/types'

export interface Ringing {
  alarmId: number
  label: string
  hour: number
  minute: number
  snoozeMinutes: number
  gentle: boolean
  // native: звонит Android (звук и вибрация в сервисе); web: звонит сама страница (браузер, PWA)
  source: 'native' | 'web'
}

/** Прощальный кадр после «Выключить» или «Отложить» (макет «Звонок, прощание») */
export interface Farewell {
  kind: 'dismiss' | 'snooze'
  snoozeMinutes: number
}

/** Сколько держим прощальный кадр, прежде чем свернуть приложение */
export const FAREWELL_MS = 2000

const WEB_RING_LIMIT_MS = 10 * 60_000

// Кто сейчас звонит. Одно состояние на всё приложение: его читает экран /ring и сторож маршрутов.
const ringing = shallowRef<Ringing | null>(null)
// пока не null, экран звонка остаётся на месте и показывает прощание, а сторож маршрутов не уводит на «Часы»
const farewell = shallowRef<Farewell | null>(null)
let webTimeout: ReturnType<typeof setTimeout> | null = null
let webSnooze: ReturnType<typeof setTimeout> | null = null

export function useRinger() {
  const melody = useAlarmMelody()
  const { finishOneShots } = useAlarms()

  function clearWebTimers() {
    if (webTimeout) clearTimeout(webTimeout)
    webTimeout = null
  }

  /** Android сообщил, звонит ли что-то сейчас */
  function applyNative(info: RingingInfo) {
    // таймер звонит тем же сервисом, но его экраном ведёт useCountdown (useCountdownRuntime)
    if (info.kind === 'timer') return
    if (info.ringing && info.id !== undefined) {
      ringing.value = {
        alarmId: info.id,
        label: info.label ?? '',
        hour: info.hour ?? 0,
        minute: info.minute ?? 0,
        snoozeMinutes: info.snoozeMinutes ?? 10,
        gentle: false,
        source: 'native',
      }
    } else if (ringing.value?.source === 'native') {
      ringing.value = null
    }
  }

  /** Звонок в браузере: работает, только пока вкладка открыта. Нужен для проверки без телефона. */
  function triggerWeb(
    alarm: Pick<Alarm, 'id' | 'label' | 'hour' | 'minute' | 'gentleWake' | 'days'> & { snoozeMinutes: number },
    afterSnooze = false,
  ) {
    if (ringing.value) return
    if (webSnooze) clearTimeout(webSnooze)
    webSnooze = null
    ringing.value = {
      alarmId: alarm.id,
      label: alarm.label,
      hour: alarm.hour,
      minute: alarm.minute,
      snoozeMinutes: alarm.snoozeMinutes,
      gentle: alarm.gentleWake,
      source: 'web',
    }
    melody.start({ gentle: alarm.gentleWake, loop: true })
    if (!afterSnooze && alarm.days.length === 0) finishOneShots([alarm.id])
    clearWebTimers()
    webTimeout = setTimeout(stopWeb, WEB_RING_LIMIT_MS)
  }

  /** Спрашивает Android прямо перед ответом: открыл ли приложение сам звонок (флаг мог появиться уже после начала звонка) */
  async function closeAfterNativeRing(): Promise<boolean> {
    try {
      const fresh = await MimiAlarm.getRinging()
      return shouldCloseAfterRing({ source: 'native', openedByRing: fresh.openedByRing === true })
    } catch {
      return false // не смогли спросить: безопаснее оставить приложение открытым
    }
  }

  function stopWeb() {
    clearWebTimers()
    melody.stop()
    ringing.value = null
  }

  async function dismiss() {
    const r = ringing.value
    if (!r) return
    if (r.source === 'native') {
      const close = await closeAfterNativeRing()
      if (!ringing.value) return // пока спрашивали Android, звонок уже кончился сам
      if (close) farewell.value = { kind: 'dismiss', snoozeMinutes: r.snoozeMinutes }
      ringing.value = null
      try {
        await MimiAlarm.dismiss()
      } catch (e) {
        console.error('[mimi] не удалось выключить будильник', e)
      }
    } else {
      stopWeb()
    }
  }

  async function snooze() {
    const r = ringing.value
    if (!r) return
    if (r.source === 'native') {
      const close = await closeAfterNativeRing()
      if (!ringing.value) return // пока спрашивали Android, звонок уже кончился сам
      if (close) farewell.value = { kind: 'snooze', snoozeMinutes: r.snoozeMinutes }
      ringing.value = null
      try {
        await MimiAlarm.snooze()
      } catch (e) {
        console.error('[mimi] не удалось отложить будильник', e)
      }
    } else {
      stopWeb()
      webSnooze = setTimeout(
        () =>
          triggerWeb(
            { id: r.alarmId, label: r.label, hour: r.hour, minute: r.minute, snoozeMinutes: r.snoozeMinutes, gentleWake: r.gentle, days: [] },
            true,
          ),
        r.snoozeMinutes * 60_000,
      )
    }
  }

  /** Прощальный кадр показан: убираем его и сворачиваем приложение */
  async function finishFarewell() {
    if (!farewell.value) return
    farewell.value = null
    try {
      await MimiAlarm.leaveApp()
    } catch (e) {
      console.error('[mimi] не удалось свернуть приложение после звонка', e)
    }
  }

  return { ringing, farewell, applyNative, triggerWeb, dismiss, snooze, finishFarewell }
}
