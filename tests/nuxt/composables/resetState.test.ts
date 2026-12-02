import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'
import { newAlarmDraft, rawAlarms, resetAlarms, useAlarms } from '~/composables/useAlarms'
import { resetSettings, useSettings } from '~/composables/useSettings'
import { resetSleep, useSleep } from '~/composables/useSleep'

// Функции сброса нужны тестам, которые не хотят каждый раз делать vi.resetModules() и динамический import:
// модульное состояние (`state`, `loaded`) возвращается к исходному, хранилище читается заново.
// Здесь модули импортированы один раз, обычным import: так и проверяем, что сброс достаточен.

let ls: FakeStorage

beforeEach(() => {
  ls = installFakeStorage()
  resetAlarms()
  resetSettings()
  resetSleep()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('resetAlarms', () => {
  it('убирает будильники из памяти, хранилище не трогает', () => {
    useAlarms().add(newAlarmDraft())
    expect(rawAlarms()).toHaveLength(1)
    resetAlarms()
    expect(rawAlarms()).toEqual([])
    expect(ls.peek('mimi:alarms:v1')).not.toBeNull()
  })

  it('следующий useAlarms() читает хранилище заново', () => {
    useAlarms().add({ ...newAlarmDraft(), label: 'Раньше' })
    resetAlarms()
    expect(useAlarms().alarms.value.map((a) => a.label)).toEqual(['Раньше'])
  })

  it('без сброса хранилище читается один раз: правка в обход useAlarms не видна', () => {
    useAlarms()
    ls.seed('mimi:alarms:v1', { alarms: [{ id: 1, hour: 6, minute: 0 }] })
    expect(useAlarms().alarms.value).toEqual([])
    resetAlarms()
    expect(useAlarms().alarms.value.map((a) => a.hour)).toEqual([6])
  })

  it('тесты не влияют друг на друга: первый добавляет', () => {
    useAlarms().add(newAlarmDraft())
    expect(useAlarms().alarms.value).toHaveLength(1)
    ls.clear()
  })

  it('тесты не влияют друг на друга: второй видит пустой список', () => {
    expect(useAlarms().alarms.value).toEqual([])
  })

  it('id снова начинаются с 1', () => {
    useAlarms().add(newAlarmDraft())
    useAlarms().add(newAlarmDraft())
    ls.clear()
    resetAlarms()
    expect(useAlarms().add(newAlarmDraft()).id).toBe(1)
  })
})

describe('resetSettings', () => {
  it('возвращает значения по умолчанию', () => {
    const { settings, setDuration, setAmbient, setMusicVolume, setBreathCueStyle, setBreath } = useSettings()
    setDuration(30)
    setAmbient(false)
    setMusicVolume(0.1)
    setBreathCueStyle('pulses')
    setBreath({ preset: 'custom', inhale: 9, hold: 3, exhale: 11 })
    ls.clear()
    resetSettings()
    expect(JSON.parse(JSON.stringify(settings))).toEqual({
      durationMinutes: 5,
      breath: { preset: '4-4', inhale: 4, hold: 0, exhale: 4 },
      breathCueStyle: 'tone',
      ambientOn: true,
      musicVolume: 0.5,
    })
  })

  it('это тот же объект: экраны, уже взявшие settings, видят сброс', () => {
    const { settings, setDuration } = useSettings()
    setDuration(45)
    ls.clear()
    resetSettings()
    expect(useSettings().settings).toBe(settings)
    expect(settings.durationMinutes).toBe(5)
  })

  it('следующий useSettings() читает хранилище заново', () => {
    useSettings().setDuration(25)
    resetSettings()
    expect(useSettings().settings.durationMinutes).toBe(25)
  })

  it('новые изменения после сброса не портят значения по умолчанию', () => {
    useSettings().setBreath({ preset: 'custom', inhale: 9, hold: 3, exhale: 11 })
    ls.clear()
    resetSettings()
    useSettings().settings.breath.inhale = 15
    ls.clear()
    resetSettings()
    expect(useSettings().settings.breath).toEqual({ preset: '4-4', inhale: 4, hold: 0, exhale: 4 })
  })
})

describe('resetSleep', () => {
  it('возвращает значения из макета', () => {
    const { sleep, update } = useSleep()
    update({ bedHour: 1, bedMinute: 5, wakeHour: 9, wakeMinute: 45, reminderOn: false, leadMinutes: 60 })
    ls.clear()
    resetSleep()
    expect({ ...sleep }).toEqual({
      bedHour: 22,
      bedMinute: 30,
      wakeHour: 7,
      wakeMinute: 30,
      reminderOn: true,
      leadMinutes: 30,
    })
  })

  it('следующий useSleep() читает хранилище заново', () => {
    useSleep().update({ bedHour: 23 })
    resetSleep()
    expect(useSleep().sleep.bedHour).toBe(23)
  })

  it('тот же объект: уже взятые ссылки видят сброс', () => {
    const { sleep, update } = useSleep()
    update({ reminderOn: false })
    ls.clear()
    resetSleep()
    expect(useSleep().sleep).toBe(sleep)
    expect(sleep.reminderOn).toBe(true)
  })
})
