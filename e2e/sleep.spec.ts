import { test, expect, openApp } from './helpers/fixtures'

test.describe('Сценарий «Сон»', () => {
  test('сменить время отбоя → «Напомню в…», плашка на «Часах» и длительность пересчитались', async ({ page }) => {
    await openApp(page, '/sleep')

    // по умолчанию отбой 22:30, подъём 07:30, напомнить за 30 минут
    await expect(page.getByRole('button', { name: /Время отбоя 22:30/ })).toBeVisible()
    await expect(page.getByText('Напомню в 22:00')).toBeVisible()
    await expect(page.getByText('9 ч')).toBeVisible()

    // открыли барабан отбоя и сдвинули час на один вперёд: 23:30
    await page.getByRole('button', { name: /Время отбоя/ }).click()
    const hours = page.getByRole('region', { name: 'Время отбоя' }).getByRole('spinbutton', { name: 'Часы' })
    await hours.focus()
    await page.keyboard.press('ArrowDown')
    await expect(hours).toHaveAttribute('aria-valuenow', '23')
    await page.getByRole('button', { name: 'Готово' }).click()

    await expect(page.getByRole('button', { name: /Время отбоя 23:30/ })).toBeVisible()
    await expect(page.getByText('Напомню в 23:00')).toBeVisible()
    await expect(page.getByText('8 ч')).toBeVisible()

    // «Напомнить за 45 минут»: время напоминания сдвинулось
    await page.getByRole('group', { name: 'Напомнить за' }).getByRole('button', { name: '45 мин' }).click()
    await expect(page.getByText('Напомню в 22:45')).toBeVisible()

    // плашка на «Часах»
    await page.getByRole('link', { name: 'Часы' }).click()
    await expect(page.getByText('Ложись в 23:30')).toBeVisible()

    // и после перезагрузки всё на месте
    await page.reload()
    await expect(page.getByText('Ложись в 23:30')).toBeVisible()
  })

  test('выключили напоминание: подсказка «Напомню в…» и выбор «за сколько» пропали', async ({ page }) => {
    await openApp(page, '/sleep')
    await page.getByRole('switch', { name: 'Напоминание о сне' }).click()
    await expect(page.getByText(/Напомню в/)).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Напомнить за' })).toHaveCount(0)
  })

  test('в браузере честно сказано, что напоминание приходит только в приложении', async ({ page }) => {
    await openApp(page, '/sleep')
    await expect(page.getByText(/Напоминание приходит только в приложении на телефоне/)).toBeVisible()
  })

  test('статус отбоя на экране «Сон» зависит от времени', async ({ page }) => {
    // 21:30 — до отбоя в 22:30 ровно час
    await openApp(page, '/sleep', { at: '2026-03-04T21:30:00+01:00' })
    await expect(page.getByText('Отбой через 60 мин')).toBeVisible()
  })

  test('в час отбоя Мими говорит «Время ложиться»', async ({ page }) => {
    await openApp(page, '/sleep', { at: '2026-03-04T22:30:00+01:00' })
    await expect(page.getByText('Время ложиться, зайка')).toBeVisible()
  })
})
