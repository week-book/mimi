// Спринт 2: проба будильников. Отвечает на один вопрос: звонит ли Capacitor
// по расписанию при заблокированном экране и закрытом приложении.
// Когда ответ известен, из этого файла вырастет планировщик для Спринта 4.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const PROBE_ID = 2001
// Настройки канала Android нельзя поменять после создания, поэтому в id есть версия
const CHANNEL_ID = 'mimi-alarm-probe-v1'

export type PermState = 'unknown' | 'granted' | 'denied' | 'prompt' | 'n/a'
export interface LogLine { at: string; text: string }

const isNative = ref(false)
const platform = ref('web')
const notifPerm = ref<PermState>('unknown')
const exactPerm = ref<PermState>('unknown')
const firesAt = ref<Date | null>(null)
const log = ref<LogLine[]>([])
let ready = false

function say(text: string) {
  const d = new Date()
  const at = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
  log.value = [{ at, text }, ...log.value].slice(0, 30)
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

async function refreshStatus() {
  if (!isNative.value) return
  try {
    notifPerm.value = ((await LocalNotifications.checkPermissions()).display as PermState) ?? 'unknown'
  } catch (e) {
    say(`Не смогла проверить разрешение на уведомления: ${errText(e)}`)
  }
  if (platform.value === 'android') {
    try {
      exactPerm.value = ((await LocalNotifications.checkExactNotificationSetting()).exact_alarm as PermState) ?? 'unknown'
    } catch (e) {
      say(`Не смогла проверить точные будильники: ${errText(e)}`)
    }
  } else {
    exactPerm.value = 'n/a'
  }
}

async function refreshPending() {
  if (!isNative.value) return
  const { notifications } = await LocalNotifications.getPending()
  if (!notifications.some((n) => n.id === PROBE_ID)) firesAt.value = null
}

export function useAlarmProbe() {
  async function init() {
    if (ready) return
    ready = true
    isNative.value = Capacitor.isNativePlatform()
    platform.value = Capacitor.getPlatform()
    if (!isNative.value) {
      say('Это браузер: уведомления по расписанию тут не проверить. Нужна сборка Capacitor на телефоне.')
      return
    }
    say(`Запущено на платформе: ${platform.value}`)
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Проба будильника',
        description: 'Проверка, звонит ли Мими по расписанию',
        importance: 5,
        visibility: 1,
        vibration: true,
      })
    } catch (e) {
      say(`Канал не создан: ${errText(e)}`)
    }
    await LocalNotifications.addListener('localNotificationReceived', () => {
      say('Уведомление пришло, пока приложение открыто')
      firesAt.value = null
    })
    await LocalNotifications.addListener('localNotificationActionPerformed', () => {
      say('Ты нажала на уведомление')
      firesAt.value = null
    })
    await refreshStatus()
    try {
      const { notifications } = await LocalNotifications.getPending()
      say(`Запланированных сейчас: ${notifications.length}`)
    } catch { /* не критично */ }
  }

  async function requestNotifications() {
    if (!isNative.value) return
    try {
      notifPerm.value = ((await LocalNotifications.requestPermissions()).display as PermState) ?? 'unknown'
      say(`Разрешение на уведомления: ${notifPerm.value}`)
    } catch (e) {
      say(`Ошибка запроса разрешения: ${errText(e)}`)
    }
  }

  // Откроет системный экран «Будильники и напоминания» (Android 12+)
  async function openExactSettings() {
    if (!isNative.value) return
    try {
      exactPerm.value = ((await LocalNotifications.changeExactNotificationSetting()).exact_alarm as PermState) ?? 'unknown'
      say(`Точные будильники: ${exactPerm.value}`)
    } catch (e) {
      say(`Не открылись настройки: ${errText(e)}`)
    }
  }

  async function schedule(minutes: number) {
    if (!isNative.value) {
      say('В браузере не получится, запусти на телефоне')
      return
    }
    const at = new Date(Date.now() + minutes * 60_000)
    try {
      const res = await LocalNotifications.schedule({
        notifications: [
          {
            id: PROBE_ID,
            title: 'Мими: проба будильника',
            body: `Если ты это видишь, Мими умеет будить (запланировано на ${pad2(at.getHours())}:${pad2(at.getMinutes())})`,
            channelId: CHANNEL_ID,
            schedule: { at, allowWhileIdle: true },
            foreground: true,
            isExactNotification: true,
          },
        ],
      })
      firesAt.value = at
      say(`Запланировано на ${pad2(at.getHours())}:${pad2(at.getMinutes())}:${pad2(at.getSeconds())}`)
      if (res.warning) say('Android не дал точный будильник, поставил неточный. Включи «Будильники и напоминания» в настройках.')
      await refreshStatus()
    } catch (e) {
      say(`Не получилось запланировать: ${errText(e)}`)
    }
  }

  async function cancel() {
    if (!isNative.value) return
    try {
      await LocalNotifications.cancel({ notifications: [{ id: PROBE_ID }] })
      firesAt.value = null
      say('Отменено')
    } catch (e) {
      say(`Не получилось отменить: ${errText(e)}`)
    }
  }

  return {
    isNative, platform, notifPerm, exactPerm, firesAt, log,
    init, requestNotifications, openExactSettings, schedule, cancel, refreshStatus, refreshPending,
  }
}
