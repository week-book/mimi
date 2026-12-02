import { reactive } from 'vue'
import type { BreathCueStyle, BreathPresetId } from '~/types'
import { clampInt } from '~/utils/number'
import { createJsonStorage } from '~/utils/storage'

export interface BreathSettings {
  preset: BreathPresetId
  inhale: number
  hold: number
  exhale: number
}

interface SettingsState {
  durationMinutes: number
  breath: BreathSettings
  breathCueStyle: BreathCueStyle
  ambientOn: boolean
  musicVolume: number
}

// Готовые ритмы дыхания. «Своё» (custom) сюда не входит: его числа задаёт пользователь.
export const BREATH_PRESETS: { id: Exclude<BreathPresetId, 'custom'>; inhale: number; hold: number; exhale: number }[] = [
  { id: '4-4', inhale: 4, hold: 0, exhale: 4 },
  { id: '6-6', inhale: 6, hold: 0, exhale: 6 },
  { id: '4-7-8', inhale: 4, hold: 7, exhale: 8 },
]

// «вдох 4 сек · задержка 7 сек · выдох 8 сек»
export function describeBreath(b: { inhale: number; hold: number; exhale: number }): string {
  const parts = [`вдох ${b.inhale} сек`]
  if (b.hold > 0) parts.push(`задержка ${b.hold} сек`)
  parts.push(`выдох ${b.exhale} сек`)
  return parts.join(' · ')
}

const storage = createJsonStorage('mimi:calm:settings:v1')
const CUE_STYLES: BreathCueStyle[] = ['off', 'tone', 'interval', 'pulses']
const PRESET_IDS: BreathPresetId[] = ['4-4', '6-6', '4-7-8', 'custom']

// Настройки живут в localStorage (в Capacitor это localStorage самого приложения,
// он переживает перезапуск). Состояние одно на всё приложение: и «Покой», и сессия
// читают один и тот же объект, поэтому лишних сторов (pinia) не нужно.
const initialSettings = (): SettingsState => ({
  durationMinutes: 5,
  breath: { preset: '4-4', inhale: 4, hold: 0, exhale: 4 },
  breathCueStyle: 'tone',
  ambientOn: true,
  musicVolume: 0.5,
})

const state = reactive<SettingsState>(initialSettings())

function applySaved(saved: Partial<SettingsState>) {
  // подтягиваем поле за полем, а не доверяем сохранённой структуре целиком:
  // если формат поменяется в будущей версии, битые данные не должны ломать экран
  state.durationMinutes = clampInt(saved.durationMinutes, 1, 180, state.durationMinutes)
  if (saved.breath && typeof saved.breath === 'object') {
    const b = saved.breath as Partial<BreathSettings>
    state.breath = {
      preset: PRESET_IDS.includes(b.preset as BreathPresetId) ? (b.preset as BreathPresetId) : state.breath.preset,
      inhale: clampInt(b.inhale, 1, 20, state.breath.inhale),
      hold: clampInt(b.hold, 0, 20, state.breath.hold),
      exhale: clampInt(b.exhale, 1, 20, state.breath.exhale),
    }
  }
  if (CUE_STYLES.includes(saved.breathCueStyle as BreathCueStyle)) {
    state.breathCueStyle = saved.breathCueStyle as BreathCueStyle
  }
  if (typeof saved.ambientOn === 'boolean') state.ambientOn = saved.ambientOn
  if (typeof saved.musicVolume === 'number') {
    state.musicVolume = Math.min(1, Math.max(0, saved.musicVolume))
  }
}

const persist = () => storage.save(state)

/** Для тестов: значения по умолчанию, и следующий `useSettings()` снова прочитает хранилище */
export function resetSettings() {
  Object.assign(state, initialSettings())
  storage.reset()
}

export function useSettings() {
  storage.loadOnce(applySaved)

  return {
    settings: state,

    setDuration(minutes: number) {
      state.durationMinutes = minutes
      persist()
    },
    setBreath(breath: BreathSettings) {
      state.breath = { ...breath }
      persist()
    },
    setBreathCueStyle(style: BreathCueStyle) {
      state.breathCueStyle = style
      persist()
    },
    setAmbient(on: boolean) {
      state.ambientOn = on
      persist()
    },
    setMusicVolume(volume: number) {
      state.musicVolume = volume
      persist()
    },
  }
}
