import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Alarm } from '~/types'
import { installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage } from '../helpers/fakeStorage'

// Подмена Capacitor и плагина MimiAlarm (объект в vi.hoisted переживает vi.resetModules()).
const cap = vi.hoisted(() => ({
  isNative: false,
  platform: 'web',
  plugin: {
    sync: vi.fn(),
    dismiss: vi.fn(),
    snooze: vi.fn(),
    getRinging: vi.fn(),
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
 * Свежая копия модулей: `started`, состояние звонка и список будильников каждый раз новые.
 * Все композаблы берутся из одного реестра модулей, поэтому это те же экземпляры, что видит сам рантайм.
 */
async function fresh() {
  vi.resetModules()
  const { startAlarmRuntime, stopAlarmRuntime } = await import('~/composables/useAlarmRuntime')
  const { useAlarms, newAlarmDraft } = await import('~/composables/useAlarms')
  const { useRinger } = await import('~/composables/useRinger')
  return { startAlarmRuntime, stopAlarmRuntime, alarms: useAlarms(), ringer: useRinger(), newAlarmDraft }
}

/** Роутер-заглушка: replace меняет текущий путь, как настоящий */
function fakeRouter(path = '/') {
  const route = { path }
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
type Router = Parameters<Awaited<ReturnType<typeof fresh>>['startAlarmRuntime']>[0]

/** Дать сработать микрозадачам (watch с flush: 'post', промисы Android), не двигая часы */
const flush = () => vi.advanceTimersByTimeAsync(0)

// Вторник, 10 марта 2026 (ISO-день 2). Местное время: тесты не зависят от пояса.
const tuesday = (h: number, m: number, s = 0) => new Date(2026, 2, 10, h, m, s)

beforeEach(() => {
  vi.useFakeTimers()
  installFakeAudio()
  installFakeStorage()
  cap.isNative = false
  cap.platform = 'web'
  cap.plugin.sync.mockReset().mockResolvedValue({ count: 0 })
  cap.plugin.dismiss.mockReset().mockResolvedValue(undefined)
  cap.plugin.snooze.mockReset().mockResolvedValue(undefined)
  cap.plugin.getRinging.mockReset().mockResolvedValue({ ringing: false })
  cap.plugin.consumeFired.mockReset().mockResolvedValue({ ids: [] })
  cap.plugin.addListener.mockReset().mockResolvedValue({ remove: vi.fn() })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useAlarmRuntime: браузерная ветка (сторож)', () => {
  /** Будильник на 07:30 по вторникам */
  async function setup(over: Partial<Omit<Alarm, 'id'>> = {}, nowAt = tuesday(7, 29, 30)) {
    vi.setSystemTime(nowAt)
    const ctx = await fresh()
    const alarm = ctx.alarms.add({ ...ctx.newAlarmDraft(), hour: 7, minute: 30, days: [2], snoozeMinutes: 5, ...over })
    const r = fakeRouter()
    ctx.startAlarmRuntime(r.router as unknown as Router)
    return { ...ctx, alarm, ...r }
  }

  it('звонит в нужную минуту, и только в неё', async () => {
    const { ringer, alarm } = await setup()
    vi.advanceTimersByTime(29_000) // 07:29:59
    expect(ringer.ringing.value).toBeNull()
    vi.advanceTimersByTime(1000) // 07:30:00
    expect(ringer.ringing.value).toMatchObject({ alarmId: alarm.id, hour: 7, minute: 30, source: 'web' })
  })

  it('не звонит заранее: ни за минуту, ни за секунду до', async () => {
    const { ringer } = await setup({}, tuesday(7, 28, 0))
    vi.advanceTimersByTime(90_000) // до 07:29:30
    expect(ringer.ringing.value).toBeNull()
  })

  it('звонит один раз за минуту, даже если выключили звонок и секунды ещё идут', async () => {
    const { ringer } = await setup()
    vi.advanceTimersByTime(30_000) // 07:30:00 зазвонил
    await ringer.dismiss()
    vi.advanceTimersByTime(29_000) // до 07:30:59
    expect(ringer.ringing.value).toBeNull()
  })

  it('следующая минута после звонка тихая', async () => {
    const { ringer } = await setup()
    vi.advanceTimersByTime(30_000)
    await ringer.dismiss()
    vi.advanceTimersByTime(5 * 60_000)
    expect(ringer.ringing.value).toBeNull()
  })

  it('выключенному будильнику не звонит', async () => {
    const { ringer } = await setup({ enabled: false })
    vi.advanceTimersByTime(60_000)
    expect(ringer.ringing.value).toBeNull()
  })

  it('в чужой день не звонит', async () => {
    const { ringer } = await setup({ days: [3, 4, 5] }) // сегодня вторник
    vi.advanceTimersByTime(60_000)
    expect(ringer.ringing.value).toBeNull()
  })

  it('по будням в будний день звонит, дни недели считаются по ISO (вт = 2)', async () => {
    const { ringer } = await setup({ days: [1, 2, 3, 4, 5] })
    vi.advanceTimersByTime(30_000)
    expect(ringer.ringing.value).not.toBeNull()
  })

  it('в воскресенье будильник «по будням» молчит', async () => {
    vi.setSystemTime(new Date(2026, 2, 8, 7, 29, 30)) // воскресенье
    const ctx = await fresh()
    ctx.alarms.add({ ...ctx.newAlarmDraft(), hour: 7, minute: 30, days: [1, 2, 3, 4, 5] })
    ctx.startAlarmRuntime(fakeRouter().router as unknown as Router)
    vi.advanceTimersByTime(60_000)
    expect(ctx.ringer.ringing.value).toBeNull()
  })

  it('одноразовый (без дней) звонит в любой день и после этого выключается', async () => {
    const { ringer, alarms, alarm } = await setup({ days: [] })
    vi.advanceTimersByTime(30_000)
    expect(ringer.ringing.value?.alarmId).toBe(alarm.id)
    expect(alarms.get(alarm.id)!.enabled).toBe(false)
  })

  it('на следующий день будильник по дням звонит снова', async () => {
    const { ringer } = await setup({ days: [2, 3] })
    vi.advanceTimersByTime(30_000)
    await ringer.dismiss()
    vi.setSystemTime(new Date(2026, 2, 11, 7, 29, 59)) // среда
    vi.advanceTimersByTime(1000)
    expect(ringer.ringing.value).not.toBeNull()
  })

  it('будильник, добавленный уже после старта, тоже звонит (список читается каждый раз)', async () => {
    const { ringer, alarms, newAlarmDraft } = await setup({ enabled: false })
    alarms.add({ ...newAlarmDraft(), hour: 7, minute: 31, days: [2] })
    vi.advanceTimersByTime(90_000) // 07:31:00
    expect(ringer.ringing.value).toMatchObject({ hour: 7, minute: 31 })
  })

  it('будильник, включённый после старта, звонит', async () => {
    const { ringer, alarms, alarm } = await setup({ enabled: false })
    alarms.setEnabled(alarm.id, true)
    vi.advanceTimersByTime(30_000)
    expect(ringer.ringing.value?.alarmId).toBe(alarm.id)
  })

  it('два будильника на одну минуту: звонит один (первый в списке), второй молчит', async () => {
    const { ringer, alarms, newAlarmDraft, alarm } = await setup()
    const second = alarms.add({ ...newAlarmDraft(), hour: 7, minute: 30, days: [2], label: 'Второй' })
    vi.advanceTimersByTime(30_000)
    expect(ringer.ringing.value?.alarmId).toBe(alarm.id)
    await ringer.dismiss()
    vi.advanceTimersByTime(30_000)
    expect(ringer.ringing.value).toBeNull() // второй свою минуту уже «пропустил»
    expect(second.id).not.toBe(alarm.id)
  })

  it('находка: если вкладка «проспала» нужную минуту, будильник не звонит позже', async () => {
    // Тест фиксирует текущее поведение. Сторож смотрит только на текущую минуту: если таймеры
    // браузера не работали (вкладка в фоне, ноутбук спал) и тик пришёл уже в 07:31, звонка не будет.
    const { ringer } = await setup({}, tuesday(7, 29, 50))
    vi.setSystemTime(tuesday(7, 31, 0))
    vi.advanceTimersByTime(1000)
    expect(ringer.ringing.value).toBeNull()
  })

  it('повторный startAlarmRuntime ничего не дублирует: один сторож, один роутер', async () => {
    const { startAlarmRuntime, router } = await setup()
    expect(vi.getTimerCount()).toBe(1)
    startAlarmRuntime(router as unknown as Router)
    startAlarmRuntime(fakeRouter().router as unknown as Router)
    expect(vi.getTimerCount()).toBe(1)
  })

  it('в браузере Android-плагин не опрашивается', async () => {
    await setup()
    vi.advanceTimersByTime(60_000)
    expect(cap.plugin.consumeFired).not.toHaveBeenCalled()
    expect(cap.plugin.getRinging).not.toHaveBeenCalled()
    expect(cap.plugin.addListener).not.toHaveBeenCalled()
  })

  describe('переходы между экранами', () => {
    it('при звонке открывается /ring', async () => {
      const { router } = await setup()
      vi.advanceTimersByTime(30_000)
      await flush()
      expect(router.replace).toHaveBeenCalledTimes(1)
      expect(router.replace).toHaveBeenCalledWith('/ring')
    })

    it('после выключения возвращает на «Часы» (/)', async () => {
      const { router, ringer, route } = await setup()
      vi.advanceTimersByTime(30_000)
      await flush()
      expect(route.path).toBe('/ring')
      await ringer.dismiss()
      await flush()
      expect(router.replace).toHaveBeenLastCalledWith('/')
      expect(route.path).toBe('/')
    })

    it('после «отложить» тоже уходит с /ring на «Часы», а повторный звонок снова открывает /ring', async () => {
      const { router, ringer, route } = await setup()
      vi.advanceTimersByTime(30_000)
      await flush()
      await ringer.snooze()
      await flush()
      expect(route.path).toBe('/')
      vi.advanceTimersByTime(5 * 60_000)
      await flush()
      expect(route.path).toBe('/ring')
      expect(router.replace).toHaveBeenCalledTimes(3) // /ring → / → /ring
    })

    it('если экран звонка уже открыт, повторного перехода нет', async () => {
      vi.setSystemTime(tuesday(7, 29, 30))
      const ctx = await fresh()
      ctx.alarms.add({ ...ctx.newAlarmDraft(), hour: 7, minute: 30, days: [2] })
      const r = fakeRouter('/ring')
      ctx.startAlarmRuntime(r.router as unknown as Router)
      vi.advanceTimersByTime(30_000)
      await flush()
      expect(r.router.replace).not.toHaveBeenCalled()
    })

    it('звонок замолк сам (10 минут), а человек уже ушёл с /ring: его никуда не возвращаем', async () => {
      const { router, route } = await setup()
      vi.advanceTimersByTime(30_000)
      await flush()
      route.path = '/calm' // сам перешёл на другой экран
      router.replace.mockClear()
      vi.advanceTimersByTime(10 * 60_000)
      await flush()
      expect(router.replace).not.toHaveBeenCalled()
      expect(route.path).toBe('/calm')
    })

    it('без звонка роутер не трогают', async () => {
      const { router } = await setup()
      await flush()
      expect(router.replace).not.toHaveBeenCalled()
    })
  })
})

describe('useAlarmRuntime: Android-ветка (мок)', () => {
  /** Перехват document.addEventListener: чужие тесты не оставляют живых обработчиков на настоящем document */
  function captureDocumentListeners() {
    const handlers: Record<string, () => void> = {}
    vi.spyOn(document, 'addEventListener').mockImplementation(((type: string, cb: () => void) => {
      handlers[type] = cb
    }) as typeof document.addEventListener)
    return handlers
  }

  async function setupNative() {
    cap.isNative = true
    cap.platform = 'android'
    const handlers = captureDocumentListeners()
    const ctx = await fresh()
    const r = fakeRouter()
    return { ...ctx, ...r, handlers, start: () => ctx.startAlarmRuntime(r.router as unknown as Router) }
  }

  const lastSyncAlarms = () => {
    const calls = cap.plugin.sync.mock.calls
    return JSON.parse(calls[calls.length - 1]![0].alarms) as { id: number; enabled: boolean }[]
  }

  it('сначала consumeFired и getRinging, и только потом sync', async () => {
    const order: string[] = []
    let release!: (v: { ids: number[] }) => void
    cap.plugin.consumeFired.mockImplementation(() => {
      order.push('consumeFired')
      return new Promise((res) => (release = res))
    })
    cap.plugin.getRinging.mockImplementation(async () => {
      order.push('getRinging')
      return { ringing: false }
    })
    cap.plugin.sync.mockImplementation(async () => {
      order.push('sync')
      return { count: 0 }
    })

    const { alarms, newAlarmDraft, start } = await setupNative()
    alarms.add({ ...newAlarmDraft(), days: [1] })
    order.length = 0 // add сам вызывает sync через persist; нас интересует порядок при старте

    start()
    await flush()
    expect(order).toEqual(['consumeFired', 'getRinging']) // sync ждёт ответа Android

    release({ ids: [] })
    await flush()
    expect(order).toEqual(['consumeFired', 'getRinging', 'sync'])
  })

  it('в Android-сборке браузерного сторожа нет', async () => {
    const { start } = await setupNative()
    start()
    await flush()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('одноразовые, отзвонившие без приложения, выключаются раньше, чем уйдёт расписание', async () => {
    const { alarms, newAlarmDraft, start } = await setupNative()
    const oneShot = alarms.add({ ...newAlarmDraft(), days: [], label: 'Разовый' })
    const repeating = alarms.add({ ...newAlarmDraft(), days: [1, 2], label: 'Повторный' })
    cap.plugin.sync.mockClear()
    cap.plugin.consumeFired.mockResolvedValue({ ids: [oneShot.id, repeating.id] })

    start()
    await flush()

    expect(alarms.get(oneShot.id)!.enabled).toBe(false)
    expect(alarms.get(repeating.id)!.enabled).toBe(true) // повторный остаётся включённым
    // В Android ушло уже выключенное, иначе он включил бы одноразовый заново
    const sent = lastSyncAlarms()
    expect(sent.find((a) => a.id === oneShot.id)!.enabled).toBe(false)
    expect(sent.find((a) => a.id === repeating.id)!.enabled).toBe(true)
  })

  it('если Android говорит, что что-то звонит, показывается экран /ring', async () => {
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, id: 5, label: 'Работа', hour: 6, minute: 50, snoozeMinutes: 10 })
    const { ringer, router, start } = await setupNative()
    start()
    await flush()
    expect(ringer.ringing.value).toMatchObject({ alarmId: 5, source: 'native', label: 'Работа' })
    expect(router.replace).toHaveBeenCalledWith('/ring')
  })

  it('если ничего не звонит, экран звонка не открывается', async () => {
    const { ringer, router, start } = await setupNative()
    start()
    await flush()
    expect(ringer.ringing.value).toBeNull()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('подписывается на ringingChanged', async () => {
    const { start } = await setupNative()
    start()
    await flush()
    expect(cap.plugin.addListener).toHaveBeenCalledTimes(1)
    expect(cap.plugin.addListener.mock.calls[0]![0]).toBe('ringingChanged')
  })

  it('ringingChanged: звонок включается, экран открывается, статус опрашивается заново', async () => {
    const { ringer, router, start } = await setupNative()
    start()
    await flush()
    const cb = cap.plugin.addListener.mock.calls[0]![1] as (i: unknown) => void
    cap.plugin.consumeFired.mockClear()
    cap.plugin.getRinging.mockClear()
    // Android отвечает согласованно: событие и последующий опрос говорят одно и то же
    const info = { ringing: true, id: 9, label: 'Подъём', hour: 7, minute: 0, snoozeMinutes: 5 }
    cap.plugin.getRinging.mockResolvedValue(info)

    cb(info)
    await flush()
    expect(ringer.ringing.value).toMatchObject({ alarmId: 9, source: 'native' })
    expect(router.replace).toHaveBeenCalledWith('/ring')
    expect(cap.plugin.consumeFired).toHaveBeenCalledTimes(1)
    expect(cap.plugin.getRinging).toHaveBeenCalledTimes(1)
  })

  it('ringingChanged: звонок выключили в Android, приложение возвращается на «Часы»', async () => {
    const { ringer, router, route, start } = await setupNative()
    start()
    await flush()
    const cb = cap.plugin.addListener.mock.calls[0]![1] as (i: unknown) => void
    cap.plugin.getRinging.mockResolvedValue({ ringing: true, id: 9 })
    cb({ ringing: true, id: 9 })
    await flush()
    expect(route.path).toBe('/ring')

    cap.plugin.getRinging.mockResolvedValue({ ringing: false })
    cb({ ringing: false })
    await flush()
    expect(ringer.ringing.value).toBeNull()
    expect(router.replace).toHaveBeenLastCalledWith('/')
    expect(route.path).toBe('/')
  })

  it('при возвращении в приложение статус опрашивается заново', async () => {
    const { handlers, start } = await setupNative()
    start()
    await flush()
    expect(handlers.visibilitychange).toBeTypeOf('function')
    cap.plugin.consumeFired.mockClear()
    cap.plugin.getRinging.mockClear()

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    handlers.visibilitychange!()
    await flush()
    expect(cap.plugin.consumeFired).toHaveBeenCalledTimes(1)
    expect(cap.plugin.getRinging).toHaveBeenCalledTimes(1)
  })

  it('при сворачивании приложения (hidden) Android не опрашивается', async () => {
    const { handlers, start } = await setupNative()
    start()
    await flush()
    cap.plugin.consumeFired.mockClear()
    cap.plugin.getRinging.mockClear()

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    handlers.visibilitychange!()
    await flush()
    expect(cap.plugin.consumeFired).not.toHaveBeenCalled()
    expect(cap.plugin.getRinging).not.toHaveBeenCalled()
  })

  it('пока приложение было свёрнуто, отзвонил одноразовый: при возвращении он выключается', async () => {
    const { alarms, newAlarmDraft, handlers, start } = await setupNative()
    const oneShot = alarms.add({ ...newAlarmDraft(), days: [] })
    start()
    await flush()
    expect(alarms.get(oneShot.id)!.enabled).toBe(true)

    cap.plugin.consumeFired.mockResolvedValue({ ids: [oneShot.id] })
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    handlers.visibilitychange!()
    await flush()
    expect(alarms.get(oneShot.id)!.enabled).toBe(false)
  })

  it('ошибка Android при опросе: приложение не падает, ошибка в консоли', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    cap.plugin.consumeFired.mockRejectedValue(new Error('плагин не отвечает'))
    const { ringer, start } = await setupNative()
    expect(() => start()).not.toThrow()
    await flush()
    expect(err).toHaveBeenCalled()
    expect(ringer.ringing.value).toBeNull()
  })

  it('находка: после неудачного опроса расписание всё равно уходит в Android', async () => {
    // Тест фиксирует текущее поведение: refresh() глотает ошибку, и sync идёт следом.
    // Если consumeFired не удался, «отзвонившие без нас» одноразовые Android получит включёнными.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    cap.plugin.consumeFired.mockRejectedValue(new Error('плагин не отвечает'))
    const { start } = await setupNative()
    start()
    await flush()
    expect(cap.plugin.sync).toHaveBeenCalledTimes(1)
  })

  it('повторный startAlarmRuntime: одна подписка и один опрос', async () => {
    const { startAlarmRuntime, router, start } = await setupNative()
    start()
    await flush()
    startAlarmRuntime(router as unknown as Router)
    await flush()
    expect(cap.plugin.addListener).toHaveBeenCalledTimes(1)
    expect(cap.plugin.consumeFired).toHaveBeenCalledTimes(1)
  })

  it('iPhone в Capacitor: нативного будильника нет, работает браузерная ветка', async () => {
    cap.isNative = true
    cap.platform = 'ios'
    vi.setSystemTime(tuesday(7, 29, 30))
    const ctx = await fresh()
    ctx.alarms.add({ ...ctx.newAlarmDraft(), hour: 7, minute: 30, days: [2] })
    ctx.startAlarmRuntime(fakeRouter().router as unknown as Router)
    vi.advanceTimersByTime(30_000)
    expect(ctx.ringer.ringing.value?.source).toBe('web')
    expect(cap.plugin.consumeFired).not.toHaveBeenCalled()
  })
})

describe('useAlarmRuntime: stopAlarmRuntime (сброс `started` для тестов)', () => {
  async function setupWeb() {
    vi.setSystemTime(tuesday(7, 29, 30))
    const ctx = await fresh()
    const alarm = ctx.alarms.add({ ...ctx.newAlarmDraft(), hour: 7, minute: 30, days: [2] })
    const r = fakeRouter()
    const start = () => ctx.startAlarmRuntime(r.router as unknown as Router)
    start()
    return { ...ctx, ...r, alarm, start }
  }

  it('снимает сторожа в браузере: таймеров нет, звонка в нужную минуту нет', async () => {
    const { ringer, stopAlarmRuntime } = await setupWeb()
    expect(vi.getTimerCount()).toBe(1)
    stopAlarmRuntime()
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(60_000)
    expect(ringer.ringing.value).toBeNull()
  })

  it('снимает слежение за звонком: экран /ring больше не открывается', async () => {
    const { ringer, alarm, router, stopAlarmRuntime } = await setupWeb()
    stopAlarmRuntime()
    ringer.triggerWeb(alarm)
    await flush()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('после остановки запускается заново: один сторож и звонок в свою минуту', async () => {
    const { ringer, alarm, start, stopAlarmRuntime } = await setupWeb()
    stopAlarmRuntime()
    start()
    start() // повторный запуск по-прежнему ничего не дублирует
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(30_000)
    expect(ringer.ringing.value).toMatchObject({ alarmId: alarm.id, source: 'web' })
  })

  it('без запуска и при повторном вызове ничего не ломает', async () => {
    const { stopAlarmRuntime, start } = await setupWeb()
    stopAlarmRuntime()
    expect(() => stopAlarmRuntime()).not.toThrow()
    expect(vi.getTimerCount()).toBe(0)
    start()
    expect(vi.getTimerCount()).toBe(1)
  })

  describe('Android-ветка', () => {
    async function setupNative(handle: { remove: () => void } | undefined = { remove: vi.fn() }) {
      cap.isNative = true
      cap.platform = 'android'
      const added: [string, () => void][] = []
      const removed: [string, () => void][] = []
      vi.spyOn(document, 'addEventListener').mockImplementation(((type: string, cb: () => void) => {
        added.push([type, cb])
      }) as typeof document.addEventListener)
      vi.spyOn(document, 'removeEventListener').mockImplementation(((type: string, cb: () => void) => {
        removed.push([type, cb])
      }) as typeof document.removeEventListener)
      cap.plugin.addListener.mockResolvedValue(handle)
      const ctx = await fresh()
      const r = fakeRouter()
      const start = () => ctx.startAlarmRuntime(r.router as unknown as Router)
      start()
      await flush()
      return { ...ctx, added, removed, handle: handle as { remove: ReturnType<typeof vi.fn> }, start }
    }

    it('снимает обработчик visibilitychange: тот самый, что был повешен', async () => {
      const { added, removed, stopAlarmRuntime } = await setupNative()
      const [type, cb] = added.find(([t]) => t === 'visibilitychange')!
      stopAlarmRuntime()
      expect(removed).toEqual([[type, cb]])
    })

    it('снимает подписку на ringingChanged у плагина', async () => {
      const { handle, stopAlarmRuntime } = await setupNative()
      expect(handle.remove).not.toHaveBeenCalled()
      stopAlarmRuntime()
      await flush()
      expect(handle.remove).toHaveBeenCalledTimes(1)
    })

    it('после остановки подписки заводятся заново, по одной', async () => {
      const { added, start, stopAlarmRuntime } = await setupNative()
      stopAlarmRuntime()
      await flush()
      start()
      await flush()
      expect(cap.plugin.addListener).toHaveBeenCalledTimes(2)
      expect(added.filter(([t]) => t === 'visibilitychange')).toHaveLength(2)
    })

    it('плагин не вернул подписку (undefined): остановка не падает', async () => {
      const { stopAlarmRuntime, removed } = await setupNative(undefined)
      expect(() => stopAlarmRuntime()).not.toThrow()
      await flush()
      expect(removed.map(([t]) => t)).toEqual(['visibilitychange'])
    })
  })
})
