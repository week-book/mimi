import { describe, expect, it } from 'vitest'
import { pillLeft, startsAtSystemEdge, tabAtPoint } from '../../../app/utils/navGesture'

const box = (left: number, right: number) => ({ left, right, top: 700, bottom: 756 })
const panel = { left: 16, right: 374, top: 694, bottom: 762 }
const tabs = [box(22, 105), box(109, 192), box(196, 279), box(283, 368)]

describe('tabAtPoint', () => {
  it('отдаёт вкладку под пальцем', () => {
    expect([60, 150, 240, 330].map((x) => tabAtPoint(x, 728, panel, tabs))).toEqual([0, 1, 2, 3])
  })
  it('зазоры и поля панели достаются ближайшей вкладке', () => {
    expect(tabAtPoint(106, 728, panel, tabs)).toBe(0)
    expect(tabAtPoint(108, 728, panel, tabs)).toBe(1)
    expect(tabAtPoint(16, 695, panel, tabs)).toBe(0)
    expect(tabAtPoint(374, 762, panel, tabs)).toBe(3)
  })
  it.each([
    [15, 728],
    [375, 728],
    [150, 693],
    [150, 763],
  ])('за панелью (%i, %i) вкладки нет', (x, y) => {
    expect(tabAtPoint(x, y, panel, tabs)).toBeNull()
  })
  it('без вкладок отвечает null', () => {
    expect(tabAtPoint(150, 728, panel, [])).toBeNull()
  })
})

describe('pillLeft', () => {
  it('центрирует подсветку под пальцем и не выпускает за крайние вкладки', () => {
    const at = (x: number) => pillLeft(x, 83, tabs[0]!, tabs[3]!)
    expect(at(200)).toBe(158.5)
    expect(at(0)).toBe(22)
    expect(at(999)).toBe(285)
  })
})

describe('startsAtSystemEdge', () => {
  it('ловит только полосы по 24 px у краёв', () => {
    expect([0, 23, 24, 366, 367].map((x) => startsAtSystemEdge(x, 390))).toEqual([true, true, false, false, true])
  })
})
