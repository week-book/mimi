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

const WEB_RING_LIMIT_MS = 10 * 60_000

// Кто сейчас звонит. Одно состояние на всё приложение: его читает экран /ring и сторож маршрутов.
const ringing = shallowRef<Ringing | null>(null)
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

  function stopWeb() {
    clearWebTimers()
    melody.stop()
    ringing.value = null
  }

  async function dismiss() {
    const r = ringing.value
    if (!r) return
    if (r.source === 'native') {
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

  return { ringing, applyNative, triggerWeb, dismiss, snooze }
}
