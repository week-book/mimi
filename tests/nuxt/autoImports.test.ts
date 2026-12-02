import { describe, expect, it } from 'vitest'

// Пробный тест окружения Nuxt. Сами функции утилит (`pad2`, `timeIn`) здесь нарочно не импортируются:
// композаблы и компоненты берут их из автоимпортов, и этот тест краснеет, если автоимпорт перестал работать.
// Тесты самих утилит лежат в tests/unit/utils и импортируют всё явно.
describe('окружение nuxt', () => {
  it('автоимпорты работают', () => {
    expect(pad2(7)).toBe('07')
    expect(timeIn(new Date('2026-06-15T12:00:00Z'), 'Asia/Tokyo')).toBe('21:00')
  })

  it('пояс тестов тот же, что и в unit', () => {
    const expected = process.env.MIMI_TEST_TZ ?? 'Europe/Stockholm'
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(expected)
  })
})
