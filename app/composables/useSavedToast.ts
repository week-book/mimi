import { readonly, shallowRef } from 'vue'

/** Сколько держится подтверждение после сохранения будильника */
export const TOAST_MS = 4000

// Одно на всё приложение: редактор закрывается, а плашка остаётся на экране, куда вернулись.
const message = shallowRef('')
let timer: ReturnType<typeof setTimeout> | undefined

export function useSavedToast() {
  function hide() {
    clearTimeout(timer)
    message.value = ''
  }

  function show(text: string) {
    hide()
    message.value = text
    timer = setTimeout(hide, TOAST_MS)
  }

  return { message: readonly(message), show, hide }
}
