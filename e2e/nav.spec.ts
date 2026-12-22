import { test, expect, gotoScreen, settle } from './helpers/fixtures'
import type { Page } from '@playwright/test'

const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const middle = async (page: Page, name: string) => {
  const b = (await link(page, name).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

test.describe('Нижняя панель', () => {
  test.beforeEach(async ({ page }) => {
    await gotoScreen(page, 'home')
    await settle(page)
  })

  test('нажатием открываются все четыре вкладки', async ({ page }) => {
    for (const [name, url] of [['Будильник', /\/alarm$/], ['Таймер', /\/timer$/], ['Покой', /\/calm$/], ['Часы', /\/$/]] as const) {
      await link(page, name).click()
      await expect(page).toHaveURL(url)
      await expect(link(page, name)).toHaveAttribute('aria-current', 'page')
    }
  })

  test('скольжение переключает вкладку при отпускании', async ({ page }) => {
    const from = await middle(page, 'Часы')
    const to = await middle(page, 'Таймер')
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 8 })
    await expect(page.locator('.nav__pill')).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
    await page.mouse.up()
    await expect(page).toHaveURL(/\/timer$/)
  })

  test('отпускание за панелью ничего не меняет', async ({ page }) => {
    const from = await middle(page, 'Часы')
    const to = await middle(page, 'Покой')
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y - 150, { steps: 8 })
    await page.mouse.up()
    await expect(page.locator('.nav__pill')).toHaveCount(0)
    await expect(page).toHaveURL(/\/$/)
  })

  test('скольжение пальцем (сенсорный экран)', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop-chrome' || info.project.name.endsWith('webkit'), 'нужны касания через CDP')
    const from = await middle(page, 'Часы')
    const to = await middle(page, 'Покой')
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: from.y }] })
    await touch('touchStart', from.x)
    for (let i = 1; i <= 8; i++) await touch('touchMove', from.x + ((to.x - from.x) * i) / 8)
    await touch('touchEnd')
    await expect(page).toHaveURL(/\/calm$/)
  })
})
