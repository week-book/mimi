import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appSettings, resetAppSettings, saveAppSettings, uses12h } from '../../../app/utils/appSettings'
import { clockParts, formatClock, timeIn, utcOffset } from '../../../app/utils/time'

const data = new Map<string, string>()
beforeEach(() => {
  data.clear()
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) },
  })
  resetAppSettings()
})
afterEach(() => vi.unstubAllGlobals())

describe('формат времени', () => {
  it.each([
    [0, 0, '12:00 AM', '00:00'],
    [0, 5, '12:05 AM', '00:05'],
    [11, 59, '11:59 AM', '11:59'],
    [12, 0, '12:00 PM', '12:00'],
    [23, 7, '11:07 PM', '23:07'],
  ])('%i:%i', (h, m, twelve, full) => {
    expect(formatClock(h, m, true)).toBe(twelve)
    expect(formatClock(h, m, false)).toBe(full)
  })
  it('метка отдельно от цифр', () => expect(clockParts(19, 30, true)).toEqual({ time: '7:30', period: 'PM' }))
  it('время и смещение в поясе, летом и зимой', () => {
    const winter = new Date('2026-01-15T12:00:30Z')
    expect(timeIn(winter, 'Asia/Tokyo', true)).toBe('9:00 PM')
    expect(utcOffset(winter, 'America/New_York')).toBe('UTC−5')
    expect(utcOffset(new Date('2026-07-15T12:00:00Z'), 'America/New_York')).toBe('UTC−4')
    expect(utcOffset(winter, 'Asia/Kolkata')).toBe('UTC+5:30')
  })
})

describe('настройки', () => {
  it('переносит старые выключатели', () => {
    data.set('mimi:uisounds:v1', 'off')
    data.set('mimi:haptics:v1', 'off')
    expect(appSettings()).toMatchObject({ sounds: false, haptics: false, timeFormat: 'system' })
  })
  it('новый ключ главнее старых', () => {
    data.set('mimi:uisounds:v1', 'off')
    data.set('mimi:settings:v1', '{"sounds":true}')
    expect(appSettings().sounds).toBe(true)
  })
  it('сохраняет и читает заново; пустой список городов остаётся пустым', () => {
    saveAppSettings({ timeFormat: '12', cities: [] })
    resetAppSettings()
    expect(appSettings().cities).toEqual([])
    expect(uses12h()).toBe(true)
  })
  it('отбрасывает битые города и повторы', () => {
    const ok = { name: 'Рим', tz: 'Europe/Rome' }
    data.set('mimi:settings:v1', JSON.stringify({ timeFormat: '13', cities: [ok, ok, null, { name: 'Х', tz: 'No/Where' }] }))
    expect(appSettings().cities).toEqual([ok])
    expect(appSettings().timeFormat).toBe('system')
  })
})

describe('полночь и полдень по местным часам (идёт в каждом поясе test:tz)', () => {
  it.each([
    [0, '12:00 AM', '00:00'],
    [12, '12:00 PM', '12:00'],
  ])('%i часов', (hour, twelve, full) => {
    const at = new Date(2026, 5, 15, hour, 0)
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(timeIn(at, tz, true)).toBe(twelve)
    expect(timeIn(at, tz, false)).toBe(full)
    expect(formatClock(at.getHours(), at.getMinutes(), true)).toBe(twelve)
  })
})
