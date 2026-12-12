import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'
import { resetCountdown, useCountdown } from '~/composables/useCountdown'
import { startCountdownRuntime, stopCountdownRuntime } from '~/composables/useCountdownRuntime'
import { COUNTDOWN_WEB_RING_MS } from '~/utils/countdown'

// Таймер (Спринт 27): все переходы состояний на перемотанных часах, восстановление после перезапуска, один звонок на один таймер.

const cap = vi.hoisted(() => ({
  native: false,
  plugin: {
    setTimer: vi.fn(),
    cancelTimer: vi.fn(),
    dismiss: vi.fn(),
    getRinging: vi.fn(),
    leaveApp: vi.fn(),
    addListener: vi.fn(),
  },
}))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => cap.native, getPlatform: () => (cap.native ? 'android' : 'web') },
  registerPlugin: () => cap.plugin,
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), cancel: vi.fn(), schedule: vi.fn() },
}))

const router = () => {
  const route = { path: '/timer' }
  return {
    route,
    router: {
      currentRoute: { value: route },
      replace: vi.fn(async (to: string) => {
        route.path = to
      }),
    },
  }
}

let ls: FakeStorage
const START = new Date(2026, 2, 10, 7, 42, 0)
const flush = () => vi.advanceTimersByTimeAsync(0)
const saved = () => JSON.parse(ls.peek('mimi:timer:v1') ?? 'null')
const vibrate = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
  installFakeAudio()
  ls = installFakeStorage()
  vi.stubGlobal('navigator', { ...navigator, vibrate })
  vibrate.mockReset()
  cap.native = false
  for (const fn of Object.values(cap.plugin)) fn.mockReset()
  cap.plugin.setTimer.mockResolvedValue(undefined)
  cap.plugin.cancelTimer.mockResolvedValue(undefined)
  cap.plugin.dismiss.mockResolvedValue(undefined)
  cap.plugin.leaveApp.mockResolvedValue(undefined)
  cap.plugin.getRinging.mockResolvedValue({ ringing: false })
  cap.plugin.addListener.mockResolvedValue({ remove: vi.fn() })
  useAlarmMelody().stop() // мелодия общая на всё приложение и живёт между тестами
  stopCountdownRuntime()
  resetCountdown()
})

afterEach(() => {
  useAlarmMelody().stop()
  stopCountdownRuntime()
  resetCountdown()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Таймер с запущенным сторожем: как в приложении */
function app(path = '/timer') {
  const r = router()
  r.route.path = path
  startCountdownRuntime(r.router as never)
  return { countdown: useCountdown(), ...r }
}

describe('переходы: выбран → идёт → пауза → идёт → закончился', () => {
  it('выбран: ничего не отсчитывается, срок по умолчанию 5 минут', () => {
    const { countdown } = app()
    expect(countdown.status.value).toBe('idle')
    expect(countdown.selected.value).toBe(300)
    expect(countdown.remaining()).toBe(0)
  })

  it('старт: идёт, остаток убывает вместе с часами', async () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    expect(countdown.status.value).toBe('running')
    expect(countdown.remaining()).toBe(600_000)
    await vi.advanceTimersByTimeAsync(272_000)
    expect(countdown.remaining()).toBe(328_000)
    expect(countdown.progress()).toBeCloseTo(328 / 600)
  })

  it('пауза: часы идут, остаток стоит; продолжить: отсчёт с того же места', async () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    await vi.advanceTimersByTimeAsync(100_000)
    countdown.pause()
    expect(countdown.status.value).toBe('paused')
    await vi.advanceTimersByTimeAsync(3_600_000)
    expect(countdown.remaining()).toBe(500_000)
    expect(countdown.status.value).toBe('paused') // за час паузы ничего не закончилось
    countdown.resume()
    expect(countdown.status.value).toBe('running')
    await vi.advanceTimersByTimeAsync(499_000)
    expect(countdown.status.value).toBe('running')
    await vi.advanceTimersByTimeAsync(1_100)
    expect(countdown.status.value).toBe('finished')
  })

  it('время вышло: «закончился» ровно в конечный момент, не раньше', async () => {
    const { countdown } = app()
    countdown.selected.value = 60
    countdown.start()
    await vi.advanceTimersByTimeAsync(59_000)
    expect(countdown.status.value).toBe('running')
    await vi.advanceTimersByTimeAsync(1_100)
    expect(countdown.status.value).toBe('finished')
    expect(countdown.remaining()).toBe(0)
  })

  it('«Сбросить»: на любом этапе возвращает к выбору, срок на барабанах остаётся', async () => {
    const { countdown } = app()
    countdown.selected.value = 90
    countdown.start()
    await vi.advanceTimersByTimeAsync(10_000)
    countdown.reset()
    expect(countdown.status.value).toBe('idle')
    expect(countdown.selected.value).toBe(90)

    countdown.start()
    countdown.pause()
    countdown.reset()
    expect(countdown.status.value).toBe('idle')
  })

  it('срок можно менять только до старта: идущий таймер не трогает', async () => {
    const { countdown } = app()
    countdown.selected.value = 120
    countdown.start()
    countdown.selected.value = 30
    expect(countdown.remaining()).toBe(120_000)
    expect(countdown.selected.value).toBe(30) // барабаны запомнили, отсчёт прежний
  })

  it('второй «Старт» на идущем таймере его не перезапускает', async () => {
    const { countdown } = app()
    countdown.selected.value = 100
    countdown.start()
    await vi.advanceTimersByTimeAsync(40_000)
    countdown.start()
    expect(countdown.remaining()).toBe(60_000)
  })

  it('пауза и «Продолжить» вне своих состояний ничего не ломают', () => {
    const { countdown } = app()
    countdown.pause()
    countdown.resume()
    expect(countdown.status.value).toBe('idle')
  })

  it('пауза, застав конец отсчёта, закончила его (интервал мог притормозить)', async () => {
    const { countdown } = app()
    countdown.selected.value = 10
    countdown.start()
    vi.setSystemTime(Date.now() + 10_500) // часы ушли вперёд, а страница ещё спала
    countdown.pause()
    expect(countdown.status.value).toBe('finished')
  })
})

describe('экран звонка и возврат', () => {
  it('когда время вышло, открывается экран звонка таймера', async () => {
    const { countdown, router: r } = app('/calm')
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await flush()
    expect(r.replace).toHaveBeenCalledWith('/timer-ring')
    expect(r.replace).toHaveBeenCalledTimes(1)
  })

  it('экран звонка будильника не закрываем: к таймеру вернёмся позже', async () => {
    const { countdown, router: r } = app('/ring')
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await flush()
    expect(r.replace).not.toHaveBeenCalled()
    expect(countdown.status.value).toBe('finished')
  })

  it('«Готово»: звонок закрыт, таймер снова «выбран», уходим с экрана звонка', async () => {
    const { countdown, router: r } = app('/timer')
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await flush()
    await countdown.answerRing(false)
    await flush()
    expect(countdown.status.value).toBe('idle')
    expect(r.currentRoute.value.path).toBe('/timer')
  })

  it('«Ещё раз»: тот же срок с этого момента', async () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    await vi.advanceTimersByTimeAsync(600_100)
    await flush()
    await vi.advanceTimersByTimeAsync(30_000) // звонит уже полминуты
    await countdown.answerRing(true)
    expect(countdown.status.value).toBe('running')
    expect(countdown.remaining()).toBe(600_000)
  })

  it('ответ без звонка ничего не делает', async () => {
    const { countdown } = app()
    expect(await countdown.answerRing(true)).toBe(false)
    expect(countdown.status.value).toBe('idle')
  })

  it('приложение вернулось на экран: время, что вышло пока оно спало, замечено сразу', async () => {
    const { countdown } = app()
    countdown.selected.value = 60
    countdown.start()
    vi.setSystemTime(Date.now() + 61_000) // WebView спал, таймеры страницы не сработали
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(countdown.status.value).toBe('finished')
  })
})

describe('хранение и перезапуск', () => {
  it('в хранилище лежит конечный момент, а не остаток', () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    expect(saved()).toEqual({
      seconds: 600,
      state: { status: 'running', totalMs: 600_000, endAt: Date.now() + 600_000 },
    })
  })

  it('перезапуск, пока таймер идёт: он продолжает отсчёт', async () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    await vi.advanceTimersByTimeAsync(100_000)
    stopCountdownRuntime()
    resetCountdown() // приложение закрыли: память пуста, хранилище осталось
    await vi.advanceTimersByTimeAsync(60_000) // приложения нет минуту
    const again = app().countdown
    expect(again.status.value).toBe('running')
    expect(again.remaining()).toBe(440_000)
    await vi.advanceTimersByTimeAsync(440_100)
    expect(again.status.value).toBe('finished')
  })

  it('перезапуск на паузе: остаток тот же сколько бы ни прошло', async () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    await vi.advanceTimersByTimeAsync(100_000)
    countdown.pause()
    stopCountdownRuntime()
    resetCountdown()
    await vi.advanceTimersByTimeAsync(86_400_000)
    const again = app().countdown
    expect(again.status.value).toBe('paused')
    expect(again.remaining()).toBe(500_000)
  })

  it('время вышло, пока приложения не было: «закончился», но задним числом не звоним', async () => {
    const { countdown } = app()
    countdown.selected.value = 60
    countdown.start()
    stopCountdownRuntime()
    resetCountdown()
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    const r = router()
    r.route.path = '/'
    startCountdownRuntime(r.router as never)
    expect(useCountdown().status.value).toBe('finished')
    expect(useAlarmMelody().playing.value).toBe(false)
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('«выбран» и срок на барабанах тоже переживают перезапуск', () => {
    const { countdown } = app()
    countdown.selected.value = 1500
    stopCountdownRuntime()
    resetCountdown()
    expect(useCountdown().selected.value).toBe(1500)
    expect(useCountdown().status.value).toBe('idle')
  })

  it('мусор в хранилище: приложение стартует с «выбран» и пятью минутами', () => {
    ls.seed('mimi:timer:v1', { seconds: 'много', state: { status: 'running', endAt: 'скоро' } })
    expect(useCountdown().status.value).toBe('idle')
    expect(useCountdown().selected.value).toBe(300)
    resetCountdown()
    ls.failGet = true
    expect(useCountdown().status.value).toBe('idle')
  })

  it('хранилище недоступно: таймер всё равно работает', async () => {
    ls.failSet = true
    const { countdown } = app()
    countdown.selected.value = 10
    countdown.start()
    await vi.advanceTimersByTimeAsync(10_100)
    expect(countdown.status.value).toBe('finished')
  })
})

describe('один звонок на один таймер (браузер)', () => {
  it('когда время вышло, мелодия запускается один раз, как бы часто ни проверяли часы', async () => {
    const { countdown } = app()
    const melody = useAlarmMelody()
    countdown.selected.value = 5
    countdown.start()
    expect(melody.playing.value).toBe(false)
    await vi.advanceTimersByTimeAsync(5_100)
    expect(melody.playing.value).toBe(true)
    expect(vibrate).toHaveBeenCalledTimes(1)

    for (let i = 0; i < 5; i++) countdown.check(Date.now() + i * 1000)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(melody.playing.value).toBe(true)
    expect(vibrate).toHaveBeenCalledTimes(1) // звонок заново не запускали
  })

  it('«Готово» заглушает мелодию и вибрацию', async () => {
    const { countdown } = app()
    const melody = useAlarmMelody()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await countdown.answerRing(false)
    expect(melody.playing.value).toBe(false)
    expect(vibrate).toHaveBeenLastCalledWith(0)
  })

  it('«Ещё раз» заглушает звонок и ставит новый таймер, второй звонок будет в свой срок', async () => {
    const { countdown } = app()
    const melody = useAlarmMelody()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await countdown.answerRing(true)
    expect(melody.playing.value).toBe(false)
    await vi.advanceTimersByTimeAsync(5_100)
    expect(melody.playing.value).toBe(true)
    expect(countdown.status.value).toBe('finished')
  })

  it('«Сбросить» на экране «Время вышло» тоже выключает звонок', async () => {
    const { countdown } = app()
    const melody = useAlarmMelody()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    countdown.reset()
    expect(melody.playing.value).toBe(false)
  })

  it('никто не ответил: звонок замолкает сам через 10 минут, экран остаётся', async () => {
    const { countdown } = app()
    const melody = useAlarmMelody()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await vi.advanceTimersByTimeAsync(COUNTDOWN_WEB_RING_MS)
    expect(melody.playing.value).toBe(false)
    expect(countdown.status.value).toBe('finished')
  })

  it('без звука на паузе: пока таймер стоит, мелодии нет', async () => {
    const { countdown } = app()
    const melody = useAlarmMelody()
    countdown.selected.value = 30
    countdown.start()
    countdown.pause()
    await vi.advanceTimersByTimeAsync(3_600_000)
    expect(melody.playing.value).toBe(false)
  })
})

describe('Android', () => {
  beforeEach(() => {
    cap.native = true
  })

  it('старт ставит системный будильник на конечный момент, пауза и сброс снимают', async () => {
    const { countdown } = app()
    await flush()
    cap.plugin.cancelTimer.mockClear() // при запуске приложение уже один раз привело расписание в порядок
    countdown.selected.value = 600
    countdown.start()
    await flush()
    expect(cap.plugin.setTimer).toHaveBeenLastCalledWith({ endAt: Date.now() + 600_000, seconds: 600 })
    cap.plugin.cancelTimer.mockClear()
    await vi.advanceTimersByTimeAsync(100_000)
    countdown.pause()
    await flush()
    expect(cap.plugin.cancelTimer).toHaveBeenCalledTimes(1)

    countdown.resume()
    await flush()
    expect(cap.plugin.setTimer).toHaveBeenLastCalledWith({ endAt: Date.now() + 500_000, seconds: 600 })
    countdown.reset()
    await flush()
    expect(cap.plugin.cancelTimer).toHaveBeenCalledTimes(2)
  })

  it('звонит Android, а не страница: мелодии нет, экран звонка открывается', async () => {
    const { countdown, router: r } = app('/')
    const melody = useAlarmMelody()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await flush()
    expect(melody.playing.value).toBe(false)
    expect(vibrate).not.toHaveBeenCalled()
    expect(r.replace).toHaveBeenCalledWith('/timer-ring')
  })

  it('«Готово» выключает звонок в Android; если звонок открыл приложение, оно сворачивается', async () => {
    const { countdown } = app()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    countdown.applyNativeRing({ ringing: true })
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, kind: 'timer', openedByRing: true })
    expect(await countdown.answerRing(false)).toBe(true)
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
    expect(countdown.status.value).toBe('idle')
    expect(countdown.nativeRinging.value).toBe(false)
  })

  it('человек был в приложении сам: звонок выключен, приложение не сворачивается', async () => {
    const { countdown } = app()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    countdown.applyNativeRing({ ringing: true })
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, kind: 'timer', openedByRing: false })
    expect(await countdown.answerRing(false)).toBe(false)
  })

  it('не смогли спросить Android: приложение остаётся открытым', async () => {
    const { countdown } = app()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    cap.plugin.getRinging.mockRejectedValue(new Error('нет связи'))
    expect(await countdown.answerRing(false)).toBe(false)
  })

  it('«Ещё раз» выключает звонок и ставит новый системный будильник', async () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    await vi.advanceTimersByTimeAsync(600_100)
    countdown.applyNativeRing({ ringing: true })
    await countdown.answerRing(true)
    await flush()
    expect(cap.plugin.dismiss).toHaveBeenCalledTimes(1)
    expect(cap.plugin.setTimer).toHaveBeenLastCalledWith({ endAt: Date.now() + 600_000, seconds: 600 })
  })

  it('звонок кончился сам (кнопка в уведомлении, 10 минут): «Время вышло» закрывается', async () => {
    const { countdown, router: r } = app()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    countdown.applyNativeRing({ ringing: true })
    await flush()
    countdown.applyNativeRing({ ringing: false })
    await flush()
    expect(countdown.status.value).toBe('idle')
    expect(r.currentRoute.value.path).toBe('/timer')
    expect(cap.plugin.dismiss).not.toHaveBeenCalled() // Android уже замолчал сам
  })

  it('звонок ещё не начался, а ответ про «не звонит» пришёл: экран не закрываем', async () => {
    // страница заметила конец отсчёта на миг раньше Android; «не звонит» тут про прошлый звонок
    const { countdown } = app()
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    countdown.applyNativeRing({ ringing: false })
    expect(countdown.status.value).toBe('finished')
  })

  it('перезапуск: таймер идёт, Android получает расписание заново', async () => {
    const { countdown } = app()
    countdown.selected.value = 600
    countdown.start()
    stopCountdownRuntime()
    resetCountdown()
    cap.plugin.setTimer.mockClear()
    await vi.advanceTimersByTimeAsync(60_000)
    app()
    await flush()
    expect(useCountdown().status.value).toBe('running')
    expect(cap.plugin.setTimer).toHaveBeenCalledWith({ endAt: expect.any(Number), seconds: 600 })
  })

  it('перезапуск после конца отсчёта: Android звонил и звонок уже закрыт, «Время вышло» не показываем', async () => {
    const { countdown } = app()
    countdown.selected.value = 60
    countdown.start()
    stopCountdownRuntime()
    resetCountdown()
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    app('/')
    await flush()
    expect(useCountdown().status.value).toBe('idle')
  })

  it('перезапуск, когда таймер звонит прямо сейчас (приложение открыл звонок): «Время вышло» остаётся', async () => {
    const { countdown } = app()
    countdown.selected.value = 60
    countdown.start()
    stopCountdownRuntime()
    resetCountdown()
    await vi.advanceTimersByTimeAsync(61_000)
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, kind: 'timer', openedByRing: true })
    const { router: r } = app('/')
    await flush()
    expect(useCountdown().status.value).toBe('finished')
    expect(useCountdown().nativeRinging.value).toBe(true)
    expect(r.replace).toHaveBeenCalledWith('/timer-ring')
  })

  it('звонок будильника не считается звонком таймера', async () => {
    const { countdown } = app()
    countdown.selected.value = 60
    countdown.start()
    stopCountdownRuntime()
    resetCountdown()
    await vi.advanceTimersByTimeAsync(61_000)
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, kind: 'alarm', id: 3 })
    app('/')
    await flush()
    expect(useCountdown().nativeRinging.value).toBe(false)
    expect(useCountdown().status.value).toBe('idle')
  })

  it('слушатель Android реагирует только на таймер', async () => {
    app()
    await flush()
    const listener = cap.plugin.addListener.mock.calls[0]![1] as (info: object) => void
    listener({ ringing: true, kind: 'alarm' })
    expect(useCountdown().nativeRinging.value).toBe(false)
    listener({ ringing: true, kind: 'timer' })
    expect(useCountdown().nativeRinging.value).toBe(true)
  })

  it('Android не отвечает: приложение стартует, ничего не падает', async () => {
    cap.plugin.getRinging.mockRejectedValue(new Error('нет связи'))
    cap.plugin.setTimer.mockRejectedValue(new Error('нет связи'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { countdown } = app()
    countdown.selected.value = 5
    countdown.start()
    await flush()
    expect(countdown.status.value).toBe('running')
    expect(err).toHaveBeenCalled()
    err.mockRestore()
  })
})

describe('сторож', () => {
  it('запускается один раз и снимается целиком', async () => {
    const first = app()
    const again = router()
    startCountdownRuntime(again.router as never) // второй запуск молчит
    first.countdown.selected.value = 5
    first.countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    await flush()
    expect(first.router.replace).toHaveBeenCalledTimes(1)
    expect(again.router.replace).not.toHaveBeenCalled()

    stopCountdownRuntime()
    resetCountdown()
    const quiet = router()
    const { countdown } = { countdown: useCountdown() }
    countdown.selected.value = 5
    countdown.start()
    await vi.advanceTimersByTimeAsync(5_100)
    expect(quiet.router.replace).not.toHaveBeenCalled()
  })
})
