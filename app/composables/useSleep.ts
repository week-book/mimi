import { reactive } from 'vue'
import type { SleepLeadMinutes, SleepSettings } from '~/types'

const STORAGE_KEY = 'mimi:sleep:v1'

// Значения из макета «Сон»: отбой в 22:30, подъём в 07:30 (9 часов), напомнить за 30 минут
const state = reactive<SleepSettings>({
  bedHour: 22,
  bedMinute: 30,
  wakeHour: 7,
  wakeMinute: 30,
  reminderOn: true,
  leadMinutes: 30,
})

let loaded = false

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback
}

// Поле за полем, как в useSettings: битая запись не должна ломать экран
function load() {
  if (typeof window === 'undefined') return
  loaded = true
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw) as Partial<SleepSettings>
    state.bedHour = clampInt(saved.bedHour, 0, 23, state.bedHour)
    state.bedMinute = clampInt(saved.bedMinute, 0, 59, state.bedMinute)
    state.wakeHour = clampInt(saved.wakeHour, 0, 23, state.wakeHour)
    state.wakeMinute = clampInt(saved.wakeMinute, 0, 59, state.wakeMinute)
    if (typeof saved.reminderOn === 'boolean') state.reminderOn = saved.reminderOn
    if ((LEAD_OPTIONS as readonly number[]).includes(saved.leadMinutes as number)) {
      state.leadMinutes = saved.leadMinutes as SleepLeadMinutes
    }
  } catch {
    // повреждённые данные: остаёмся на значениях по умолчанию
  }
}

function persist() {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // хранилище недоступно: настройки живут до закрытия приложения
    }
  }
  // уведомление в Android всегда повторяет сохранённые настройки
  void syncSleepReminder({ ...state })
}

export function useSleep() {
  if (!loaded) load()

  return {
    sleep: state,

    update(patch: Partial<SleepSettings>) {
      Object.assign(state, patch)
      persist()
    },
  }
}
