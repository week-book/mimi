import { describe, expect, it } from 'vitest'
import { moodFor } from '../../../app/utils/mood'

const at = (h: number, m = 0) => new Date(2026, 5, 15, h, m)

describe('moodFor', () => {
  it.each([
    [4, 59, 'asleep'],
    [5, 0, 'sleepy'],
    [10, 59, 'sleepy'],
    [11, 0, 'lively'],
    [16, 59, 'lively'],
    [17, 0, 'yawny'],
    [22, 59, 'yawny'],
    [23, 0, 'asleep'],
  ] as const)('%i:%i → %s', (h, m, mood) => {
    expect(moodFor(at(h, m))).toBe(mood)
  })
})
