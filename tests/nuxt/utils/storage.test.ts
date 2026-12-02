import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'
import { createJsonStorage } from '~/utils/storage'

const KEY = 'mimi:test:v1'
let ls: FakeStorage

beforeEach(() => {
  ls = installFakeStorage()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createJsonStorage: loadOnce', () => {
  it('отдаёт сохранённый объект в apply', () => {
    ls.seed(KEY, { a: 1, b: 'x' })
    const apply = vi.fn()
    createJsonStorage(KEY).loadOnce(apply)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply).toHaveBeenCalledWith({ a: 1, b: 'x' })
  })

  it('читает хранилище только один раз', () => {
    ls.seed(KEY, { a: 1 })
    const s = createJsonStorage(KEY)
    const apply = vi.fn()
    s.loadOnce(apply)
    s.loadOnce(apply)
    s.loadOnce(apply)
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('пустое хранилище: apply не зовётся, но «прочитано» отмечается', () => {
    const s = createJsonStorage(KEY)
    const apply = vi.fn()
    s.loadOnce(apply)
    ls.seed(KEY, { a: 1 })
    s.loadOnce(apply)
    expect(apply).not.toHaveBeenCalled()
  })

  it.each([
    ['не JSON', 'это не json'],
    ['обрезанный JSON', '{"a":1,'],
    ['null', 'null'],
    ['число', '42'],
    ['строка', '"привет"'],
    ['булево', 'true'],
    ['массив', '[1,2,3]'],
    ['пустая строка', ''],
  ])('%s: apply не зовётся, исключения нет', (_name, raw) => {
    ls.seed(KEY, raw)
    const apply = vi.fn()
    expect(() => createJsonStorage(KEY).loadOnce(apply)).not.toThrow()
    expect(apply).not.toHaveBeenCalled()
  })

  it('getItem бросает исключение: apply не зовётся, исключения нет', () => {
    ls.seed(KEY, { a: 1 })
    ls.failGet = true
    const apply = vi.fn()
    expect(() => createJsonStorage(KEY).loadOnce(apply)).not.toThrow()
    expect(apply).not.toHaveBeenCalled()
  })

  it('исключение внутри apply глотается (битое поле не должно ломать экран)', () => {
    ls.seed(KEY, { a: 1 })
    const apply = vi.fn(() => {
      throw new TypeError('внутри apply')
    })
    expect(() => createJsonStorage(KEY).loadOnce(apply)).not.toThrow()
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('после исключения повторного чтения нет', () => {
    ls.seed(KEY, { a: 1 })
    const s = createJsonStorage(KEY)
    const apply = vi.fn(() => {
      throw new Error('x')
    })
    s.loadOnce(apply)
    s.loadOnce(apply)
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('разные ключи не мешают друг другу', () => {
    ls.seed('k1', { n: 1 })
    ls.seed('k2', { n: 2 })
    const a = vi.fn()
    const b = vi.fn()
    createJsonStorage('k1').loadOnce(a)
    createJsonStorage('k2').loadOnce(b)
    expect(a).toHaveBeenCalledWith({ n: 1 })
    expect(b).toHaveBeenCalledWith({ n: 2 })
  })
})

describe('createJsonStorage: reset', () => {
  it('после reset следующий loadOnce читает хранилище заново', () => {
    ls.seed(KEY, { a: 1 })
    const s = createJsonStorage(KEY)
    const apply = vi.fn()
    s.loadOnce(apply)
    ls.seed(KEY, { a: 2 })
    s.reset()
    s.loadOnce(apply)
    expect(apply).toHaveBeenCalledTimes(2)
    expect(apply).toHaveBeenLastCalledWith({ a: 2 })
  })
})

describe('createJsonStorage: save', () => {
  it('пишет значение как JSON под своим ключом', () => {
    createJsonStorage(KEY).save({ a: [1, 2], b: 'x' })
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ a: [1, 2], b: 'x' })
  })

  it('перезаписывает прежнее значение', () => {
    const s = createJsonStorage(KEY)
    s.save({ a: 1 })
    s.save({ a: 2 })
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ a: 2 })
  })

  it('setItem бросает исключение: исключения нет, старое значение цело', () => {
    const s = createJsonStorage(KEY)
    s.save({ a: 1 })
    ls.failSet = true
    expect(() => s.save({ a: 2 })).not.toThrow()
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ a: 1 })
  })

  it('круг: записали, новый экземпляр прочитал то же самое', () => {
    createJsonStorage(KEY).save({ list: [1, 2, 3], on: true })
    const apply = vi.fn()
    createJsonStorage(KEY).loadOnce(apply)
    expect(apply).toHaveBeenCalledWith({ list: [1, 2, 3], on: true })
  })
})
