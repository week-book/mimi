// Карта «Назад» из макета (Спринт 17, «Карта навигации»). Чистая функция: что делать на аппаратной кнопке
// «Назад» на Android, зная только путь экрана. Сессию дыхания и звонок разбирают их собственные обработчики.
export type BackAction =
  | { type: 'go'; to: string } // перейти на родителя
  | { type: 'exit' } // выйти из приложения (единственное место: «Часы»)
  | { type: 'stay' } // ничего не делать

// вкладки: «Назад» ведёт на «Часы», а не на ту вкладку, где были раньше (история вкладок не копится)
const TABS = ['/alarm', '/timer', '/calm']

export function resolveBack(path: string): BackAction {
  const p = path.length > 1 ? path.replace(/\/+$/, '') : path
  if (p === '/') return { type: 'exit' }
  // звонок закрывается только своими кнопками, «Назад» его не закрывает
  if (p === '/ring' || p === '/timer-ring') return { type: 'stay' }
  // редактор будильника: как «Отмена», несохранённое не записывается
  if (p.startsWith('/alarm/')) return { type: 'go', to: '/alarm' }
  if (TABS.includes(p)) return { type: 'go', to: '/' }
  // «Настройки», сессия дыхания при отсутствии своего обработчика и любой неизвестный экран
  if (p === '/session') return { type: 'go', to: '/calm' }
  return { type: 'go', to: '/' }
}
