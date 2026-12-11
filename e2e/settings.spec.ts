import { expect, test } from '@playwright/test'
import { alarm, alarmsStorage, openApp } from './helpers/fixtures'

test('настройки: 12 часов на всех экранах, барабаны, города, после перезагрузки', async ({ page }) => {
  await openApp(page, '/', { storage: alarmsStorage(alarm({ hour: 19, minute: 30 })) })
  await page.getByRole('link', { name: 'Настройки' }).click()
  await page.getByRole('button', { name: '12 ч' }).click()
  await expect(page.getByText(/Сейчас на экране: .* (AM|PM) \(12 ч\)/)).toBeVisible()

  await page.getByRole('button', { name: '+ Добавить город' }).click()
  await page.getByRole('searchbox').fill('лонд')
  await page.getByRole('button', { name: /^Лондон/ }).click()
  await page.getByRole('button', { name: 'Убрать город Прага' }).click()
  await page.screenshot({ path: 'e2e/.shots/settings.png' })

  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(page.getByRole('timer')).toContainText(/AM|PM/)
  await expect(page.getByText('Лондон')).toBeVisible()
  await expect(page.getByText('Прага')).toHaveCount(0)
  await page.screenshot({ path: 'e2e/.shots/home.png' })

  await page.getByRole('link', { name: 'Будильник', exact: false }).first().click()
  await page.getByRole('link', { name: /7:30 ?PM.*изменить будильник/ }).click()
  const hours = page.getByRole('spinbutton', { name: 'Часы' })
  const period = page.getByRole('spinbutton', { name: 'AM или PM' })
  await expect(hours).toHaveAttribute('aria-valuetext', '7')
  await expect(period).toHaveAttribute('aria-valuetext', 'PM')
  await period.press('ArrowDown') // ниже PM ничего нет
  await expect(period).toHaveAttribute('aria-valuetext', 'PM')
  await period.press('ArrowUp')
  await expect(period).toHaveAttribute('aria-valuetext', 'AM')
  await page.screenshot({ path: 'e2e/.shots/editor.png' })
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('link', { name: /7:30 ?AM.*изменить будильник/ })).toBeVisible()
  await page.screenshot({ path: 'e2e/.shots/alarms.png' })

  await page.reload()
  await expect(page.getByRole('link', { name: /7:30 ?AM.*изменить будильник/ })).toBeVisible()
})
