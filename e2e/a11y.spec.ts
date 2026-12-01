import AxeBuilder from '@axe-core/playwright'
import { test, expect, gotoScreen, settle, ALL_SCREENS } from './helpers/fixtures'

/**
 * Доступность. axe проверяет разметку и контраст; фокус с клавиатуры и «уменьшить движение»
 * axe не видит, поэтому они проверены отдельными тестами ниже.
 */

// ИЗВЕСТНЫЕ НАХОДКИ Спринта 14 (axe, одинаково на всех устройствах):
//  - label-content-name-mismatch: у кнопок дней видимый текст «Пн», а aria-label «понедельник»; у карточки
//    будильника и кнопки «Подъём» видимый текст не входит в aria-label (WCAG 2.5.3: голосовое управление);
//  - color-contrast: белый текст на розовом (выбранный день) ниже 4.5:1.
// Они попадают в отчёт аннотацией и не валят прогон; любое ДРУГОЕ нарушение валит. С MIMI_STRICT_A11Y=1
// известные находки тоже становятся ошибкой (включить после исправления в Спринте 15).
const KNOWN_AXE = new Set(['label-content-name-mismatch', 'color-contrast'])

test.describe('axe: нарушения WCAG 2.1 A и AA', () => {
  for (const screen of ALL_SCREENS) {
    test(`экран «${screen}»`, async ({ page }, info) => {
      await gotoScreen(page, screen)
      await settle(page)
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      await info.attach('axe', { body: JSON.stringify(result.violations, null, 2), contentType: 'application/json' })
      const strict = !!process.env.MIMI_STRICT_A11Y
      const known = result.violations.filter((v) => !strict && KNOWN_AXE.has(v.id))
      for (const v of known) {
        info.annotations.push({ type: `known-issue: ${v.id}`, description: `${v.nodes.length} шт.: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}` })
      }
      const summary = result.violations
        .filter((v) => !known.includes(v))
        .map(
        (v) => `${v.impact} · ${v.id}: ${v.help} (${v.nodes.length}) → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`,
      )
      expect(summary, 'нарушения доступности').toEqual([])
    })
  }
})

test.describe('Клавиатура: фокус виден', () => {
  for (const screen of ALL_SCREENS) {
    test(`экран «${screen}»`, async ({ page }) => {
      await gotoScreen(page, screen)
      await settle(page)
      const invisible: string[] = []
      const visited = new Set<string>()
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press('Tab')
        const info = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null
          if (!el || el === document.body) return null
          const cs = getComputedStyle(el)
          const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2
          const shadow = cs.boxShadow !== 'none' && /\d+px/.test(cs.boxShadow) && el.matches(':focus-visible')
          const name = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 24) || el.tagName
          return { name, key: `${el.tagName}|${name}|${el.className}`, visible: outline || shadow, isRange: el instanceof HTMLInputElement && el.type === 'range' }
        })
        if (!info) continue
        if (visited.has(info.key)) break // обошли круг
        visited.add(info.key)
        let visible = info.visible
        if (!visible && info.isRange) {
          // обводка у ползунка рисуется на «ручке» (псевдоэлемент), стили которого из скрипта не прочитать:
          // сравниваем картинку ползунка с фокусом и без него
          const el = await page.evaluateHandle(() => document.activeElement as HTMLElement)
          const box = (await el.asElement()!.boundingBox())!
          const clip = { x: Math.max(0, box.x - 10), y: Math.max(0, box.y - 10), width: box.width + 20, height: box.height + 20 }
          const focused = await page.screenshot({ clip })
          await el.evaluate((e) => e.blur())
          const plain = await page.screenshot({ clip })
          await el.evaluate((e) => e.focus())
          visible = !focused.equals(plain)
        }
        if (!visible) invisible.push(info.name)
      }
      expect(visited.size, 'до чего-то вообще можно дотабаться').toBeGreaterThan(0)
      expect(invisible, 'элементы в фокусе без видимой обводки').toEqual([])
    })
  }
})

test.describe('Клавиатура: работа без мыши', () => {
  test('переключатель будильника включается пробелом и Enter', async ({ page }) => {
    await gotoScreen(page, 'alarms')
    const toggle = page.getByRole('switch', { name: /Подъём/ })
    await toggle.focus()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Space')
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  test('нижняя навигация доступна с клавиатуры', async ({ page }) => {
    await gotoScreen(page, 'home')
    await page.getByRole('link', { name: 'Покой' }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/calm$/)
  })

  test('текущий экран в навигации отмечен для скринридера', async ({ page }) => {
    await gotoScreen(page, 'calm')
    await expect(page.getByRole('link', { name: 'Покой' })).toHaveAttribute('aria-current', 'page')
  })
})

test.describe('prefers-reduced-motion', () => {
  const infinite = () =>
    document.getAnimations().filter((a) => {
      const t = a.effect?.getTiming()
      return t?.iterations === Infinity && a.playState === 'running'
    }).length

  test('без настройки анимации Мими идут (проверка самого теста)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await gotoScreen(page, 'home')
    await settle(page)
    expect(await page.evaluate(infinite)).toBeGreaterThan(0)
  })

  for (const screen of ['home', 'alarms', 'calm', 'sleep', 'session', 'ring'] as const) {
    test(`«${screen}»: бесконечных анимаций нет`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await gotoScreen(page, screen)
      await settle(page)
      const running = await page.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations === Infinity && a.playState === 'running')
          .map((a) => (a as CSSAnimation).animationName ?? a.constructor.name),
      )
      expect(running, 'бесконечные анимации при «уменьшить движение»').toEqual([])
    })
  }

  test('на экране сессии круг дыхания не мешает: лепестки не падают', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await gotoScreen(page, 'session')
    await settle(page)
    const moving = await page.evaluate(
      () => document.getAnimations().filter((a) => (a.effect?.getTiming().duration as number) > 0 && a.playState === 'running' && /petal|fall/i.test((a as CSSAnimation).animationName ?? '')).length,
    )
    expect(moving).toBe(0)
  })
})
