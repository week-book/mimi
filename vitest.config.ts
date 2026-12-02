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
      // Пороги по факту (Спринт 16), чуть ниже текущих значений, чтобы случайный провал в пару строк не краснил CI,
      // но потеря покрытия была видна. Сейчас: utils 99-100%, composables 91-98%. Поднимать по мере роста.
      // Страницы и компоненты не меряем: их защищают сквозные тесты и снимки.
      thresholds: {
        'app/utils/**': { statements: 95, branches: 95, functions: 95, lines: 95 },
        'app/composables/**': { statements: 85, branches: 85, functions: 85, lines: 85 },
      },
    },
  },
})
