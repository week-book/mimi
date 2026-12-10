import { afterEach, describe, expect, it, vi } from 'vitest'
import { vibrate } from '../../../app/utils/haptics'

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
