import { test, expect, openApp } from './helpers/fixtures'

test.describe('Сценарий «Покой»', () => {
  test('выбрать длительность и ритм → сессия идёт → время вышло → мягкое завершение', async ({ page }) => {
    await openApp(page, '/calm')

    // настройки выбираются и запоминаются
    await page.getByRole('group', { name: 'Длительность' }).getByRole('button', { name: '5 мин', exact: true }).click()
    await page.getByRole('group', { name: 'Ритм дыхания' }).getByRole('button', { name: '4-7-8', exact: true }).click()
    await expect(page.getByText('вдох 4 сек · задержка 7 сек · выдох 8 сек')).toBeVisible()
    await page.getByRole('group', { name: 'Сигналы дыхания' }).getByRole('button', { name: 'Тишина' }).click()

    await page.getByRole('button', { name: 'Начать' }).click()
    await expect(page).toHaveURL(/\/session$/)
    const title = page.getByRole('heading', { level: 1 })
    const left = page.getByRole('timer')

    // подготовка 5 секунд, потом идёт сессия
    await expect(title).toHaveText('Устройтесь поудобнее')
    await page.clock.runFor(5_500)
    await expect(title).toHaveText('Вдох')
    await expect(left).toHaveText('05:00')

    // пауза останавливает время, «Продолжить» запускает снова
    await page.getByRole('button', { name: 'Пауза' }).click()
    await expect(title).toHaveText('Пауза')
    const frozen = await left.textContent()
    await page.clock.runFor(30_000)
    await expect(left).toHaveText(frozen!)
    await page.getByRole('button', { name: 'Продолжить' }).click()
    await expect(title).toHaveText('Вдох')

    // перематываем до конца 5 минут и смотрим, какие фазы показывались после «время вышло»
    await page.clock.runFor(5 * 60_000 - 2_000)
    const seen: string[] = []
    for (let i = 0; i < 80 && !seen.includes('Хорошо подышали'); i++) {
      await page.clock.runFor(500)
      const t = (await title.textContent())!.trim()
      if (seen.at(-1) !== t) seen.push(t)
    }
    // мягко: не оборвали на вдохе или задержке, закончили после выдоха
    expect(seen).toContain('Хорошо подышали')
    expect(seen.at(-2)).toBe('Выдох')

    // через несколько секунд вернулись на «Покой», настройки на месте
    await expect(page.getByText('Возвращаемся на «Покой»')).toBeVisible()
    await page.clock.runFor(7_500)
    await expect(page).toHaveURL(/\/calm$/)
    await expect(page.getByRole('group', { name: 'Длительность' }).getByRole('button', { name: '5 мин', exact: true })).toHaveAttribute('aria-pressed', 'true')
  })

  test('«Отмена» во время подготовки возвращает на «Покой»', async ({ page }) => {
    await openApp(page, '/calm')
    await page.getByRole('button', { name: 'Начать' }).click()
    await page.getByRole('button', { name: 'Отмена' }).click()
    await expect(page).toHaveURL(/\/calm$/)
  })

  test('«Закончить» ведёт в тот же финал, «Начать» видна без прокрутки', async ({ page }) => {
    await openApp(page, '/calm')
    await expect(page.getByRole('button', { name: 'Начать' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Начать' }).click()
    await page.clock.runFor(10_000)
    await page.getByRole('button', { name: 'Закончить' }).click()
    await page.clock.runFor(9_000)
    await expect(page.getByRole('heading', { name: 'Хорошо подышали' })).toBeVisible()
    await page.clock.runFor(7_500)
    await expect(page).toHaveURL(/\/calm$/)
  })

  test('настройки переживают перезагрузку', async ({ page }) => {
    await openApp(page, '/calm')
    await page.getByRole('group', { name: 'Длительность' }).getByRole('button', { name: '15 мин', exact: true }).click()
    await page.getByRole('group', { name: 'Ритм дыхания' }).getByRole('button', { name: '6-6', exact: true }).click()
    await page.reload()
    await expect(page.getByRole('group', { name: 'Длительность' }).getByRole('button', { name: '15 мин', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('group', { name: 'Ритм дыхания' }).getByRole('button', { name: '6-6', exact: true })).toHaveAttribute('aria-pressed', 'true')
  })
})
