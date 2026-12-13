import { describe, expect, it } from 'vitest'
import { shouldCloseAfterRing } from '~/utils/ringExit'

describe('shouldCloseAfterRing: сворачивать ли приложение после звонка', () => {
  it('Android, приложение открыл сам звонок: сворачиваем', () => {
    expect(shouldCloseAfterRing({ source: 'native', openedByRing: true })).toBe(true)
  })

  it('Android, человек был в приложении сам: оставляем как есть', () => {
    expect(shouldCloseAfterRing({ source: 'native', openedByRing: false })).toBe(false)
  })

  it('браузер и PWA: вкладку не свернуть, даже если флаг почему-то true', () => {
    expect(shouldCloseAfterRing({ source: 'web', openedByRing: true })).toBe(false)
    expect(shouldCloseAfterRing({ source: 'web', openedByRing: false })).toBe(false)
  })
})
