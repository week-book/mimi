// Один слушатель на всё приложение: новая кнопка получает отклик без отдельного кода.
export default defineNuxtPlugin(() => {
  const feedback = useFeedback()

  // фаза захвата: до того, как обработчик кнопки уберёт её с экрана или выключит
  document.addEventListener(
    'click',
    (e) => {
      const kind = pressKind(e.target)
      if (kind) feedback[kind]()
    },
    true,
  )
  // без слушателя касания iOS Safari не показывает :active
  document.addEventListener('touchstart', () => {}, { passive: true })
})
