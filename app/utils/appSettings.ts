// Общие настройки приложения: формат времени, звуки, вибрация, города для «Часов».
// Состояние лежит здесь, а не в composable: им пользуются и чистые функции (haptics, alarmNative).
import { reactive } from 'vue'
import { createJsonStorage } from './storage'

export type TimeFormat = 'system' | '12' | '24'
export interface City {
  name: string
  tz: string // имя пояса IANA, оно же ключ города
}

const KEY = 'mimi:settings:v1'
// до спринта 25 звуки и вибрация лежали отдельными строками 'on' / 'off'
const OLD_SOUNDS = 'mimi:uisounds:v1'
const OLD_HAPTICS = 'mimi:haptics:v1'
const FORMATS: TimeFormat[] = ['system', '12', '24']

const defaults = () => ({
  timeFormat: 'system' as TimeFormat,
  sounds: true,
  haptics: true,
  cities: [
    { name: 'Прага', tz: 'Europe/Prague' },
    { name: 'Токио', tz: 'Asia/Tokyo' },
  ] as City[],
})

const state = reactive(defaults())
const storage = createJsonStorage(KEY)
let migrated = false

function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

function sanitizeCities(raw: unknown[]): City[] {
  const seen = new Set<string>()
  const out: City[] = []
  for (const item of raw) {
    const { name, tz } = (item ?? {}) as Partial<City>
    if (typeof name !== 'string' || !name.trim() || typeof tz !== 'string' || seen.has(tz) || !isTimeZone(tz)) continue
    seen.add(tz)
    out.push({ name: name.trim().slice(0, 40), tz })
  }
  return out
}

function apply(saved: Partial<Record<keyof ReturnType<typeof defaults>, unknown>>) {
  if (FORMATS.includes(saved.timeFormat as TimeFormat)) state.timeFormat = saved.timeFormat as TimeFormat
  if (typeof saved.sounds === 'boolean') state.sounds = saved.sounds
  if (typeof saved.haptics === 'boolean') state.haptics = saved.haptics
  if (Array.isArray(saved.cities)) state.cities = sanitizeCities(saved.cities)
}

function readOld() {
  if (migrated || typeof window === 'undefined') return
  migrated = true
  try {
    if (window.localStorage.getItem(OLD_SOUNDS) === 'off') state.sounds = false
    if (window.localStorage.getItem(OLD_HAPTICS) === 'off') state.haptics = false
  } catch {
    /* хранилище недоступно: остаётся «включено» */
  }
}

/** Настройки, прочитанные из хранилища (читается один раз) */
export function appSettings() {
  readOld()
  storage.loadOnce(apply) // новый ключ главнее старых
  return state
}

export function saveAppSettings(patch: Partial<ReturnType<typeof defaults>>) {
  apply({ ...appSettings(), ...patch })
  storage.save(state)
}

/** Для тестов: значения по умолчанию, следующее обращение снова прочитает хранилище */
export function resetAppSettings() {
  Object.assign(state, defaults())
  storage.reset()
  migrated = false
}

/** Показывает ли система время в 12-часовом формате (по локали, через Intl) */
export function systemUses12h(): boolean {
  try {
    const o = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions()
    return o.hourCycle ? o.hourCycle === 'h11' || o.hourCycle === 'h12' : o.hour12 === true
  } catch {
    return false
  }
}

export const uses12h = () => {
  const f = appSettings().timeFormat
  return f === 'system' ? systemUses12h() : f === '12'
}
