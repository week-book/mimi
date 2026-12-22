import { describe, expect, it } from 'vitest'
import { resolveBack } from '~/utils/backNavigation'

describe('resolveBack: карта «Назад» из макета', () => {
  it('«Часы»: выход из приложения, и только здесь', () => {
    expect(resolveBack('/')).toEqual({ type: 'exit' })
  })

  it.each(['/alarm', '/timer', '/calm'])('вкладка %s ведёт на «Часы»', (path) => {
    expect(resolveBack(path)).toEqual({ type: 'go', to: '/' })
  })

  it.each(['/alarm/new', '/alarm/7', '/alarm/1733500000000'])('редактор %s ведёт в список будильников', (path) => {
    expect(resolveBack(path)).toEqual({ type: 'go', to: '/alarm' })
  })

  it('звонок «Назад» не закрывает', () => {
    expect(resolveBack('/ring')).toEqual({ type: 'stay' })
  })

  it('звонок таймера тоже: закрывается только «Готово» и «Ещё раз»', () => {
    expect(resolveBack('/timer-ring')).toEqual({ type: 'stay' })
    expect(resolveBack('/timer-ring/')).toEqual({ type: 'stay' })
  })

  it('сессия без своего обработчика ведёт на «Покой»', () => {
    expect(resolveBack('/session')).toEqual({ type: 'go', to: '/calm' })
  })

  it('«Настройки» и неизвестный экран ведут на «Часы»', () => {
    expect(resolveBack('/settings')).toEqual({ type: 'go', to: '/' })
    expect(resolveBack('/нет-такого')).toEqual({ type: 'go', to: '/' })
  })

  it('косая черта в конце пути не меняет решения', () => {
    expect(resolveBack('/alarm/')).toEqual({ type: 'go', to: '/' })
    expect(resolveBack('/alarm/new/')).toEqual({ type: 'go', to: '/alarm' })
    expect(resolveBack('/ring/')).toEqual({ type: 'stay' })
  })

  it('выход возможен только с «Часов»: ни один другой известный путь не даёт exit', () => {
    for (const p of ['/alarm', '/alarm/new', '/timer', '/timer-ring', '/calm', '/session', '/ring', '/settings']) {
      expect(resolveBack(p).type).not.toBe('exit')
    }
  })
})
