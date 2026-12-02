import type { BreathCueStyle, BreathPresetId } from '~/types'

// Выбор длительности, ритма дыхания и сигнала на экране «Покой»: что показать «таблетками» и как они пишут в useSettings.
// Вызывать из setup страницы.
export function useCalmSettings() {
  const { settings, setDuration, setBreath, setBreathCueStyle } = useSettings()

  /* ---------- Длительность ---------- */
  // В режиме разработки (npm run dev) добавлена «1 мин», чтобы быстро проверять конец сессии.
  // В сборке для телефона её нет.
  const durationOptions = (import.meta.dev ? [1, 5, 10, 15, 20] : [5, 10, 15, 20]).map((m) => ({
    value: m,
    label: `${m} мин`,
  }))
  const duration = computed({
    get: () => settings.durationMinutes,
    set: (v: string | number) => setDuration(Number(v)),
  })

  /* ---------- Ритм дыхания ---------- */
  const breathOptions = [
    ...BREATH_PRESETS.map((p) => ({ value: p.id, label: p.id })),
    { value: 'custom', label: 'Своё' },
  ]
  const breathChoice = computed({
    get: () => settings.breath.preset,
    set: (v: string | number) => {
      const id = v as BreathPresetId
      if (id === 'custom') {
        // «Своё» стартует с тех чисел, что были выбраны до этого
        setBreath({ ...settings.breath, preset: 'custom' })
        return
      }
      const preset = BREATH_PRESETS.find((p) => p.id === id)!
      setBreath({ preset: id, inhale: preset.inhale, hold: preset.hold, exhale: preset.exhale })
    },
  })

  // шаги вдох/задержка/выдох для «Своё»: любое изменение сразу сохраняется
  function customPart(key: 'inhale' | 'hold' | 'exhale') {
    return computed({
      get: () => settings.breath[key],
      set: (v: number) => setBreath({ ...settings.breath, preset: 'custom', [key]: v }),
    })
  }
  const inhale = customPart('inhale')
  const hold = customPart('hold')
  const exhale = customPart('exhale')

  /* ---------- Сигналы дыхания ---------- */
  const cueOptions: { value: BreathCueStyle; label: string }[] = [
    { value: 'tone', label: 'Тон' },
    { value: 'interval', label: 'Интервал' },
    { value: 'pulses', label: 'Пульсы' },
    { value: 'off', label: 'Тишина' },
  ]
  const cueChoice = computed({
    get: () => settings.breathCueStyle,
    set: (v: string | number) => setBreathCueStyle(v as BreathCueStyle),
  })

  return { settings, durationOptions, duration, breathOptions, breathChoice, inhale, hold, exhale, cueOptions, cueChoice }
}
