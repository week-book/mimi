// Держит напоминание о сне в синхроне с настройками: при запуске и при возвращении в приложение
// (вдруг разрешение на уведомления включили в системных настройках, пока приложение было свёрнуто).
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:mounted', () => {
    const { sleep } = useSleep()
    const resync = () => void syncSleepReminder({ ...sleep })
    resync()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') resync()
    })
  })
})
