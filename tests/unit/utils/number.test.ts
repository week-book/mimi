import { describe, expect, it } from 'vitest'
import { clampInt } from '../../../app/utils/number'

describe('clampInt', () => {
  it('число внутри границ остаётся как есть', () => {
    expect(clampInt(5, 0, 10, 7)).toBe(5)
  })

  it('границы включаются', () => {
    expect(clampInt(0, 0, 10, 7)).toBe(0)
    expect(clampInt(10, 0, 10, 7)).toBe(10)
  })

  it('выше максимума поднимается к максимуму, ниже минимума к минимуму', () => {
    expect(clampInt(11, 0, 10, 7)).toBe(10)
    expect(clampInt(-1, 0, 10, 7)).toBe(0)
  })

  it('дробное округляется до ближайшего целого, а потом попадает в границы', () => {
    expect(clampInt(4.4, 0, 10, 7)).toBe(4)
    expect(clampInt(4.6, 0, 10, 7)).toBe(5)
    expect(clampInt(10.4, 0, 10, 7)).toBe(10)
    expect(clampInt(0.4, 1, 10, 7)).toBe(1)
  })

  it.each([
    ['строка', '5'],
    ['null', null],
    ['undefined', undefined],
    ['объект', {}],
    ['массив', [5]],
    ['булево', true],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
  ])('%s заменяется на значение по умолчанию', (_name, value) => {
    expect(clampInt(value, 0, 10, 7)).toBe(7)
  })

  it('значение по умолчанию не зажимается в границы: его выбирает вызывающий', () => {
    expect(clampInt('мусор', 1, 10, 0)).toBe(0)
  })
})
