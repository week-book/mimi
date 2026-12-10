/** Короткая вибрация там, где она есть. Без поддержки или при отказе браузера ничего не делает. */
export function vibrate(ms: number): void {
  try {
    if (typeof navigator !== 'undefined') navigator.vibrate?.(ms)
  } catch {
    /* отклик не должен ломать действие */
  }
}
