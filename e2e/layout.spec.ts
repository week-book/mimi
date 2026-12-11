import { test, expect, gotoScreen, settle, ALL_SCREENS, NAV_SCREENS, type ScreenName } from './helpers/fixtures'
import { scaleText } from './helpers/textScale'

/**
 * Адаптивность. Каждый тест идёт на всех пяти проектах (Pixel 7, iPhone 14, iPad Pro 11,
 * Desktop Chrome, 320×640), поэтому «на каждом экране и каждом размере» получается само.
 */

/** Элементы, которые вылезают за правый или левый край окна (кроме декоративных и прокручиваемых) */
async function horizontalOverflow(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const root = document.documentElement
    const vw = root.clientWidth
    const offenders: string[] = []
    for (const el of document.querySelectorAll('main *')) {
      if (el.closest('[aria-hidden="true"]') || el.closest('svg')) continue // декор: лепестки, пятна, свечение
      if (el.closest('.wheel__list')) continue // барабан прокручивается внутри себя
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      if (r.right > vw + 1 || r.left < -1) {
        offenders.push(`${el.tagName.toLowerCase()}.${(el as HTMLElement).className} [${Math.round(r.left)}…${Math.round(r.right)} из ${vw}]`)
      }
    }
    return {
      scrollWidth: root.scrollWidth,
      clientWidth: vw,
      bodyScrollWidth: document.body.scrollWidth,
      offenders: offenders.slice(0, 8),
    }
  })
}

test.describe('Нет горизонтального скролла', () => {
  for (const screen of ALL_SCREENS) {
    test(`экран «${screen}»`, async ({ page }) => {
      await gotoScreen(page, screen)
      await settle(page)
      const o = await horizontalOverflow(page)
      expect(o.scrollWidth, `scrollWidth ${o.scrollWidth} > clientWidth ${o.clientWidth}`).toBeLessThanOrEqual(o.clientWidth)
      expect(o.bodyScrollWidth).toBeLessThanOrEqual(o.clientWidth)
      expect(o.offenders, 'элементы за краем экрана').toEqual([])
    })
  }
})

test.describe('Ландшафтная ориентация', () => {
  // В манифесте portrait, но в браузере телефон повернуть можно: ничего не должно ломаться,
  // а все кнопки должны оставаться достижимыми прокруткой.
  for (const screen of ALL_SCREENS) {
    test(`экран «${screen}»`, async ({ page }, info) => {
      test.skip(info.project.name === 'desktop-chrome', 'на десктопе повернуть экран нельзя')
      const { width, height } = page.viewportSize()!
      await page.setViewportSize({ width: Math.max(width, height), height: Math.min(width, height) })
      await gotoScreen(page, screen)
      await settle(page)
      const o = await horizontalOverflow(page)
      expect(o.scrollWidth).toBeLessThanOrEqual(o.clientWidth)
      expect(o.offenders).toEqual([])

      // главная кнопка экрана достижима: её можно прокрутить в видимую область и нажать
      const primary: Partial<Record<ScreenName, string>> = {
        'alarm-new': 'Сохранить',
        'alarm-edit': 'Сохранить',
        calm: 'Начать',
        session: 'Отмена',
        ring: 'Проснулась',
      }
      if (primary[screen]) {
        const btn = page.getByRole('button', { name: primary[screen]! })
        await btn.scrollIntoViewIfNeeded()
        await expect(btn).toBeInViewport()
      }
      // нижняя навигация, если она есть, остаётся внутри экрана
      if (NAV_SCREENS.includes(screen)) {
        const box = (await page.getByRole('navigation', { name: 'Основная навигация' }).boundingBox())!
        expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1)
      }
    })
  }
})

test.describe('Нижняя навигация', () => {
  for (const screen of NAV_SCREENS) {
    test(`на «${screen}» не закрывает последний элемент`, async ({ page }) => {
      await gotoScreen(page, screen)
      await settle(page)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await settle(page)
      const nav = (await page.getByRole('navigation', { name: 'Основная навигация' }).boundingBox())!
      // последний видимый «настоящий» элемент страницы
      const bottom = await page.evaluate(() => {
        const items = [...document.querySelectorAll('main > *, main li, main article')].filter((el) => {
          const r = el.getBoundingClientRect()
          return r.height > 0 && getComputedStyle(el).position !== 'fixed' && !el.closest('[aria-hidden="true"]') && !el.matches('[aria-hidden="true"]')
        })
        return Math.max(...items.map((el) => el.getBoundingClientRect().bottom))
      })
      expect(bottom, `контент заканчивается на ${Math.round(bottom)}, а навигация начинается на ${Math.round(nav.y)}`).toBeLessThanOrEqual(nav.y + 1)
    })
  }

  test('кнопка «+» не налезает на навигацию и остаётся у края колонки', async ({ page }) => {
    await gotoScreen(page, 'alarms')
    await settle(page)
    const fab = (await page.getByRole('link', { name: 'Добавить будильник' }).boundingBox())!
    const nav = (await page.getByRole('navigation', { name: 'Основная навигация' }).boundingBox())!
    expect(fab.y + fab.height).toBeLessThanOrEqual(nav.y)
    const vw = page.viewportSize()!.width
    const columnRight = (vw + Math.min(vw, 480)) / 2
    expect(fab.x + fab.width).toBeLessThanOrEqual(columnRight + 1)
    expect(fab.x).toBeGreaterThanOrEqual(0)
  })

  test('на широком экране навигация не растягивается и стоит по центру', async ({ page }, info) => {
    test.skip(!['desktop-chrome', 'ipad-pro-11'].includes(info.project.name), 'только широкие экраны')
    await gotoScreen(page, 'home')
    await settle(page)
    const nav = (await page.getByRole('navigation', { name: 'Основная навигация' }).boundingBox())!
    const vw = page.viewportSize()!.width
    expect(nav.width).toBeLessThanOrEqual(448 + 1)
    expect(Math.abs(nav.x + nav.width / 2 - vw / 2)).toBeLessThanOrEqual(2)
  })
})

test.describe('Области нажатия не меньше 44×44', () => {
  // ИЗВЕСТНЫЙ БАГ (находка Спринта 14): переключатель ToggleSwitch везде 50×30 px, а кнопки дней
  // недели на узких экранах уже 44 px. Экраны с такими элементами помечены `fail`: когда
  // область нажатия расширят (без изменения вида, например псевдоэлементом), Playwright сообщит,
  // что тест «неожиданно прошёл», и пометку надо снять.
  const KNOWN: ScreenName[] = ['alarms', 'alarm-new', 'alarm-edit', 'calm', 'settings']
  for (const screen of ALL_SCREENS) {
    test(`экран «${screen}»`, async ({ page }) => {
      if (KNOWN.includes(screen) && !process.env.MIMI_STRICT_TAP) test.fail(true, 'переключатели 50×30 и узкие кнопки дней')
      await gotoScreen(page, screen)
      await settle(page)
      const small = await page.evaluate(() => {
        const out: string[] = []
        for (const el of document.querySelectorAll('button, a[href], [role="switch"], [role="spinbutton"], input')) {
          const r = el.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) continue
          if (getComputedStyle(el).visibility === 'hidden') continue
          if (r.width < 43.5 || r.height < 43.5) {
            const name = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 24) || el.tagName
            out.push(`${name}: ${Math.round(r.width)}×${Math.round(r.height)}`)
          }
        }
        return out
      })
      expect(small, 'слишком маленькие области нажатия').toEqual([])
    })
  }
})

/**
 * Известные поломки при увеличенном шрифте (Спринт 13: «при 200% вёрстка ломается», пункт бэклога).
 * Здесь записано то, что тесты Спринта 14 показали на самом деле:
 *  - 200%: на телефонах ломаются «Часы», «Будильники», «Звонок», «Сессия» (а на 320 px почти всё);
 *  - «Сессия» ломается уже при 130% (крупное название фазы и счётчик);
 *  - на экране шириной 320 px при 130% и 150% ломаются «Часы», «Будильники», «Сессия»;
 *  - «Часы» при 150% ломаются на экране уже 400 px (iPhone 14: нужно 399 px, есть 390);
 *  - на 200% на телефоне до «Нового будильника» не добраться: кнопку «+» перекрывает текст пустого списка.
 * Такие случаи не валят прогон, а попадают в отчёт аннотацией `known-issue` с деталями и скриншотом.
 * Всё остальное (например, 130% и 150% на обычном телефоне) проверяется жёстко.
 * После исправления бэклога запускай с MIMI_STRICT_FONT=1: тогда известные поломки тоже станут ошибками.
 */
function knownFontIssue(factor: number, screen: ScreenName, width: number): boolean {
  if (width >= 480) return false // колонка приложения ограничена 480 px: на планшете и десктопе окно не переполняется
  if (factor >= 2) return true
  if (screen === 'session') return true
  // «Часам» при 150% нужно ~399 px (крупные цифры времени): не помещаются на iPhone (390) и уже
  if (screen === 'home' && factor >= 1.5 && width < 400) return true
  return width < 360
}

test.describe('Увеличенный шрифт (приближение к системному размеру на Android)', () => {
  // ВАЖНО: это не настоящий системный размер, а умножение размера текста на коэффициент.
  // Настоящий 200% проверяется на телефоне (чек-лист Спринта 13). Тест нужен, чтобы видеть,
  // какие экраны ломаются, и чтобы исправление можно было проверять без телефона.
  test.slow() // каждый проход переписывает размеры сотен элементов
  for (const factor of [1.3, 1.5, 2]) {
    for (const screen of ALL_SCREENS) {
      test(`${Math.round(factor * 100)}%: «${screen}»`, async ({ page }, info) => {
        const known = knownFontIssue(factor, screen, page.viewportSize()!.width) && !process.env.MIMI_STRICT_FONT
        await scaleText(page, factor)
        try {
          await gotoScreen(page, screen)
        } catch (e) {
          // Например, кнопку «+» перекрыл текст пустого списка: человек до экрана тоже не дойдёт
          if (!known) throw e
          info.annotations.push({ type: 'known-issue: ломается', description: `до экрана не добраться: ${String(e).split('\n')[0]}` })
          await info.attach('screen-unreachable', { body: await page.screenshot(), contentType: 'image/png' })
          return
        }
        await settle(page)
        await page.waitForTimeout(200) // дать наблюдателю пересчитать размеры нового экрана
        await info.attach(`${screen}-${Math.round(factor * 100)}`, {
          body: await page.screenshot({ fullPage: true }),
          contentType: 'image/png',
        })

        const o = await horizontalOverflow(page)
        const problems: string[] = []
        if (o.scrollWidth > o.clientWidth) problems.push(`горизонтальный скролл: ${o.scrollWidth} > ${o.clientWidth}`)
        if (o.offenders.length) problems.push(`за краем экрана: ${o.offenders.join('; ')}`)

        // текст не обрезан: у блока без многоточия содержимое помещается
        const clipped = await page.evaluate(() => {
          const out: string[] = []
          for (const el of document.querySelectorAll<HTMLElement>('main *')) {
            if (el.closest('[aria-hidden="true"]') || el.closest('svg') || el.closest('.wheel__list')) continue
            const cs = getComputedStyle(el)
            if (cs.textOverflow === 'ellipsis') continue // обрезка с многоточием задумана (длинные названия)
            if (!el.textContent?.trim() || el.children.length > 0) continue
            if (['hidden', 'clip'].includes(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
              out.push(`${el.className}: ${el.scrollWidth} > ${el.clientWidth}`)
            }
          }
          return out
        })
        if (clipped.length) problems.push(`текст обрезан: ${clipped.join('; ')}`)

        if (known) {
          info.annotations.push({
            type: problems.length ? 'known-issue: ломается' : 'known-issue: уже в порядке',
            description: problems.join(' | ') || 'проблем не найдено',
          })
        } else {
          expect(problems, 'вёрстка при увеличенном шрифте').toEqual([])
        }
      })
    }
  }
})
