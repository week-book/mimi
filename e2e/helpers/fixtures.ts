import { test as base, expect, type Page } from '@playwright/test'

/**
 * Общие настройки сквозных тестов.
 *
 *  - Звук не проверяем: `AudioContext` подменён «немым» (политика автовоспроизведения не мешает,
 *    а сам звук проверяется на слух). Подмена ставится до загрузки страницы.
 *  - `navigator.wakeLock` подменён: в тестовом браузере он может отказать.
 *  - Время задаёт `page.clock`: `openApp(page, { at })` ставит часы на нужный момент до загрузки.
 */

// 4 марта 2026, среда. Зимнее время Стокгольма (UTC+1): никаких переходов на летнее.
export const WEDNESDAY_MORNING = '2026-03-04T07:00:00+01:00'

const silentAudio = () => {
  // узел, который принимает любые вызовы и присваивания и ничего не делает
  const node = (): unknown =>
    new Proxy(function () {}, {
      get: (_t, prop) => (prop === 'then' ? undefined : prop === 'value' ? 0 : node()),
      set: () => true,
      apply: () => node(),
    })
  class SilentAudioContext {
    state = 'running'
    currentTime = 0
    sampleRate = 8000
    destination = node()
    resume() {
      return Promise.resolve()
    }
    close() {
      return Promise.resolve()
    }
    createBuffer(_c: number, length: number) {
      return { getChannelData: () => new Float32Array(length) }
    }
    createOscillator = () => node()
    createGain = () => node()
    createBiquadFilter = () => node()
    createStereoPanner = () => node()
    createBufferSource = () => node()
  }
  Object.assign(window, { AudioContext: SilentAudioContext, webkitAudioContext: undefined })
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request: () => Promise.resolve({ release: () => Promise.resolve(), addEventListener() {} }) },
  })
}

export interface OpenOptions {
  /** Момент «сейчас» в приложении. По умолчанию среда, 07:00 */
  at?: string
  /** Заранее положить значения в localStorage (ключ → объект) */
  storage?: Record<string, unknown>
  /** Часы стоят на месте (для скриншотов). Без этого они идут и их можно перематывать */
  frozen?: boolean
}

/** Открыть приложение на странице `path` с подменённым звуком и заданным временем */
export async function openApp(page: Page, path = '/', opts: OpenOptions = {}) {
  await page.addInitScript(silentAudio)
  if (opts.storage) {
    // только при первой загрузке: иначе перезагрузка страницы стёрла бы то, что сделал тест
    await page.addInitScript((seed) => {
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value))
    }, opts.storage)
  }
  await page.clock.install({ time: new Date(opts.at ?? WEDNESDAY_MORNING) })
  if (opts.frozen) await page.clock.setFixedTime(new Date(opts.at ?? WEDNESDAY_MORNING))
  await page.goto(path)
  // приложение готово, когда Nuxt смонтировал страницу
  await page.locator('main').first().waitFor()
}

/** Будильник для подготовки localStorage */
export function alarm(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: 1,
    hour: 7,
    minute: 30,
    label: '',
    days: [],
    enabled: true,
    melody: 'bell',
    gentleWake: true,
    snoozeMinutes: 10,
    ...over,
  }
}

export const alarmsStorage = (...alarms: ReturnType<typeof alarm>[]) => ({ 'mimi:alarms:v1': { alarms } })

/** Экраны для проходов «на каждом экране»: путь и заголовок/признак готовности */
export const SCREENS = [
  { name: 'home', path: '/', heading: /солнышко/ },
  { name: 'alarms', path: '/alarm', heading: 'Будильники' },
  { name: 'alarm-new', path: '/alarm/new', heading: 'Новый будильник' },
  { name: 'calm', path: '/calm', heading: 'Покой' },
] as const

export { base as test, expect }

/* ------------------------------------------------------------------ */
/* Экраны для проходов «на каждом экране и каждом размере»             */
/* ------------------------------------------------------------------ */

export type ScreenName = 'home' | 'alarms' | 'alarm-new' | 'alarm-edit' | 'timer' | 'calm' | 'session' | 'ring' | 'settings'

/** Несколько будильников, чтобы список был длинным и нижняя навигация могла закрыть последний */
export const MANY_ALARMS = alarmsStorage(
  alarm({ id: 1, hour: 6, minute: 45, label: 'Зарядка', days: [1, 2, 3, 4, 5] }),
  alarm({ id: 2, hour: 7, minute: 30, label: 'Подъём', days: [1, 2, 3, 4, 5] }),
  alarm({ id: 3, hour: 9, minute: 0, label: 'Выходные без спешки, очень длинное название будильника', days: [6, 7] }),
  alarm({ id: 4, hour: 13, minute: 15, label: 'Обед', days: [] }),
  alarm({ id: 5, hour: 18, minute: 0, label: 'Прогулка', days: [1, 3, 5], enabled: false }),
  alarm({ id: 6, hour: 22, minute: 0, label: 'Ложиться спать', days: [1, 2, 3, 4, 5, 6, 7] }),
)

/**
 * Открыть экран так, как до него добирается человек (через нижнюю навигацию и кнопки), а не прямым адресом:
 * иначе «Сохранить» и «Отмена» уходят «назад» из приложения. `ring` и `session` требуют часов Playwright.
 */
export async function gotoScreen(page: Page, name: ScreenName, opts: OpenOptions = {}) {
  const storage = { ...(name === 'alarms' || name === 'alarm-edit' ? MANY_ALARMS : {}), ...opts.storage }
  if (name === 'ring') {
    const at = '2026-03-04T07:29:50+01:00'
    await openApp(page, '/', { ...opts, at, storage: alarmsStorage(alarm({ label: 'Подъём' })) })
    await page.clock.runFor(15_000)
    await page.waitForURL(/\/ring$/)
    await page.getByRole('heading', { name: 'Подъём' }).waitFor()
    return
  }
  if (name === 'session') {
    await openApp(page, '/calm', opts)
    await page.getByRole('button', { name: 'Начать' }).click()
    await page.waitForURL(/\/session$/)
    return
  }
  if (name === 'settings') {
    await openApp(page, '/', opts)
    await page.getByRole('link', { name: 'Настройки' }).click()
    await page.waitForURL(/\/settings$/)
    return
  }
  const start = name === 'home' ? '/' : name === 'alarms' || name.startsWith('alarm') ? '/alarm' : name === 'timer' ? '/timer' : '/calm'
  await openApp(page, start, { ...opts, storage })
  if (name === 'alarm-new') await page.getByRole('link', { name: 'Добавить будильник' }).click({ timeout: 8_000 })
  if (name === 'alarm-edit') {
    await page.getByRole('link', { name: /07:30 .*изменить будильник/ }).click()
    // щелчок не ждёт перехода: без этого проверки могут начаться ещё на списке
    await page.getByRole('heading', { name: 'Будильник', exact: true }).waitFor()
  }
}

/**
 * Шрифты загружены, Мими и фон нарисованы, CSS-переходы закончились: перед измерениями и скриншотами.
 * Без ожидания переходов axe может замерить контраст на полпути: выбранная цифра барабана
 * темнеет из бледной 120 мс, и на медленной машине проверка падает через раз.
 */
export async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  // только переходы: они всегда конечны, а анимации Мими бесконечны. Отменённый переход не ошибка
  await page.evaluate(() =>
    Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {}))),
  )
}

/** Экраны, где есть нижняя навигация */
export const NAV_SCREENS: ScreenName[] = ['home', 'alarms', 'timer', 'calm']
export const ALL_SCREENS: ScreenName[] = ['home', 'alarms', 'alarm-new', 'alarm-edit', 'timer', 'calm', 'session', 'ring', 'settings']
