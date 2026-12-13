import { describe, expect, it } from 'vitest'
import { pressKind } from '~/utils/pressFeedback'

function dom(html: string) {
  const box = document.createElement('div')
  box.innerHTML = html
  return box.querySelector('#t')!
}

describe('pressKind', () => {
  it('кнопка и ссылка без пометки: «Кнопка», в том числе по вложенному значку', () => {
    expect(pressKind(dom('<button id="t">Да</button>'))).toBe('button')
    expect(pressKind(dom('<a href="/alarm"><svg id="t"></svg></a>'))).toBe('button')
  })

  it('пометка задаёт вид отклика', () => {
    for (const kind of ['chip', 'day', 'stepper']) {
      expect(pressKind(dom(`<button id="t" data-feedback="${kind}"></button>`))).toBe(kind)
    }
  })

  it('молчат: none, незнакомая пометка, выключенная кнопка, не кнопка', () => {
    expect(pressKind(dom('<button id="t" data-feedback="none"></button>'))).toBeNull()
    expect(pressKind(dom('<button id="t" data-feedback="toString"></button>'))).toBeNull()
    expect(pressKind(dom('<button id="t" disabled></button>'))).toBeNull()
    expect(pressKind(dom('<div id="t"></div>'))).toBeNull()
    expect(pressKind(null)).toBeNull()
  })
})
