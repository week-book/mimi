import { reactive } from 'vue'
import type { SleepLeadMinutes, SleepSettings } from '~/types'
import { clampInt } from '~/utils/number'
import { createJsonStorage } from '~/utils/storage'

const storage = createJsonStorage('mimi:sleep:v1')

// Значения из макета «Сон»: отбой в 22:30, подъём в 07:30 (9 часов), напомнить за 30 минут
const initialSleep = (): SleepSettings => ({
  bedHour: 22,
  bedMinute: 30,
  wakeHour: 7,
  wakeMinute: 30,
  reminderOn: true,
  leadMinutes: 30,
})

const state = reactive<SleepSettings>(initialSleep())

// Поле за полем, как в useSettings: битая запись не должна ломать экран
function applySaved(saved: Partial<SleepSettings>) {
  state.bedHour = clampInt(saved.bedHour, 0, 23, state.bedHour)
  state.bedMinute = clampInt(saved.bedMinute, 0, 59, state.bedMinute)
  state.wakeHour = clampInt(saved.wakeHour, 0, 23, state.wakeHour)
  state.wakeMinute = clampInt(saved.wakeMinute, 0, 59, state.wakeMinute)
  if (typeof saved.reminderOn === 'boolean') state.reminderOn = saved.reminderOn
  if ((LEAD_OPTIONS as readonly number[]).includes(saved.leadMinutes as number)) {
    state.leadMinutes = saved.leadMinutes as SleepLeadMinutes
  }
}

function persist() {
  storage.save(state)
  // уведомление в Android всегда повторяет сохранённые настройки
  void syncSleepReminder({ ...state })
}

/** Для тестов: значения по умолчанию, и следующий `useSleep()` снова прочитает хранилище */
export function resetSleep() {
  Object.assign(state, initialSleep())
  storage.reset()
}

export function useSleep() {
  storage.loadOnce(applySaved)

  return {
    sleep: state,

    update(patch: Partial<SleepSettings>) {
      Object.assign(state, patch)
      persist()
    },
  }
}
