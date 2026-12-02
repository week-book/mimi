// Общая схема для хранилищ на localStorage (список будильников, настройки «Покоя», настройки «Сна»).
// В Capacitor это localStorage самого приложения, он переживает перезапуск.

export interface JsonStorage {
  /**
   * Один раз за жизнь модуля читает сохранённый объект и отдаёт его в `apply`.
   * Данным не доверяем: `apply` сам проверяет каждое поле, а любая ошибка (хранилище недоступно,
   * не JSON, не объект, исключение внутри `apply`) глотается, и приложение остаётся на значениях по умолчанию.
   */
  loadOnce<T extends object = Record<string, unknown>>(apply: (saved: Partial<T>) => void): void
  /** Пишет значение как JSON. Если хранилище недоступно (приватный режим, квота), молча ничего не делает. */
  save(value: unknown): void
  /** Для тестов: следующий `loadOnce` снова прочитает хранилище */
  reset(): void
}

export function createJsonStorage(key: string): JsonStorage {
  let loaded = false

  return {
    loadOnce(apply) {
      if (loaded || typeof window === 'undefined') return
      loaded = true
      try {
        const raw = window.localStorage.getItem(key)
        if (!raw) return
        const saved: unknown = JSON.parse(raw)
        if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) return
        apply(saved)
      } catch {
        // повреждённые данные: остаёмся на значениях по умолчанию
      }
    },

    save(value) {
      if (typeof window === 'undefined') return
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // хранилище недоступно: данные живут до закрытия приложения
      }
    },

    reset() {
      loaded = false
    },
  }
}
