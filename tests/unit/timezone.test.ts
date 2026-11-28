import { describe, expect, it } from 'vitest'

describe('часовой пояс тестов', () => {
  it('задан конфигом, а не системой', () => {
    const expected = process.env.MIMI_TEST_TZ ?? 'Europe/Stockholm'
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(expected)
  })
})
