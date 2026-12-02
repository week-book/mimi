// Эмбиент и кнопка «Начать» на экране «Покой»: переключатель и громкость лоу-фая, передача музыки в сессию.
// Вызывать из setup страницы.
export function useCalmAmbient() {
  const { settings, setAmbient, setMusicVolume } = useSettings()
  const { lofi } = useMeditationAudio()

  /* ---------- Эмбиент ---------- */
  // Переключатель сразу включает музыку, чтобы можно было подобрать громкость на слух.
  // Выключили или ушли с экрана — музыка стихает.
  const ambientOn = computed({
    get: () => settings.ambientOn,
    set: (on: boolean) => {
      setAmbient(on)
      if (on) lofi.start()
      else lofi.stop()
    },
  })
  const volume = computed({
    get: () => settings.musicVolume,
    set: (v: number) => {
      lofi.setVolume(v)
      setMusicVolume(v)
    },
  })
  lofi.setVolume(settings.musicVolume)

  /* ---------- Начать ---------- */
  // Если уходим в сессию, музыка не должна стихнуть и начаться заново: передаём её дальше.
  let handoff = false

  async function begin() {
    handoff = true
    // запускаем здесь, по нажатию: браузер разрешает звук только после действия пользователя
    if (settings.ambientOn) lofi.start()
    await navigateTo('/session')
  }

  onBeforeUnmount(() => {
    if (!handoff) lofi.stop()
  })

  return { ambientOn, volume, begin }
}
