import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

// Пояс задаётся только для тестов: приложение, сборка и APK живут по системному времени.
// MIMI_TEST_TZ нужен скрипту test:tz, чтобы прогнать логику в других поясах.
process.env.TZ = process.env.MIMI_TEST_TZ ?? 'Europe/Stockholm'

export default defineConfig({
  test: {
    projects: [
      {
        // Чистые функции без автоимпортов Nuxt: всё, что им нужно, они импортируют сами.
        // Алиас `~` тот же, что в Nuxt (папка app), чтобы тесты могли писать `~/utils/...` как остальной код.
        resolve: { alias: { '~': fileURLToPath(new URL('./app', import.meta.url)) } },
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
        },
      },
      // Композаблы и компоненты: окружение Nuxt, работают автоимпорты и `~`
      await defineVitestProject({
        test: {
          name: 'nuxt',
          environment: 'nuxt',
          include: ['tests/nuxt/**/*.test.ts'],
        },
      }),
    ],
    coverage: {
      provider: 'v8',
      include: ['app/**/*.{ts,vue}'],
      reporter: ['text-summary', 'html'],
      // Пороги по факту (Спринт 29), чуть ниже текущих значений: utils 97-98%, composables 90-97%.
      // Страницы и компоненты не меряем: их защищают сквозные тесты и снимки.
      thresholds: {
        'app/utils/**': { statements: 97, branches: 97, functions: 98, lines: 98 },
        'app/composables/**': { statements: 95, branches: 90, functions: 95, lines: 97 },
      },
    },
  },
})
