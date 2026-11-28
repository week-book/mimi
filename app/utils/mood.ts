export type MimiMood = 'sleepy' | 'lively' | 'yawny' | 'asleep'

/** Настроение Мими по часам: сонная утром, бодрая днём, зевает вечером, ночью спит. */
export function moodFor(d: Date): MimiMood {
  const h = d.getHours()
  if (h >= 5 && h < 11) return 'sleepy'
  if (h >= 11 && h < 17) return 'lively'
  if (h >= 17 && h < 23) return 'yawny'
  return 'asleep'
}
