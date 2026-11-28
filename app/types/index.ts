export interface BreathConfig {
  inhale: number
  hold: number
  exhale: number
}

// звуковой сигнал смены фазы дыхания (вдох/задержка/выдох) — нужен тем,
// кто медитирует с закрытыми глазами и не смотрит на экран
export type BreathCueStyle = 'off' | 'tone' | 'interval' | 'pulses'

// 'custom' — «Своё»: значения вдоха/задержки/выдоха выбраны руками
export type BreathPresetId = '4-4' | '6-6' | '4-7-8' | 'custom'

// ---------- Будильники (Спринт 4) ----------

// Мелодия будильника. Пока одна («Утренний колокольчик»), поле нужно, чтобы позже добавить другие
export type AlarmMelodyId = 'bell'

export type SnoozeMinutes = 5 | 10 | 15

export interface Alarm {
  id: number // целое ≥ 1: оно же идентификатор будильника в Android
  hour: number // 0–23
  minute: number // 0–59
  label: string
  // дни недели по ISO: 1 = Пн … 7 = Вс. Пустой массив = «один раз» (ближайшее наступление времени)
  days: number[]
  enabled: boolean
  melody: AlarmMelodyId
  gentleWake: boolean // громкость нарастает постепенно
  snoozeMinutes: SnoozeMinutes
}

// ---------- Сон (Спринт 5) ----------

export type SleepLeadMinutes = 15 | 30 | 45 | 60

export interface SleepSettings {
  bedHour: number // время отбоя, 0–23
  bedMinute: number // 0–59
  wakeHour: number // время подъёма, 0–23
  wakeMinute: number // 0–59
  reminderOn: boolean // присылать ли напоминание «пора спать»
  leadMinutes: SleepLeadMinutes // за сколько минут до отбоя напомнить
}

// Старый Safari/WebView отдаёт аудио под префиксом webkit
declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext
  }
}
