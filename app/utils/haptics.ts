import { ref } from 'vue'

const KEY = 'mimi:haptics:v1'
const enabled = ref(true)
let loaded = false

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try {
    enabled.value = window.localStorage.getItem(KEY) !== 'off'
  } catch {
    /* хранилище недоступно: оставляем включённой */
  }
}

/** Выключатель вибрации, отдельный от звуков. Экран настроек появится в Спринте 25. */
export function hapticsEnabled(): boolean {
  load()
  return enabled.value
}

export function setHapticsEnabled(on: boolean): void {
  load()
  enabled.value = on
  try {
    window.localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* не страшно: настройка живёт до закрытия приложения */
  }
}

/** Короткая вибрация там, где она есть. Без поддержки или при отказе браузера ничего не делает. */
export function vibrate(pattern: number | number[]): void {
  if (!hapticsEnabled()) return
  try {
    if (typeof navigator !== 'undefined') navigator.vibrate?.(pattern)
  } catch {
    /* отклик не должен ломать действие */
  }
}
