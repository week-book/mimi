// «Послушать вдох и выдох» на экране «Покой»: выбранный сигнал по очереди для каждой фазы.
// Вызывать из setup страницы: при уходе с экрана недоигранные сигналы отменяются.
export function useCuePreview() {
  const { settings } = useSettings()
  const { cue } = useMeditationAudio()

  // Если у ритма есть задержка (4-7-8), её сигнал тоже звучит между вдохом и выдохом.
  type CuePhase = 'inhale' | 'hold' | 'exhale'
  const CUE_GAP_MS = 1600
  const listening = ref(false)
  let listenTimers: ReturnType<typeof setTimeout>[] = []

  function clearListenTimers() {
    listenTimers.forEach(clearTimeout)
    listenTimers = []
  }

  function listen() {
    if (listening.value || settings.breathCueStyle === 'off') return
    listening.value = true
    const phases: CuePhase[] = ['inhale', ...(settings.breath.hold > 0 ? (['hold'] as const) : []), 'exhale']
    phases.forEach((phase, i) => {
      listenTimers.push(setTimeout(() => cue.preview(phase, settings.breathCueStyle), i * CUE_GAP_MS))
    })
    listenTimers.push(setTimeout(() => (listening.value = false), phases.length * CUE_GAP_MS))
  }

  onBeforeUnmount(clearListenTimers)

  return { listening, listen }
}
