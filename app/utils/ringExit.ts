// Что делать приложению после «Выключить» или «Отложить» на экране звонка (Спринт 22).
// Сворачиваем только если приложение открыл сам звонок: человек не был в нём и не открывал его сам.
// Если он пользовался приложением, остаёмся там, где он был.
export interface RingExitContext {
  /** кто звонил: Android (native) или сама страница в браузере (web) */
  source: 'native' | 'web'
  /** Android: приложение вынес на экран сам звонок, а не человек */
  openedByRing: boolean
}

export function shouldCloseAfterRing(ctx: RingExitContext): boolean {
  // вкладку браузера свернуть нельзя
  return ctx.source === 'native' && ctx.openedByRing
}
