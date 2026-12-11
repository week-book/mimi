import { appSettings, saveAppSettings } from './appSettings'

/** Выключатель вибрации, отдельный от звуков. Переключается на экране настроек. */
export function hapticsEnabled(): boolean {
  return appSettings().haptics
}

export function setHapticsEnabled(on: boolean): void {
  saveAppSettings({ haptics: on })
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
