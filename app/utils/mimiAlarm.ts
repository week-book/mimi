// Мост к нативному слою «настоящего будильника» (Android, плагин MimiAlarm).
// Java-код лежит в android/app/src/main/java/app/mimi/clock/.
import { Capacitor, registerPlugin } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'

export interface RingingInfo {
  ringing: boolean
  id?: number
  label?: string
  hour?: number
  minute?: number
  snoozeMinutes?: number
  /**
   * Приложение вынес на экран сам звонок (человека в нём не было). Пока звонит, это «сейчас»,
   * когда звонок кончился, это про только что закончившийся звонок.
   */
  openedByRing?: boolean
  /** Что звонит (или звонило последним): будильник или таймер. Без поля это будильник (старые сборки). */
  kind?: 'alarm' | 'timer'
}

export interface AlarmSystemStatus {
  notifications: boolean // разрешены ли уведомления
  fullScreenIntent: boolean // можно ли открывать экран поверх заблокированного (Android 14+)
}

export interface MimiAlarmPlugin {
  /** Передаёт весь список будильников (JSON-строкой) и заново ставит системные будильники */
  sync(options: { alarms: string; hour12: boolean }): Promise<{ count: number }>
  getRinging(): Promise<RingingInfo>
  dismiss(): Promise<void>
  snooze(): Promise<void>
  /** Свернуть приложение после прощального кадра и вернуть экрану обычное поведение (не поверх блокировки) */
  leaveApp(): Promise<void>
  /** Ставит системный будильник на конечный момент таймера (мс от эпохи); прежний таймер заменяется */
  setTimer(options: { endAt: number; seconds: number }): Promise<void>
  /** Снимает таймер, если он ещё не сработал */
  cancelTimer(): Promise<void>
  /** id одноразовых будильников, сработавших, пока приложение было закрыто (после вызова список очищается) */
  consumeFired(): Promise<{ ids: number[] }>
  status(): Promise<AlarmSystemStatus>
  openFullScreenIntentSettings(): Promise<void>
  openNotificationSettings(): Promise<void>
  /** Звонок-проверка через несколько секунд: услышать будильник, не дожидаясь утра */
  scheduleTest(options: { seconds: number }): Promise<void>
  addListener(event: 'ringingChanged', cb: (info: RingingInfo) => void): Promise<PluginListenerHandle>
}

export const MimiAlarm = registerPlugin<MimiAlarmPlugin>('MimiAlarm')

/** Нативный слой есть только в Android-сборке. В браузере и PWA будильник звонит лишь при открытой вкладке */
export const hasNativeAlarms = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
