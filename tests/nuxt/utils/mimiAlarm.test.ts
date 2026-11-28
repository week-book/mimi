import { beforeEach, describe, expect, it, vi } from 'vitest'

// Мост MimiAlarm регистрируется в момент импорта модуля, поэтому для каждого теста берём свежую копию.
const cap = vi.hoisted(() => ({
  isNative: false,
  platform: 'web',
  plugin: { sync: vi.fn(), status: vi.fn() },
  registerPlugin: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => cap.isNative,
    getPlatform: () => cap.platform,
  },
  registerPlugin: cap.registerPlugin,
}))

async function fresh() {
  vi.resetModules()
  return await import('~/utils/mimiAlarm')
}

beforeEach(() => {
  cap.isNative = false
  cap.platform = 'web'
  cap.registerPlugin.mockReset().mockReturnValue(cap.plugin)
})

describe('hasNativeAlarms', () => {
  it.each([
    ['браузер / PWA', false, 'web', false],
    ['обычный браузер с платформой android (не Capacitor)', false, 'android', false],
    ['iPhone в Capacitor: нативного будильника там нет', true, 'ios', false],
    ['Android в Capacitor', true, 'android', true],
  ])('%s → %s', async (_name, native, platform, expected) => {
    cap.isNative = native
    cap.platform = platform
    const { hasNativeAlarms } = await fresh()
    expect(hasNativeAlarms()).toBe(expected)
  })

  it('ответ не кэшируется: читается при каждом вызове', async () => {
    const { hasNativeAlarms } = await fresh()
    expect(hasNativeAlarms()).toBe(false)
    cap.isNative = true
    cap.platform = 'android'
    expect(hasNativeAlarms()).toBe(true)
  })
})

describe('MimiAlarm', () => {
  it('регистрируется как плагин «MimiAlarm» ровно один раз при импорте', async () => {
    const { MimiAlarm } = await fresh()
    expect(cap.registerPlugin).toHaveBeenCalledTimes(1)
    expect(cap.registerPlugin).toHaveBeenCalledWith('MimiAlarm')
    expect(MimiAlarm).toBe(cap.plugin)
  })

  it('импорт вне Android не вызывает методов плагина и не падает', async () => {
    await fresh()
    expect(cap.plugin.sync).not.toHaveBeenCalled()
    expect(cap.plugin.status).not.toHaveBeenCalled()
  })
})
