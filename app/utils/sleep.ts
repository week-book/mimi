import type { SleepSettings } from '~/types'
import { pad2 } from './time'

export const LEAD_OPTIONS = [15, 30, 45, 60] as const

const DAY = 1440
const toMinutes = (hour: number, minute: number) => hour * 60 + minute
const mod = (n: number) => ((n % DAY) + DAY) % DAY

type Bed = Pick<SleepSettings, 'bedHour' | 'bedMinute'>
type Wake = Pick<SleepSettings, 'wakeHour' | 'wakeMinute'>

export const bedTimeText = (s: Bed) => `${pad2(s.bedHour)}:${pad2(s.bedMinute)}`
export const wakeTimeText = (s: Wake) => `${pad2(s.wakeHour)}:${pad2(s.wakeMinute)}`

/**
 * Сколько минут от отбоя до подъёма. Если подъём «раньше» отбоя на часах, значит он наступит после полуночи
 * (22:30 → 07:30 = 9 ч). Одинаковое время считаем целыми сутками, а не нулём.
 */
export function sleepMinutes(s: Bed & Wake): number {
  return mod(toMinutes(s.wakeHour, s.wakeMinute) - toMinutes(s.bedHour, s.bedMinute)) || DAY
}

/** 540 → «9 ч», 450 → «7 ч 30 мин», 40 → «40 мин» */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} мин`
  return m === 0 ? `${h} ч` : `${h} ч ${m} мин`
}

/** Во сколько придёт напоминание: время отбоя минус «за сколько минут». Может выпасть на вчерашние сутки (00:10 − 30 → 23:40) */
export function reminderTime(s: Bed & Pick<SleepSettings, 'leadMinutes'>): { hour: number; minute: number } {
  const t = mod(toMinutes(s.bedHour, s.bedMinute) - s.leadMinutes)
  return { hour: Math.floor(t / 60), minute: t % 60 }
}

export const reminderTimeText = (s: Bed & Pick<SleepSettings, 'leadMinutes'>) => {
  const t = reminderTime(s)
  return `${pad2(t.hour)}:${pad2(t.minute)}`
}

/** Что сказать на экране «Сон» в зависимости от того, как близко отбой */
export function bedStatus(s: Bed, now: Date): { due: boolean; headline: string; bubble: string } {
  const until = mod(toMinutes(s.bedHour, s.bedMinute) - toMinutes(now.getHours(), now.getMinutes()))
  const past = mod(DAY - until)
  // два часа после времени отбоя тоже «пора спать»: если не легла вовремя, Мими не замолкает
  if (until === 0 || past < 120) {
    return {
      due: true,
      headline: 'Время ложиться, зайка',
      bubble: 'Мими: пора спать. Отложи телефон, а я присмотрю за твоими снами',
    }
  }
  if (until <= 60) {
    return {
      due: false,
      headline: `Отбой через ${until} мин`,
      bubble: 'Мими: ещё чуть-чуть. Можно потихоньку заканчивать дела',
    }
  }
  return {
    due: false,
    headline: `Отбой через ${formatDuration(until)}`,
    bubble: 'Мими: у нас ещё есть время. Сделай что-нибудь приятное для себя',
  }
}
