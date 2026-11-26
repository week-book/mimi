import { reactive, computed } from 'vue'
import type { Alarm, AlarmMelodyId, SnoozeMinutes } from '~/types'

export type AlarmDraft = Omit<Alarm, 'id'>

const STORAGE_KEY = 'mimi:alarms:v1'
const MELODIES: AlarmMelodyId[] = ['bell']

// Новый будильник из макета: 07:30, по будням, мягкое пробуждение, откладывание на 10 минут
export const newAlarmDraft = (): AlarmDraft => ({
  hour: 7,
  minute: 30,
  label: '',
  days: [1, 2, 3, 4, 5],
  enabled: true,
  melody: 'bell',
  gentleWake: true,
  snoozeMinutes: 10,
})

// Единый список на всё приложение, как useSettings: экран списка, редактор и «Часы» читают один объект.
const state = reactive<{ alarms: Alarm[] }>({ alarms: [] })
let loaded = false

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback
}

// Каждое поле проверяем отдельно: если формат поменяется, битая запись не должна ломать экран.
function sanitize(raw: unknown): Alarm | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<Alarm>
  const id = clampInt(r.id, 1, 2_000_000_000, 0)
  if (id === 0) return null
  const days = Array.isArray(r.days)
    ? [...new Set(r.days.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
    : []
  return {
    id,
    hour: clampInt(r.hour, 0, 23, 7),
    minute: clampInt(r.minute, 0, 59, 0),
    label: typeof r.label === 'string' ? r.label.trim().slice(0, 40) : '',
    days,
    enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
    melody: MELODIES.includes(r.melody as AlarmMelodyId) ? (r.melody as AlarmMelodyId) : 'bell',
    gentleWake: typeof r.gentleWake === 'boolean' ? r.gentleWake : true,
    snoozeMinutes: ([5, 10, 15] as number[]).includes(r.snoozeMinutes as number) ? (r.snoozeMinutes as SnoozeMinutes) : 10,
  }
}

function load() {
  if (typeof window === 'undefined') return
  loaded = true
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw) as { alarms?: unknown }
    if (!Array.isArray(saved.alarms)) return
    const seen = new Set<number>()
    state.alarms = saved.alarms
      .map(sanitize)
      .filter((a): a is Alarm => a !== null && !seen.has(a.id) && !!seen.add(a.id))
  } catch {
    // повреждённые данные: начинаем с пустого списка
  }
}

function persist() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ alarms: state.alarms }))
  } catch {
    // хранилище недоступно: список живёт до закрытия приложения
  }
  // системные будильники Android всегда повторяют этот список
  void syncNativeAlarms(state.alarms)
}

const sortByTime = (a: Alarm, b: Alarm) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute) || a.id - b.id

export function useAlarms() {
  if (!loaded) load()

  const sorted = computed(() => [...state.alarms].sort(sortByTime))

  return {
    alarms: sorted,

    get(id: number): Alarm | undefined {
      return state.alarms.find((a) => a.id === id)
    },

    add(draft: AlarmDraft): Alarm {
      const alarm = sanitize({ ...draft, id: Math.max(0, ...state.alarms.map((a) => a.id)) + 1 })!
      state.alarms.push(alarm)
      persist()
      return alarm
    },

    update(id: number, draft: AlarmDraft) {
      const i = state.alarms.findIndex((a) => a.id === id)
      if (i === -1) return
      state.alarms[i] = sanitize({ ...draft, id })!
      persist()
    },

    setEnabled(id: number, enabled: boolean) {
      const a = state.alarms.find((x) => x.id === id)
      if (!a || a.enabled === enabled) return
      a.enabled = enabled
      persist()
    },

    remove(id: number) {
      state.alarms = state.alarms.filter((a) => a.id !== id)
      persist()
    },

    /** Одноразовый будильник отзвонил: выключаем его, чтобы он не зазвонил снова завтра */
    finishOneShots(ids: number[]) {
      let changed = false
      for (const a of state.alarms) {
        if (ids.includes(a.id) && a.days.length === 0 && a.enabled) {
          a.enabled = false
          changed = true
        }
      }
      if (changed) persist()
    },
  }
}

/** Список без реактивной обёртки: для планировщика и сторожа в браузере */
export const rawAlarms = () => state.alarms
