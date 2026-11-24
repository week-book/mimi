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
