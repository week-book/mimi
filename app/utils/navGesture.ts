// Скольжение по нижней панели: куда попал палец. Чистые функции, координаты окна (clientX/clientY).

export interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

/** Ширина полосы у боковых краёв, где Android ловит системный жест «Назад» */
export const SYSTEM_EDGE_PX = 24

/**
 * Номер вкладки под пальцем. `null`: палец за пределами панели (отпускание ничего не меняет).
 * Внутри панели ответ есть всегда: поля и зазоры достаются ближайшей по горизонтали вкладке.
 */
export function tabAtPoint(x: number, y: number, panel: Box, tabs: Box[]): number | null {
  if (x < panel.left || x > panel.right || y < panel.top || y > panel.bottom) return null
  let best: number | null = null
  let bestDistance = Infinity
  tabs.forEach((tab, i) => {
    const distance = Math.abs(x - (tab.left + tab.right) / 2)
    if (distance < bestDistance) {
      best = i
      bestDistance = distance
    }
  })
  return best
}

/** Левый край подсветки: центр под пальцем, но не дальше крайних вкладок */
export function pillLeft(x: number, width: number, first: Box, last: Box): number {
  return Math.min(Math.max(x - width / 2, first.left), last.right - width)
}

/** Касание началось у края экрана: скольжение не начинаем, чтобы не спорить с системным «Назад» */
export function startsAtSystemEdge(x: number, viewportWidth: number): boolean {
  return x < SYSTEM_EDGE_PX || x > viewportWidth - SYSTEM_EDGE_PX
}
