import { test, expect, gotoScreen, settle, type ScreenName } from './helpers/fixtures'

/**
 * Скриншоты основных экранов. Время заморожено, анимации выключены (toHaveScreenshot делает это сам),
 * шрифты дожидаемся. Эталоны лежат в e2e/__screenshots__/<проект>/ и коммитятся.
 * При поломке вёрстки Playwright кладёт в отчёт три картинки: «было» (эталон), «стало» и разницу.
 *
 * Обновить эталоны после намеренной смены дизайна: npm run e2e:update
 */

const SCREENS: ScreenName[] = ['home', 'alarms', 'alarm-new', 'alarm-edit', 'timer', 'settings', 'calm', 'session', 'ring']

for (const screen of SCREENS) {
  test(`выглядит как раньше: ${screen}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await gotoScreen(page, screen)
    await settle(page)
    // останавливаем часы страницы: бежит и время на «Часах», и счёт подготовки в сессии
    const now = await page.evaluate(() => Date.now())
    await page.clock.pauseAt(now + 50)
    await expect(page).toHaveScreenshot(`${screen}.png`, { fullPage: true })
  })
}
