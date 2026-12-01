import { test, expect, openApp } from './helpers/fixtures'

test.describe('Офлайн', () => {
  test('после первой загрузки приложение открывается без сети', async ({ page, context }) => {
    await openApp(page, '/')
    // service worker установлен и забрал все файлы в кэш
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const names = await caches.keys()
          let n = 0
          for (const name of names) n += (await (await caches.open(name)).keys()).length
          return n
        }),
      )
      .toBeGreaterThan(5)
    // страница должна перейти под управление service worker
    await page.reload()
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('timer', { name: 'Текущее время' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Основная навигация' })).toBeVisible()

    // внутри приложения тоже всё работает: другой экран и обновление страницы на нём
    await page.getByRole('link', { name: 'Покой' }).click()
    await expect(page.getByRole('heading', { name: 'Покой' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Покой' })).toBeVisible()

    // а данные не потерялись
    await page.getByRole('link', { name: 'Будильник', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Будильники' })).toBeVisible()
  })

  test('манифест: портретная ориентация, иконки на месте', async ({ page, request }) => {
    await openApp(page, '/')
    const res = await request.get('/manifest.webmanifest')
    expect(res.ok()).toBe(true)
    const manifest = await res.json()
    expect(manifest.orientation).toBe('portrait')
    expect(manifest.display).toBe('standalone')
    for (const icon of manifest.icons) expect((await request.get(`/${icon.src}`)).ok()).toBe(true)
  })
})
