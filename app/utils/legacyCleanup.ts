// Вкладку «Сон» убрали в Спринте 21 (последнее состояние с ней: метка git `pre-sleep-removal`).
// У тех, кто обновился поверх старой версии, могло остаться запланированное напоминание
// «пора спать» и сохранённые настройки. Один раз при запуске всё это убираем.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const SETTINGS_KEY = 'mimi:sleep:v1'
const DONE_KEY = 'mimi:cleanup:sleep-removed'
// идентификаторы и канал, под которыми напоминание ставила прежняя версия
const REMINDER_IDS = [3001, 3002]
const CHANNEL_ID = 'mimi-sleep-v1'

/** true, если нативная часть отработала (или делать её не нужно) */
async function cancelNativeReminder(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true
  try {
    await LocalNotifications.cancel({ notifications: REMINDER_IDS.map((id) => ({ id })) })
    if (Capacitor.getPlatform() === 'android') await LocalNotifications.deleteChannel({ id: CHANNEL_ID })
    return true
  } catch (e) {
    console.error('[mimi] не удалось снять старое напоминание', e)
    return false
  }
}

/**
 * Снимает напоминание и удаляет настройки удалённого экрана. Отмена идёт и когда записи нет:
 * прежняя версия ставила напоминание по умолчанию, ещё не сохранив ни одной настройки.
 * Если отмена не удалась, отметка «сделано» не ставится и следующий запуск попробует снова.
 * Недоступное хранилище не мешает: отмена выполняется, ошибки глотаются.
 */
export async function cleanUpRemovedSleep(): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    if (window.localStorage.getItem(DONE_KEY)) return
  } catch {
    // хранилище недоступно: отметки не прочитать, повторная отмена безвредна
  }

  const cancelled = await cancelNativeReminder()

  try {
    window.localStorage.removeItem(SETTINGS_KEY)
    if (cancelled) window.localStorage.setItem(DONE_KEY, '1')
  } catch {
    // нечего удалять или записывать
  }
}
