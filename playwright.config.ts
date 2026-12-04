import { defineConfig, devices } from '@playwright/test'

/**
 * Сквозные тесты гоняют СОБРАННОЕ приложение (`npm run generate` → .output/public),
 * а не `nuxt dev`: service worker и PWA в dev ведут себя иначе.
 *
 * Окружение:
 *  - MIMI_CHROMIUM: путь к своему Chromium (если `npx playwright install` недоступен).
 *  - MIMI_WEBKIT=1: iPhone 14 и iPad Pro 11 идут в настоящем WebKit (нужен `npx playwright install webkit`).
 *    Без этого они идут в Chromium с экраном и user agent устройства: размеры те же, движок другой.
 *    В этом режиме проекты называются `iphone-14-webkit` и `ipad-pro-11-webkit`: имя проекта входит в путь
 *    к эталонным скриншотам, и снимки WebKit не должны смешиваться со снимками Chromium.
 *  - MIMI_E2E_SCOPE: `functional` (всё, кроме скриншотов) или `visual` (только скриншоты). По умолчанию всё.
 *    CI делит прогон на эти части, чтобы расхождение в картинках не прятало функциональные ошибки.
 *  - MIMI_E2E_PORT: порт раздачи сборки (по умолчанию 4173).
 *  - Пояс и язык фиксируются: время в тестах задаёт page.clock, а пояс нужен для «Сегодня/Завтра».
 */
const port = Number(process.env.MIMI_E2E_PORT ?? 4173)
const executablePath = process.env.MIMI_CHROMIUM || undefined
const webkit = process.env.MIMI_WEBKIT === '1'
const scope = process.env.MIMI_E2E_SCOPE
const suffix = webkit ? '-webkit' : ''

const chromiumLaunch = {
  executablePath,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
}

/** Устройство в Chromium: берём экран и user agent, но не браузерный движок из описания */
function inChromium(name: keyof typeof devices) {
  const { defaultBrowserType: _ignored, ...rest } = devices[name]
  return { ...rest, browserName: 'chromium' as const, launchOptions: chromiumLaunch }
}

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // в CI добавляется reporter github: упавшие тесты видны аннотациями прямо в пулреквесте
  reporter: [
    ...(process.env.CI ? ([['github']] as const) : []),
    ['list'],
    ['html', { open: 'never', outputFolder: 'e2e/.report' }],
  ],
  testIgnore: scope === 'functional' ? /visual\.spec\.ts/ : undefined,
  testMatch: scope === 'visual' ? /visual\.spec\.ts/ : undefined,
  timeout: 30_000,
  expect: {
    timeout: 5_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01 },
  },
  // эталоны лежат в репозитории рядом с тестами и не зависят от ОС в имени файла
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'ru-RU',
    timezoneId: 'Europe/Stockholm',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'allow',
  },
  webServer: {
    // сборка делается отдельной командой (npm run e2e), здесь только раздача готовой папки
    command: 'node scripts/serve-dist.mjs',
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
    env: { MIMI_E2E_PORT: String(port) },
  },
  projects: [
    { name: 'pixel-7', use: { ...inChromium('Pixel 7') } },
    {
      name: `iphone-14${suffix}`,
      use: webkit ? { ...devices['iPhone 14'] } : { ...inChromium('iPhone 14') },
    },
    {
      name: `ipad-pro-11${suffix}`,
      use: webkit ? { ...devices['iPad Pro 11'] } : { ...inChromium('iPad Pro 11') },
    },
    {
      name: 'desktop-chrome',
      use: { ...devices['Desktop Chrome'], launchOptions: chromiumLaunch, viewport: { width: 1280, height: 800 } },
    },
    {
      // самый узкий экран из реальных телефонов: проверка, что ничего не вылезает за край
      name: 'narrow-320',
      use: { ...inChromium('Pixel 7'), viewport: { width: 320, height: 640 } },
    },
  ],
})
