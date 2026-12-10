import { vi } from 'vitest'

/**
 * Поддельный `useUiSounds`: звук не проверяем, проверяем только, что компонент его позвал и с чем.
 * Подключается так (mockNuxtImport поднимается вверх файла, поэтому через vi.hoisted
 * и динамический импорт: обычные импорты к этому моменту ещё не выполнены):
 *
 *   const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
 *   mockNuxtImport('useUiSounds', () => () => sounds)
 */
export function makeFakeSounds() {
  return {
    enabled: { value: true },
    tap: vi.fn(),
    tick: vi.fn(),
    select: vi.fn(),
    success: vi.fn(),
    toggle: vi.fn(),
    giggle: vi.fn(),
    yawn: vi.fn(),
  }
}
