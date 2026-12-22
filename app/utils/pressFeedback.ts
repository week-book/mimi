// Какой отклик положен нажатому элементу. Любая кнопка и ссылка отвечает как «Кнопка»,
// остальное помечается атрибутом data-feedback. 'none': элемент откликается сам (или молчит).
export type PressKind = 'button' | 'chip' | 'day' | 'stepper'

const KINDS: PressKind[] = ['button', 'chip', 'day', 'stepper']

export function pressKind(target: EventTarget | null): PressKind | null {
  if (!(target instanceof Element)) return null
  const el = target.closest('button, a[href]')
  if (!el || el.matches(':disabled')) return null
  const mark = el.getAttribute('data-feedback')
  if (mark === null) return 'button'
  return KINDS.find((k) => k === mark) ?? null
}
