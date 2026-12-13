import { afterEach, describe, expect, it, vi } from 'vitest'
import { setHapticsEnabled, vibrate } from '../../../app/utils/haptics'

afterEach(() => vi.unstubAllGlobals())

describe('vibrate', () => {
  it('передаёт длительность браузеру', () => {
    const fn = vi.fn()
    vi.stubGlobal('navigator', { vibrate: fn })
    vibrate(5)
    expect(fn).toHaveBeenCalledWith(5)
  })
  it('без поддержки, без navigator и при отказе не падает', () => {
    for (const nav of [{}, undefined, { vibrate: () => { throw new Error('нельзя') } }]) {
      vi.stubGlobal('navigator', nav)
      expect(() => vibrate(5)).not.toThrow()
    }
  })
})

describe('выключатель вибрации', () => {
  it('выключена: не вибрирует и запоминает выбор', () => {
    const fn = vi.fn()
    const setItem = vi.fn()
    vi.stubGlobal('navigator', { vibrate: fn })
    vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem } })
    setHapticsEnabled(false)
    vibrate([10, 30, 10])
    expect(fn).not.toHaveBeenCalled()
    expect(setItem).toHaveBeenCalledWith('mimi:settings:v1', expect.stringContaining('"haptics":false'))
    setHapticsEnabled(true)
    vibrate([10, 30, 10])
    expect(fn).toHaveBeenCalledWith([10, 30, 10])
    vi.unstubAllGlobals()
  })
})
