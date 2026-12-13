import { computed, toRef } from 'vue'
import { appSettings, saveAppSettings, uses12h, type City, type TimeFormat } from '~/utils/appSettings'
import { clockParts, formatClock } from '~/utils/time'

export function useAppSettings() {
  const state = appSettings()
  const hour12 = computed(() => uses12h())

  return {
    timeFormat: toRef(() => state.timeFormat),
    cities: toRef(() => state.cities),
    sounds: computed({ get: () => state.sounds, set: (sounds) => saveAppSettings({ sounds }) }),
    haptics: computed({ get: () => state.haptics, set: (haptics) => saveAppSettings({ haptics }) }),

    /** true, если время сейчас показывается как 7:30 PM */
    hour12,
    clock: (hour: number, minute: number) => formatClock(hour, minute, hour12.value),
    parts: (hour: number, minute: number) => clockParts(hour, minute, hour12.value),

    setTimeFormat(timeFormat: TimeFormat) {
      saveAppSettings({ timeFormat })
      // уведомление Android должно показывать время так же; сначала читаем список, иначе отправим пустой
      useAlarms()
      void syncNativeAlarms(rawAlarms())
    },
    addCity(city: City) {
      saveAppSettings({ cities: [...state.cities, city] })
    },
    removeCity(tz: string) {
      saveAppSettings({ cities: state.cities.filter((c) => c.tz !== tz) })
    },
  }
}
