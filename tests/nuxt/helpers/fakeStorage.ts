import { expect, vi } from 'vitest'

/**
 * localStorage в памяти, который можно «сломать» (как в приватном режиме или при переполнении квоты).
 *
 * Зачем свой, а не happy-dom: спай на `Storage.prototype` там перестаёт перехватывать вызовы после
 * первого обращения, а спай на сам `localStorage` протекает между тестами. Свой объект ставится
 * через vi.stubGlobal и снимается через vi.unstubAllGlobals() в afterEach.
 */
export class FakeStorage implements Storage {
  private map = new Map<string, string>()
  failGet = false
  failSet = false

  get length() {
    return this.map.size
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(key: string) {
    if (this.failGet) throw new DOMException('хранилище недоступно', 'SecurityError')
    return this.map.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.failSet) throw new DOMException('квота исчерпана', 'QuotaExceededError')
    this.map.set(key, String(value))
  }
  removeItem(key: string) {
    this.map.delete(key)
  }
  clear() {
    this.map.clear()
  }
  /** Ключи без обращения к getItem (его можно «сломать») */
  keys() {
    return [...this.map.keys()]
  }
  /** Положить значение в обход failSet: подготовка данных теста */
  seed(key: string, value: unknown) {
    this.map.set(key, typeof value === 'string' ? value : JSON.stringify(value))
  }
  /** Прочитать в обход failGet */
  peek(key: string) {
    return this.map.get(key) ?? null
  }
}

/** Ставит новое пустое хранилище на место localStorage и убеждается, что код приложения видит именно его */
export function installFakeStorage(): FakeStorage {
  const fake = new FakeStorage()
  vi.stubGlobal('localStorage', fake)
  expect(window.localStorage).toBe(fake)
  return fake
}
