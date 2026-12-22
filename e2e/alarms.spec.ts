import type { Page } from '@playwright/test'
import { test, expect, openApp } from './helpers/fixtures'

/** Форма нового будильника, открытая как у пользователя: из списка, через «+» */
async function openNew(page: Page) {
  await openApp(page, '/alarm')
  await page.getByRole('link', { name: 'Добавить будильник' }).click()
  await expect(page.getByRole('heading', { name: 'Новый будильник' })).toBeVisible()
}

test.describe('Сценарий «Будильники»', () => {
  test('создать → в списке → перезагрузка → изменить → выключить → удалить', async ({ page }) => {
    await openApp(page, '/alarm')
    await expect(page.getByText('Здесь пока тихо')).toBeVisible()

    // создаём: время и дни по умолчанию (07:30, будни), своё название
    await page.getByRole('link', { name: 'Добавить будильник' }).click()
    await expect(page).toHaveURL(/\/alarm\/new$/)
    await page.getByLabel('Название').fill('Зарядка')
    await page.getByRole('button', { name: 'Сохранить' }).click()

    // видим в списке
    await expect(page).toHaveURL(/\/alarm$/)
    const card = page.getByRole('article')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('07:30')
    await expect(card).toContainText('Зарядка')
    await expect(card).toContainText('Пн Вт Ср Чт Пт')

    // перезагрузили: на месте
    await page.reload()
    await expect(page.getByRole('article')).toContainText('Зарядка')

    // изменить: открыть, поменять название и дни, сохранить
    await page.getByRole('link', { name: /07:30 Зарядка.*изменить будильник/ }).click()
    await expect(page.getByRole('heading', { name: 'Будильник', exact: true })).toBeVisible()
    await page.getByLabel('Название').fill('Йога')
    await page.getByRole('button', { name: 'Свои' }).click()
    await page.getByRole('button', { name: 'суббота' }).click()
    await page.getByRole('button', { name: 'Сохранить' }).click()
    await expect(page.getByRole('article')).toContainText('Йога')
    await expect(page.getByRole('article')).toContainText('Пн Вт Ср Чт Пт Сб')

    // выключить: карточка серая, подпись «Выключен», состояние переживает перезагрузку
    const toggle = page.getByRole('switch', { name: 'Будильник 07:30 Йога' })
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByRole('article')).toContainText('Выключен')
    await page.reload()
    await expect(page.getByRole('switch', { name: 'Будильник 07:30 Йога' })).toHaveAttribute('aria-checked', 'false')

    // удалить: в два нажатия
    await page.getByRole('link', { name: /изменить будильник/ }).click()
    await page.getByRole('button', { name: 'Удалить будильник' }).click()
    await expect(page.getByRole('button', { name: 'Точно удалить?' })).toBeVisible()
    await page.getByRole('button', { name: 'Точно удалить?' }).click()
    await expect(page).toHaveURL(/\/alarm$/)
    await expect(page.getByText('Здесь пока тихо')).toBeVisible()
  })

  test('барабан: стрелки меняют время, значение доходит до списка', async ({ page }) => {
    await openNew(page)
    const hours = page.getByRole('spinbutton', { name: 'Часы' })
    const minutes = page.getByRole('spinbutton', { name: 'Минуты' })
    await expect(hours).toHaveAttribute('aria-valuenow', '7')
    await expect(minutes).toHaveAttribute('aria-valuenow', '30')

    await hours.focus()
    await page.keyboard.press('ArrowDown')
    await expect(hours).toHaveAttribute('aria-valuenow', '8')
    await minutes.focus()
    await page.keyboard.press('ArrowUp')
    await expect(minutes).toHaveAttribute('aria-valuenow', '29')

    await page.getByRole('button', { name: 'Сохранить' }).click()
    await expect(page.getByRole('article')).toContainText('08:29')
  })

  test('барабан закольцован: после 59 минут идёт 00 (быстрые нажатия без пауз)', async ({ page }) => {
    await openNew(page)
    const minutes = page.getByRole('spinbutton', { name: 'Минуты' })
    await minutes.focus()
    // 30 шагов вниз от 30 минут подряд, не дожидаясь конца плавной прокрутки: круг замыкается.
    // Ни один шаг не должен теряться, как бы медленно ни рисовались кадры (регрессия: «54 вместо 0» в WebKit на CI)
    for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowDown')
    await expect(minutes).toHaveAttribute('aria-valuenow', '0', { timeout: 10_000 })
  })

  // Прокрутка барабана в настоящем браузере: Спринт 12 оставил её сюда (в happy-dom прокрутки нет).
  // Строка барабана 56 px; scroll-snap должен остановить её ровно по центру.
  const ROW = 56
  // page.mouse.wheel Playwright не умеет в мобильном WebKit («Mouse wheel is not supported in mobile WebKit»).
  // Колесо у iPhone/iPad и не бывает: проверяется оно в Chromium и на десктопе
  const noWheel = (browserName: string, isMobile: boolean | undefined) =>
    [browserName === 'webkit' && !!isMobile, 'колесо мыши в мобильном WebKit недоступно в Playwright'] as const

  test('барабан: колесо мыши крутит на целые строки, значение и прокрутка согласованы', async ({ page, browserName, isMobile }) => {
    test.skip(...noWheel(browserName, isMobile))
    await openNew(page)
    const hours = page.getByRole('spinbutton', { name: 'Часы' })
    const box = (await hours.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, ROW * 3) // вниз на три строки: 07 → 10
    await expect(hours).toHaveAttribute('aria-valuenow', '10')
    // строка встала ровно по центру (scroll-snap), а не между двумя
    await expect.poll(() => hours.evaluate((el) => el.scrollTop % 56)).toBe(0)

    await page.mouse.wheel(0, -ROW * 5) // обратно вверх на пять: 10 → 05
    await expect(hours).toHaveAttribute('aria-valuenow', '5')
    await expect.poll(() => hours.evaluate((el) => el.scrollTop % 56)).toBe(0)
  })

  test('барабан: длинная прокрутка замыкается в круг (30 + 40 минут = 10)', async ({ page, browserName, isMobile }) => {
    test.skip(...noWheel(browserName, isMobile))
    await openNew(page)
    const minutes = page.getByRole('spinbutton', { name: 'Минуты' })
    const box = (await minutes.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, ROW * 40)
    await expect(minutes).toHaveAttribute('aria-valuenow', '10', { timeout: 8_000 })
    // барабан незаметно вернулся в средние круги: запаса прокрутки хватает в обе стороны
    const { top, max } = await minutes.evaluate((el) => ({ top: el.scrollTop, max: el.scrollHeight - el.clientHeight }))
    expect(top).toBeGreaterThan(60 * ROW)
    expect(top).toBeLessThan(max - 60 * ROW)

    await page.getByRole('button', { name: 'Сохранить' }).click()
    await expect(page.getByRole('article')).toContainText('07:10')
  })

  test('барабан: свайп пальцем (касание) крутит и останавливается по центру', async ({ page, browserName }, info) => {
    test.skip(browserName !== 'chromium', 'синтетический свайп через CDP есть только в Chromium')
    test.skip(!info.project.use.hasTouch, 'на десктопе касаний нет')
    await openNew(page)
    const hours = page.getByRole('spinbutton', { name: 'Часы' })
    const box = (await hours.boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const x = Math.round(box.x + box.width / 2)
    const y0 = Math.round(box.y + box.height / 2)
    const touch = (type: string, y?: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] })
    // палец ведёт содержимое вверх на две строки (112 px): 07 → 09
    await touch('touchStart', y0)
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', y0 - (ROW * 2 * i) / 8)
      await page.waitForTimeout(30)
    }
    await page.waitForTimeout(250) // придержали палец, чтобы не было инерции
    await touch('touchEnd')
    await expect(hours).toHaveAttribute('aria-valuenow', '9')
    await expect.poll(() => hours.evaluate((el) => el.scrollTop % 56)).toBe(0)
  })

  // Бывший известный баг (находка Спринта 14, починен в Спринте 15): нажатия стрелок чаще, чем раз в ~150 мс,
  // теряли шаги. Причина: jumpTo ставил centerIdx, а onScroll и settle тут же перезаписывали его промежуточным
  // положением плавной прокрутки. Теперь следующий шаг считается от цели (pendingIdx в TimeWheel.vue).
  test('барабан: быстрые нажатия стрелок не теряют шаги', async ({ page }) => {
    await openNew(page)
    const minutes = page.getByRole('spinbutton', { name: 'Минуты' })
    await minutes.focus()
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(2500)
    await expect(minutes).toHaveAttribute('aria-valuenow', '40', { timeout: 1000 })
  })
})
