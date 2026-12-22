// Связь списка будильников с Android: расписание, разрешения, статус.
import { LocalNotifications } from '@capacitor/local-notifications'
import type { Alarm } from '~/types'
import { uses12h } from './appSettings'
import { hasNativeAlarms, MimiAlarm } from './mimiAlarm'

/** Отправляет список в нативный слой. Вне Android ничего не делает. */
export async function syncNativeAlarms(alarms: Alarm[]): Promise<void> {
  if (!hasNativeAlarms()) return
  try {
    await MimiAlarm.sync({
      hour12: uses12h(),
      alarms: JSON.stringify(
        alarms.map((a) => ({
          id: a.id,
          hour: a.hour,
          minute: a.minute,
          label: a.label,
          days: a.days,
          enabled: a.enabled,
          gentle: a.gentleWake,
          snoozeMinutes: a.snoozeMinutes,
        })),
      ),
    })
  } catch (e) {
    console.error('[mimi] не удалось передать будильники в Android', e)
  }
}

/** Просит разрешение на уведомления (Android 13+). Без него экран звонка и кнопки не покажутся. */
export async function ensureAlarmPermissions(): Promise<boolean> {
  if (!hasNativeAlarms()) return true
  try {
    const current = await LocalNotifications.checkPermissions()
    if (current.display === 'granted') return true
    return (await LocalNotifications.requestPermissions()).display === 'granted'
  } catch {
    return false
  }
}

export async function readAlarmStatus() {
  if (!hasNativeAlarms()) return null
  try {
    return await MimiAlarm.status()
  } catch {
    return null
  }
}
