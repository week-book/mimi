import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Alarm } from '~/types'
import { FakeAudioContext, installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'

// Подмена Capacitor и плагина MimiAlarm. Объект в vi.hoisted переживает vi.resetModules().
const cap = vi.hoisted(() => ({
  isNative: false,
  platform: 'web',
  plugin: {
    sync: vi.fn(),
    dismiss: vi.fn(),
    snooze: vi.fn(),
    getRinging: vi.fn(),
    leaveApp: vi.fn(),
    consumeFired: vi.fn(),
    addListener: vi.fn(),
  },
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => cap.isNative,
    getPlatform: () => cap.platform,
  },
  registerPlugin: () => cap.plugin,
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), cancel: vi.fn(), schedule: vi.fn() },
}))

/**
 * Свежая копия модулей: состояние звонка (`ringing`, таймеры) обнуляется, тесты не влияют друг на друга.
 * useRinger, useAlarms и useAlarmMelody берутся из одного реестра модулей, то есть это те же экземпляры,
 * которые видит сам useRinger.
 */
async function fresh() {
  vi.resetModules()
  const { useRinger } = await import('~/composables/useRinger')
  const { useAlarms, newAlarmDraft } = await import('~/composables/useAlarms')
  const { useAlarmMelody } = await import('~/composables/useAlarmMelody')
  return { ringer: useRinger(), alarms: useAlarms(), melody: useAlarmMelody(), newAlarmDraft }
}

let ls: FakeStorage
const min = (n: number) => vi.advanceTimersByTime(n * 60_000)

beforeEach(() => {
  vi.useFakeTimers()
  installFakeAudio()
  ls = installFakeStorage()
  cap.isNative = false
  cap.platform = 'web'
  cap.plugin.sync.mockReset().mockResolvedValue({ count: 0 })
  cap.plugin.dismiss.mockReset().mockResolvedValue(undefined)
  cap.plugin.snooze.mockReset().mockResolvedValue(undefined)
  cap.plugin.leaveApp.mockReset().mockResolvedValue(undefined)
  cap.plugin.getRinging.mockReset().mockResolvedValue({ ringing: true, openedByRing: false })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Будильник «в 07:30, откладывание на 5 минут». По умолчанию одноразовый (days = []) */
async function setup(over: Partial<Alarm> = {}) {
  const ctx = await fresh()
  const alarm = ctx.alarms.add({ ...ctx.newAlarmDraft(), days: [], snoozeMinutes: 5, label: 'Работа', ...over })
  return { ...ctx, alarm }
}

describe('useRinger: applyNative (Android сообщил статус)', () => {
  it('звонит: состояние заполняется, пропущенные поля берут значения по умолчанию', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 3 })
    expect(ringer.ringing.value).toEqual({
      alarmId: 3,
      label: '',
      hour: 0,
      minute: 0,
      snoozeMinutes: 10,
      gentle: false,
      source: 'native',
    })
  })

  it('звонит: все поля из нативного ответа', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 7, label: 'Работа', hour: 6, minute: 45, snoozeMinutes: 15 })
    expect(ringer.ringing.value).toMatchObject({ alarmId: 7, label: 'Работа', hour: 6, minute: 45, snoozeMinutes: 15, source: 'native' })
  })

  it('«больше не звонит» очищает нативный звонок', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 3 })
    ringer.applyNative({ ringing: false })
    expect(ringer.ringing.value).toBeNull()
  })

  it('звонок таймера экран будильника не трогает: ни открывает, ни закрывает', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, kind: 'timer', id: 2147483647, label: 'Таймер' })
    expect(ringer.ringing.value).toBeNull()
    ringer.applyNative({ ringing: true, id: 3 })
    ringer.applyNative({ ringing: false, kind: 'timer' }) // таймер замолчал, будильник звонит
    expect(ringer.ringing.value).toMatchObject({ alarmId: 3 })
  })

  it('«звонит» без id считается тишиной', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 3 })
    ringer.applyNative({ ringing: true })
    expect(ringer.ringing.value).toBeNull()
  })

  it('тишина от Android не обрывает звонок, который играет сама страница', async () => {
    const { ringer, alarm } = await setup()
    ringer.triggerWeb(alarm)
    ringer.applyNative({ ringing: false })
    expect(ringer.ringing.value?.source).toBe('web')
  })

  it('новый нативный звонок заменяет прежний', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 1 })
    ringer.applyNative({ ringing: true, id: 2 })
    expect(ringer.ringing.value?.alarmId).toBe(2)
  })

  it('состояние одно на всё приложение: второй useRinger() видит тот же звонок', async () => {
    const { ringer } = await fresh()
    const { useRinger } = await import('~/composables/useRinger')
    ringer.applyNative({ ringing: true, id: 1 })
    expect(useRinger().ringing).toBe(ringer.ringing)
  })
})

describe('useRinger: triggerWeb', () => {
  it('начинает звонить: состояние, мелодия по кругу', async () => {
    const { ringer, melody, alarm } = await setup({ gentleWake: true })
    expect(melody.playing.value).toBe(false)
    ringer.triggerWeb(alarm)
    expect(ringer.ringing.value).toEqual({
      alarmId: alarm.id,
      label: 'Работа',
      hour: 7,
      minute: 30,
      snoozeMinutes: 5,
      gentle: true,
      source: 'web',
    })
    expect(melody.playing.value).toBe(true)
    expect(FakeAudioContext.instances).toHaveLength(1)
  })

  it('не звонит второй раз поверх первого', async () => {
    const { ringer, alarms, newAlarmDraft, alarm } = await setup()
    const other = alarms.add({ ...newAlarmDraft(), hour: 8, label: 'Другой', days: [] })
    ringer.triggerWeb(alarm)
    const oscillators = FakeAudioContext.instances[0]!.oscillators.length

    ringer.triggerWeb(other)
    expect(ringer.ringing.value?.alarmId).toBe(alarm.id)
    expect(FakeAudioContext.instances[0]!.oscillators.length).toBe(oscillators) // мелодию заново не запускали
    expect(alarms.get(other.id)!.enabled).toBe(true) // и одноразовый «чужой» не выключили
  })

  it('одноразовый будильник выключается', async () => {
    const { ringer, alarms, alarm } = await setup()
    expect(alarms.get(alarm.id)!.enabled).toBe(true)
    ringer.triggerWeb(alarm)
    expect(alarms.get(alarm.id)!.enabled).toBe(false)
    expect(JSON.parse(ls.peek('mimi:alarms:v1')!).alarms[0].enabled).toBe(false)
  })

  it('будильник по дням остаётся включённым', async () => {
    const { ringer, alarms, alarm } = await setup({ days: [1, 2, 3] })
    ringer.triggerWeb(alarm)
    expect(alarms.get(alarm.id)!.enabled).toBe(true)
  })

  it('после откладывания (afterSnooze) одноразовый повторно не трогаем', async () => {
    const { ringer, alarms, alarm } = await setup()
    ringer.triggerWeb(alarm, true)
    expect(alarms.get(alarm.id)!.enabled).toBe(true)
  })

  it('сам замолкает через 10 минут', async () => {
    const { ringer, melody, alarm } = await setup()
    ringer.triggerWeb(alarm)
    min(10)
    expect(ringer.ringing.value).toBeNull()
    expect(melody.playing.value).toBe(false)
  })

  it('за миллисекунду до десяти минут ещё звонит', async () => {
    const { ringer, melody, alarm } = await setup()
    ringer.triggerWeb(alarm)
    vi.advanceTimersByTime(10 * 60_000 - 1)
    expect(ringer.ringing.value).not.toBeNull()
    expect(melody.playing.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(ringer.ringing.value).toBeNull()
  })

  it('десять минут отсчитываются от начала звонка, а не копятся от прошлого', async () => {
    const { ringer, alarms, newAlarmDraft, alarm } = await setup()
    ringer.triggerWeb(alarm)
    min(9)
    await ringer.dismiss()
    const next = alarms.add({ ...newAlarmDraft(), days: [], hour: 8 })
    ringer.triggerWeb(next)
    min(9) // у старого звонка уже «вышло» бы 18 минут
    expect(ringer.ringing.value?.alarmId).toBe(next.id)
    min(1)
    expect(ringer.ringing.value).toBeNull()
  })

  it('мелодия бесконечная: за 10 минут AudioContext остаётся один', async () => {
    const { ringer, alarm } = await setup()
    ringer.triggerWeb(alarm)
    min(9)
    expect(FakeAudioContext.instances).toHaveLength(1)
  })
})

describe('useRinger: dismiss и snooze в браузере', () => {
  it('dismiss: звонок и мелодия остановлены', async () => {
    const { ringer, melody, alarm } = await setup()
    ringer.triggerWeb(alarm)
    await ringer.dismiss()
    expect(ringer.ringing.value).toBeNull()
    expect(melody.playing.value).toBe(false)
    expect(cap.plugin.dismiss).not.toHaveBeenCalled()
  })

  it('после dismiss таймер «замолкания» уже не нужен и ничего не включает', async () => {
    const { ringer, alarm } = await setup()
    ringer.triggerWeb(alarm)
    await ringer.dismiss()
    min(30)
    expect(ringer.ringing.value).toBeNull()
  })

  it('dismiss и snooze, когда ничего не звонит, ничего не делают', async () => {
    const { ringer } = await fresh()
    await expect(ringer.dismiss()).resolves.toBeUndefined()
    await expect(ringer.snooze()).resolves.toBeUndefined()
    expect(cap.plugin.dismiss).not.toHaveBeenCalled()
    expect(cap.plugin.snooze).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('snooze: звонок замолкает сразу', async () => {
    const { ringer, melody, alarm } = await setup()
    ringer.triggerWeb(alarm)
    await ringer.snooze()
    expect(ringer.ringing.value).toBeNull()
    expect(melody.playing.value).toBe(false)
  })

  it('snooze: повторный звонок ровно через N минут', async () => {
    const { ringer, melody, alarm } = await setup({ snoozeMinutes: 5 })
    ringer.triggerWeb(alarm)
    await ringer.snooze()
    vi.advanceTimersByTime(5 * 60_000 - 1)
    expect(ringer.ringing.value).toBeNull()
    vi.advanceTimersByTime(1)
    expect(ringer.ringing.value).toEqual({
      alarmId: alarm.id,
      label: 'Работа',
      hour: 7,
      minute: 30,
      snoozeMinutes: 5,
      gentle: alarm.gentleWake,
      source: 'web',
    })
    expect(melody.playing.value).toBe(true)
  })

  it.each([5, 10, 15] as const)('snooze на %s минут', async (n) => {
    const { ringer, alarm } = await setup({ snoozeMinutes: n })
    ringer.triggerWeb(alarm)
    await ringer.snooze()
    min(n - 1)
    expect(ringer.ringing.value).toBeNull()
    min(1)
    expect(ringer.ringing.value).not.toBeNull()
  })

  it('повторный звонок после откладывания не включает выключенный одноразовый будильник заново', async () => {
    const { ringer, alarms, alarm } = await setup()
    ringer.triggerWeb(alarm)
    expect(alarms.get(alarm.id)!.enabled).toBe(false)
    await ringer.snooze()
    min(5)
    expect(ringer.ringing.value).not.toBeNull()
    expect(alarms.get(alarm.id)!.enabled).toBe(false)
  })

  it('сценарий: отзвонил → отложили → снова отзвонил → выключили', async () => {
    const { ringer, melody, alarms, alarm } = await setup({ snoozeMinutes: 10 })

    ringer.triggerWeb(alarm)
    expect(ringer.ringing.value).not.toBeNull()
    expect(alarms.get(alarm.id)!.enabled).toBe(false) // одноразовый отзвонил

    await ringer.snooze()
    expect(ringer.ringing.value).toBeNull()

    min(10)
    expect(ringer.ringing.value?.alarmId).toBe(alarm.id) // снова звонит
    expect(melody.playing.value).toBe(true)

    await ringer.dismiss()
    expect(ringer.ringing.value).toBeNull()
    expect(melody.playing.value).toBe(false)

    min(120) // больше ничего не звонит
    expect(ringer.ringing.value).toBeNull()
    expect(alarms.get(alarm.id)!.enabled).toBe(false)
  })

  it('можно откладывать несколько раз подряд', async () => {
    const { ringer, alarm } = await setup({ snoozeMinutes: 5 })
    ringer.triggerWeb(alarm)
    for (let i = 0; i < 3; i++) {
      await ringer.snooze()
      expect(ringer.ringing.value).toBeNull()
      min(5)
      expect(ringer.ringing.value?.alarmId).toBe(alarm.id)
    }
  })

  it('повторный звонок после откладывания тоже замолкает сам через 10 минут', async () => {
    const { ringer, alarm } = await setup({ snoozeMinutes: 5 })
    ringer.triggerWeb(alarm)
    await ringer.snooze()
    min(5)
    expect(ringer.ringing.value).not.toBeNull()
    min(10)
    expect(ringer.ringing.value).toBeNull()
  })

  it('новый звонок отменяет ожидающее откладывание', async () => {
    const { ringer, alarms, newAlarmDraft, alarm } = await setup({ snoozeMinutes: 5 })
    ringer.triggerWeb(alarm)
    await ringer.snooze() // отложенный повтор ждёт 5 минут

    const other = alarms.add({ ...newAlarmDraft(), days: [], hour: 8, label: 'Другой' })
    ringer.triggerWeb(other) // пока ждали, зазвонил другой будильник
    expect(ringer.ringing.value?.alarmId).toBe(other.id)
    await ringer.dismiss()

    // Отложенный повтор первого не должен появиться. Проверяем ровно в момент, когда он сработал бы:
    // за 30 минут одним махом он успел бы и зазвонить, и сам замолчать (лимит 10 минут), и тест бы это пропустил.
    vi.advanceTimersByTime(5 * 60_000 - 1)
    expect(ringer.ringing.value).toBeNull()
    vi.advanceTimersByTime(1)
    expect(ringer.ringing.value).toBeNull()
    vi.advanceTimersByTime(60_000)
    expect(ringer.ringing.value).toBeNull()
  })

  it('отложенный повтор не перебивает звонок другого будильника', async () => {
    const { ringer, alarms, newAlarmDraft, alarm } = await setup({ snoozeMinutes: 5 })
    ringer.triggerWeb(alarm)
    await ringer.snooze()
    const other = alarms.add({ ...newAlarmDraft(), days: [], hour: 8, label: 'Другой' })
    ringer.triggerWeb(other)
    min(5)
    expect(ringer.ringing.value?.alarmId).toBe(other.id)
  })
})

describe('useRinger: native-режим', () => {
  it('dismiss вызывает MimiAlarm.dismiss и очищает состояние, не дожидаясь, пока Android выключит звук', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4, snoozeMinutes: 10 })
    cap.plugin.dismiss.mockReturnValue(new Promise(() => {})) // Android не отвечает
    void ringer.dismiss()
    await vi.advanceTimersByTimeAsync(0)
    expect(ringer.ringing.value).toBeNull()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
    expect(cap.plugin.snooze).not.toHaveBeenCalled()
  })

  it('snooze вызывает MimiAlarm.snooze и сразу очищает состояние', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4, snoozeMinutes: 10 })
    cap.plugin.snooze.mockReturnValue(new Promise(() => {}))
    void ringer.snooze()
    await vi.advanceTimersByTimeAsync(0)
    expect(ringer.ringing.value).toBeNull()
    expect(cap.plugin.snooze).toHaveBeenCalledTimes(1)
    expect(cap.plugin.dismiss).not.toHaveBeenCalled()
  })

  it('в native-режиме страница сама не заводит повторный звонок и не трогает мелодию', async () => {
    const { ringer, melody } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    await ringer.snooze()
    min(30)
    expect(ringer.ringing.value).toBeNull()
    expect(melody.playing.value).toBe(false)
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('ошибка Android при dismiss: не падаем, пишем в консоль, экран всё равно закрыт', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    cap.plugin.dismiss.mockRejectedValue(new Error('сервис недоступен'))
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    await expect(ringer.dismiss()).resolves.toBeUndefined()
    expect(ringer.ringing.value).toBeNull()
    expect(err).toHaveBeenCalledTimes(1)
  })

  it('ошибка Android при snooze: не падаем, пишем в консоль, экран всё равно закрыт', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    cap.plugin.snooze.mockRejectedValue(new Error('сервис недоступен'))
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    await expect(ringer.snooze()).resolves.toBeUndefined()
    expect(ringer.ringing.value).toBeNull()
    expect(err).toHaveBeenCalledTimes(1)
  })

  it('applyNative включает и выключает состояние по очереди', async () => {
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 1 })
    expect(ringer.ringing.value?.source).toBe('native')
    ringer.applyNative({ ringing: false })
    expect(ringer.ringing.value).toBeNull()
    ringer.applyNative({ ringing: true, id: 2 })
    expect(ringer.ringing.value?.alarmId).toBe(2)
  })
})

describe('useRinger: прощальный кадр и сворачивание (Спринт 22)', () => {
  it('приложение открыл звонок: «Выключить» ставит прощальный кадр, звонок очищен, Android выключен', async () => {
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, openedByRing: true })
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4, snoozeMinutes: 10 })
    await ringer.dismiss()
    expect(ringer.farewell.value).toEqual({ kind: 'dismiss', snoozeMinutes: 10 })
    expect(ringer.ringing.value).toBeNull()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled() // сворачиваем только после кадра
  })

  it('приложение открыл звонок: «Отложить» тоже даёт прощальный кадр', async () => {
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, openedByRing: true })
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4, snoozeMinutes: 5 })
    await ringer.snooze()
    expect(ringer.farewell.value).toEqual({ kind: 'snooze', snoozeMinutes: 5 })
    expect(cap.plugin.snooze).toHaveBeenCalledTimes(1)
  })

  it('человек был в приложении сам: кадра и сворачивания нет', async () => {
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, openedByRing: false })
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    await ringer.dismiss()
    expect(ringer.farewell.value).toBeNull()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
  })

  it('Android не ответил на вопрос: безопаснее оставить приложение открытым', async () => {
    cap.plugin.getRinging.mockRejectedValue(new Error('нет связи'))
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    await ringer.dismiss()
    expect(ringer.farewell.value).toBeNull()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
  })

  it('звонок в браузере: Android не спрашиваем, кадра нет', async () => {
    const { ringer, alarm } = await setup()
    ringer.triggerWeb({ ...alarm, snoozeMinutes: 5 })
    await ringer.dismiss()
    expect(cap.plugin.getRinging).not.toHaveBeenCalled()
    expect(ringer.farewell.value).toBeNull()
  })

  it('звонок кончился сам, пока спрашивали Android: ничего не выключаем второй раз', async () => {
    let answer: (v: { ringing: boolean; openedByRing: boolean }) => void = () => {}
    cap.plugin.getRinging.mockReturnValue(new Promise((res) => (answer = res)))
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    const p = ringer.dismiss()
    ringer.applyNative({ ringing: false })
    answer({ ringing: false, openedByRing: true })
    await p
    expect(cap.plugin.dismiss).not.toHaveBeenCalled()
    expect(ringer.farewell.value).toBeNull()
  })

  it('finishFarewell: убирает кадр и просит Android свернуть приложение один раз', async () => {
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, openedByRing: true })
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    await ringer.dismiss()
    await ringer.finishFarewell()
    await ringer.finishFarewell()
    expect(ringer.farewell.value).toBeNull()
    expect(cap.plugin.leaveApp).toHaveBeenCalledTimes(1)
  })

  it('finishFarewell без кадра ничего не делает', async () => {
    const { ringer } = await fresh()
    await ringer.finishFarewell()
    expect(cap.plugin.leaveApp).not.toHaveBeenCalled()
  })

  it('ошибка Android при сворачивании: не падаем, пишем в консоль', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, openedByRing: true })
    cap.plugin.leaveApp.mockRejectedValue(new Error('нет активности'))
    const { ringer } = await fresh()
    ringer.applyNative({ ringing: true, id: 4 })
    await ringer.dismiss()
    await expect(ringer.finishFarewell()).resolves.toBeUndefined()
    expect(err).toHaveBeenCalledTimes(1)
  })
})
