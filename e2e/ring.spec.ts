import { test, expect, openApp, alarm, alarmsStorage } from './helpers/fixtures'

// «Сейчас» 07:29:50, будильник на 07:30 без повтора, откладывание на 10 минут.
const AT = '2026-03-04T07:29:50+01:00'

test.describe('Сценарий «Звонок»', () => {
  test('время наступило → /ring → «Отложить на 10 мин» → звонок повторился → «Выключить» → «Часы»', async ({ page }) => {
    await openApp(page, '/', { at: AT, storage: alarmsStorage(alarm({ hour: 7, minute: 30, label: 'Подъём' })) })
    await expect(page.getByText('Сегодня, 07:30')).toBeVisible()

    // дошли до 07:30
    await page.clock.runFor(15_000)
    await expect(page).toHaveURL(/\/ring$/)
    await expect(page.getByRole('heading', { name: 'Подъём' })).toBeVisible()
    await expect(page.getByRole('timer', { name: 'Текущее время' })).toHaveText('07:30')

    // отложили: вернулись на «Часы», одноразовый будильник уже отзвонил
    await page.getByRole('button', { name: 'Отложить на 10 мин' }).click()
    await expect(page).toHaveURL(/\/$/)

    // через 10 минут звонок повторился
    await page.clock.runFor(10 * 60_000 + 2000)
    await expect(page).toHaveURL(/\/ring$/)
    await expect(page.getByRole('heading', { name: 'Подъём' })).toBeVisible()

    // «Выключить»: вернулись на «Часы», дальше будильников нет
    await page.getByRole('button', { name: 'Выключить' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('Будильников нет')).toBeVisible()
    // выключенный одноразовый будильник остался в списке, но выключен
    await page.getByRole('link', { name: 'Будильник', exact: true }).click()
    await expect(page.getByRole('switch', { name: /Подъём/ })).toHaveAttribute('aria-checked', 'false')
  })

  test('выключенный будильник не звонит', async ({ page }) => {
    await openApp(page, '/', { at: AT, storage: alarmsStorage(alarm({ enabled: false })) })
    await page.clock.runFor(30_000)
    await expect(page).toHaveURL(/\/$/)
  })

  test('будильник по будням не звонит в субботу', async ({ page }) => {
    // 7 марта 2026 — суббота
    await openApp(page, '/', {
      at: '2026-03-07T07:29:50+01:00',
      storage: alarmsStorage(alarm({ days: [1, 2, 3, 4, 5] })),
    })
    await page.clock.runFor(30_000)
    await expect(page).toHaveURL(/\/$/)
  })

  test('экран /ring без звонка сам возвращает на «Часы»', async ({ page }) => {
    await openApp(page, '/ring')
    await expect(page).toHaveURL(/\/$/)
  })
})
