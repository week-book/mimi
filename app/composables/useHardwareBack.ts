import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'
import type { Router } from 'vue-router'

// Аппаратная кнопка «Назад» на Android.
// Раньше её никто не слушал: в Capacitor 8 само ядро кнопку не обрабатывает (в Java-коде ядра нет ни onBackPressed,
// ни canGoBack), это делает только плагин @capacitor/app. Без него Android по умолчанию закрывал Activity,
// поэтому «Назад» выходила из приложения с любого экрана, а не только редактор и медитация.

let started = false
const teardown: (() => void)[] = []

/** Одно нажатие «Назад»: сначала страница (сессия), потом карта из макета. Отдельно, чтобы проверять без Android. */
export function handleBack(router: Router, exitApp: () => void): void {
  if (runBackHandlers()) return
  const action = resolveBack(router.currentRoute.value.path)
  if (action.type === 'go') void router.replace(action.to)
  else if (action.type === 'exit') exitApp()
}

/** Запускается один раз при старте (plugins/hardware-back.client.ts). Вне Android ничего не делает. */
export function startHardwareBack(router: Router) {
  if (started || !Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return
  started = true
  const listener: Promise<PluginListenerHandle> = App.addListener('backButton', () => {
    handleBack(router, () => void App.exitApp())
  })
  teardown.push(() => void listener.then((h) => h.remove()))
}

/** Для тестов: снимает слушатель и разрешает запустить заново */
export function stopHardwareBack() {
  for (const off of teardown.splice(0)) off()
  started = false
}
