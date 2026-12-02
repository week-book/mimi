import { dayPartFor } from './dayPart'
import type { DayPart } from './dayPart'

export type MimiMood = 'sleepy' | 'lively' | 'yawny' | 'asleep'

const MOOD_BY_PART: Record<DayPart, MimiMood> = {
  morning: 'sleepy',
  day: 'lively',
  evening: 'yawny',
  night: 'asleep',
}

/** Настроение Мими по часам: сонная утром, бодрая днём, зевает вечером, ночью спит. */
export const moodFor = (d: Date): MimiMood => MOOD_BY_PART[dayPartFor(d)]
