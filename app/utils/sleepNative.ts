// Напоминание «пора спать»: обычное локальное уведомление Capacitor (не будильник).
// Как показала проба Спринта 2, расписание у него надёжно, а «Не беспокоить» вечерней подсказке не помеха.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { SleepSettings } from '~/types'
import { bedTimeText, reminderTime } from './sleep'

const SLEEP_ID = 3001
const TEST_ID = 3002
// настройки канала Android нельзя поменять после создания, поэтому в id есть версия
const CHANNEL_ID = 'mimi-sleep-v1'
const SMALL_ICON = 'ic_stat_moon'

export type SleepPermission = 'granted' | 'denied' | 'prompt' | 'n/a'

/** Уведомления по расписанию есть только в сборке Capacitor. В браузере и PWA напоминания нет. */
export const hasSleepReminders = () => Capacitor.isNativePlatform()

async function ensureChannel() {
  if (Capacitor.getPlatform() !== 'android') return
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Напоминание о сне',
    description: 'Мими напоминает, что пора ложиться',
    importance: 4,
    visibility: 1,
    vibration: true,
  })
}

const notificationText = (s: SleepSettings) => ({
  title: 'Мими: скоро спать',
  body: `Отбой в ${bedTimeText(s)}. Отложи телефон, а я присмотрю за твоими снами`,
})

export async function readSleepPermission(): Promise<SleepPermission> {
  if (!hasSleepReminders()) return 'n/a'
  try {
    return ((await LocalNotifications.checkPermissions()).display as SleepPermission) ?? 'prompt'
  } catch {
    return 'prompt'
  }
}

/** Спрашивает разрешение на уведомления (Android 13+). Если уже решено, диалога не будет. */
export async function requestSleepPermission(): Promise<SleepPermission> {
  if (!hasSleepReminders()) return 'n/a'
  try {
    return ((await LocalNotifications.requestPermissions()).display as SleepPermission) ?? 'prompt'
  } catch {
    return 'denied'
  }
}

/**
 * Приводит расписание в соответствие с настройками: старое напоминание снимается,
 * новое (если включено и есть разрешение) ставится на каждый день в «отбой минус N минут».
 * Вызывается при каждом изменении настроек и при запуске приложения.
 */
export async function syncSleepReminder(s: SleepSettings): Promise<void> {
  if (!hasSleepReminders()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: SLEEP_ID }] })
    if (!s.reminderOn) return
    if ((await readSleepPermission()) !== 'granted') return
    await ensureChannel()
    const at = reminderTime(s)
    await LocalNotifications.schedule({
      notifications: [
        {
          id: SLEEP_ID,
          ...notificationText(s),
          channelId: CHANNEL_ID,
          smallIcon: SMALL_ICON,
          // только час и минута: Android повторяет такое уведомление каждый день
          schedule: { on: { hour: at.hour, minute: at.minute }, allowWhileIdle: true },
        },
      ],
    })
  } catch (e) {
    console.error('[mimi] не удалось поставить напоминание о сне', e)
  }
}

/** Разовое уведомление через несколько секунд: проверить, как выглядит напоминание, не дожидаясь вечера */
export async function scheduleSleepTest(s: SleepSettings, seconds = 10): Promise<boolean> {
  if (!hasSleepReminders()) return false
  try {
    if ((await requestSleepPermission()) !== 'granted') return false
    await ensureChannel()
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_ID,
          ...notificationText(s),
          channelId: CHANNEL_ID,
          smallIcon: SMALL_ICON,
          schedule: { at: new Date(Date.now() + seconds * 1000), allowWhileIdle: true },
        },
      ],
    })
    return true
  } catch (e) {
    console.error('[mimi] не удалось поставить пробное напоминание', e)
    return false
  }
}
