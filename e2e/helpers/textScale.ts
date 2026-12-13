import type { Page } from '@playwright/test'

/**
 * Приближение к системному размеру шрифта Android (textZoom в WebView): размер ТЕКСТА умножается
 * на коэффициент, а ширина окна и отступы остаются прежними. Браузерный зум не подходит: он
 * увеличивает всё и сужает окно, а при системном размере шрифта картинки и отступы не растут.
 *
 * Приложение задаёт размеры в px, поэтому rem-коэффициента мало: переписываем font-size у каждого
 * элемента. Чтобы унаследованный размер не умножался дважды, каждый проход делает три шага:
 * (1) снимает наши правки, (2) читает естественные размеры, (3) записывает размеры × коэффициент.
 * Новые элементы (после перехода на другой экран) подхватывает MutationObserver.
 * Ставить нужно ДО page.goto / gotoScreen.
 */
export async function scaleText(page: Page, factor: number) {
  await page.addInitScript((k) => {
    const MARK = 'data-e2e-font'
    const apply = () => {
      const all = [...document.querySelectorAll<HTMLElement>('body *')]
      for (const el of all) {
        if (el.hasAttribute(MARK)) {
          el.style.removeProperty('font-size')
          el.removeAttribute(MARK)
        }
      }
      // естественные размеры считаем целиком до записи: порядок обхода тогда не важен
      const natural = all.map((el) => parseFloat(getComputedStyle(el).fontSize))
      all.forEach((el, i) => {
        el.style.setProperty('font-size', `${(natural[i]! * k).toFixed(2)}px`, 'important')
        el.setAttribute(MARK, '')
      })
    }
    let queued = false
    const schedule = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        observer.disconnect()
        apply()
        observer.observe(document.documentElement, { subtree: true, childList: true })
      })
    }
    const observer = new MutationObserver(schedule)
    document.addEventListener('DOMContentLoaded', () => {
      // с `transition: font-size` размер читался бы посреди перехода и умножался повторно
      const still = document.createElement('style')
      still.textContent = '*, *::before, *::after { transition: none !important; }'
      document.head.append(still)
      apply()
      observer.observe(document.documentElement, { subtree: true, childList: true })
    })
  }, factor)
}
