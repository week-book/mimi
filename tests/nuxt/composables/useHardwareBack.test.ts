import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import type { Router } from 'vue-router'

// Подмена Capacitor и плагина App: проверяем, что делает «Назад», а не сам Android.
const cap = vi.hoisted(() => ({
  platform: 'web',
  listener: null as null | (() => void),
  remove: vi.fn(),
  addListener: vi.fn(),
  exitApp: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => cap.platform !== 'web', getPlatform: () => cap.platform },
  registerPlugin: () => ({}),
}))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (name: string, cb: () => void) => {
      cap.addListener(name)
      cap.listener = cb
      return Promise.resolve({ remove: cap.remove })
    },
    exitApp: () => cap.exitApp(),
  },
}))

function fakeRouter(path: string) {
  const replace = vi.fn()
  return { router: { currentRoute: { value: { path } }, replace } as unknown as Router, replace }
}

afterEach(() => {
  stopHardwareBack()
  cap.platform = 'web'
  cap.listener = null
  vi.clearAllMocks()
})

describe('handleBack', () => {
  it('вкладка: replace на «Часы», приложение не закрывается', () => {
    const { router, replace } = fakeRouter('/calm')
    const exit = vi.fn()
    handleBack(router, exit)
    expect(replace).toHaveBeenCalledWith('/')
    expect(exit).not.toHaveBeenCalled()
  })

  it('редактор будильника: replace на список', () => {
    const { router, replace } = fakeRouter('/alarm/new')
    handleBack(router, vi.fn())
    expect(replace).toHaveBeenCalledWith('/alarm')
  })

  it('«Часы»: выход из приложения', () => {
    const { router, replace } = fakeRouter('/')
    const exit = vi.fn()
    handleBack(router, exit)
    expect(exit).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it('звонок: ничего не происходит', () => {
    const { router, replace } = fakeRouter('/ring')
    const exit = vi.fn()
    handleBack(router, exit)
    expect(replace).not.toHaveBeenCalled()
    expect(exit).not.toHaveBeenCalled()
  })

  it('обработчик страницы главнее карты; карта не срабатывает', () => {
    const handler = vi.fn(() => true)
    const wrapper = mount(
      defineComponent({
        setup() {
          useBackHandler(handler)
          return () => h('div')
        },
      }),
    )
    const { router, replace } = fakeRouter('/session')
    handleBack(router, vi.fn())
    expect(handler).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('обработчик ответил false: решает карта', () => {
    const wrapper = mount(
      defineComponent({
        setup() {
          useBackHandler(() => false)
          return () => h('div')
        },
      }),
    )
    const { router, replace } = fakeRouter('/session')
    handleBack(router, vi.fn())
    expect(replace).toHaveBeenCalledWith('/calm')
    wrapper.unmount()
  })

  it('после ухода страницы её обработчик больше не вызывается', () => {
    const handler = vi.fn(() => true)
    const wrapper = mount(
      defineComponent({
        setup() {
          useBackHandler(handler)
          return () => h('div')
        },
      }),
    )
    wrapper.unmount()
    expect(runBackHandlers()).toBe(false)
    expect(handler).not.toHaveBeenCalled()
  })

  it('последний зарегистрированный обработчик спрашивается первым', () => {
    const order: string[] = []
    const make = (name: string, result: boolean) =>
      mount(
        defineComponent({
          setup() {
            useBackHandler(() => (order.push(name), result))
            return () => h('div')
          },
        }),
      )
    const a = make('нижний', true)
    const b = make('верхний', false)
    expect(runBackHandlers()).toBe(true)
    expect(order).toEqual(['верхний', 'нижний'])
    a.unmount()
    b.unmount()
  })
})

describe('startHardwareBack', () => {
  it('в браузере слушатель не ставится', () => {
    cap.platform = 'web'
    startHardwareBack(fakeRouter('/').router)
    expect(cap.addListener).not.toHaveBeenCalled()
  })

  it('на iOS слушатель не ставится', () => {
    cap.platform = 'ios'
    startHardwareBack(fakeRouter('/').router)
    expect(cap.addListener).not.toHaveBeenCalled()
  })

  it('на Android один слушатель backButton, повторный запуск ничего не добавляет', () => {
    cap.platform = 'android'
    const { router } = fakeRouter('/')
    startHardwareBack(router)
    startHardwareBack(router)
    expect(cap.addListener).toHaveBeenCalledTimes(1)
    expect(cap.addListener).toHaveBeenCalledWith('backButton')
  })

  it('нажатие «Назад» на «Часах» выходит из приложения, на вкладке уводит на «Часы»', () => {
    cap.platform = 'android'
    const home = fakeRouter('/')
    startHardwareBack(home.router)
    cap.listener!()
    expect(cap.exitApp).toHaveBeenCalledTimes(1)

    stopHardwareBack()
    cap.exitApp.mockClear()
    const calm = fakeRouter('/calm')
    startHardwareBack(calm.router)
    cap.listener!()
    expect(calm.replace).toHaveBeenCalledWith('/')
    expect(cap.exitApp).not.toHaveBeenCalled()
  })

  it('stopHardwareBack снимает слушатель и разрешает запуск заново', async () => {
    cap.platform = 'android'
    startHardwareBack(fakeRouter('/').router)
    stopHardwareBack()
    await Promise.resolve()
    expect(cap.remove).toHaveBeenCalledTimes(1)
    startHardwareBack(fakeRouter('/').router)
    expect(cap.addListener).toHaveBeenCalledTimes(2)
  })
})
