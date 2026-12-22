import { onBeforeUnmount, onMounted } from 'vue'

// Страница может перехватить «Назад» раньше общей карты (например, сессия дыхания).
// Обработчик возвращает true, если «Назад» разобран, и false, если пусть решает карта.
type BackHandler = () => boolean

const handlers: BackHandler[] = []

/** Регистрирует обработчик на время жизни страницы. Вызывать из setup. */
export function useBackHandler(handler: BackHandler) {
  onMounted(() => handlers.push(handler))
  onBeforeUnmount(() => {
    const i = handlers.lastIndexOf(handler)
    if (i !== -1) handlers.splice(i, 1)
  })
}

/** Спрашивает обработчики с последнего зарегистрированного. true, если кто-то взял «Назад» на себя. */
export function runBackHandlers(): boolean {
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i]!()) return true
  }
  return false
}
