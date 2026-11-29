import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useWakeLock } from '~/composables/useWakeLock'

// Поддельный Screen Wake Lock: «замок» можно снять так, как это делает браузер (вкладка ушла в фон).
class FakeSentinel {
  released = false
  private listeners: (() => void)[] = []
  addEventListener(_type: string, cb: () => void) {
    this.listeners.push(cb)
  }
  release = vi.fn(async () => {
    this.released = true
    this.listeners.forEach((cb) => cb())
  })
  /** Браузер сам снял замок */
  releasedByBrowser() {
    this.released = true
    this.listeners.forEach((cb) => cb())
  }
}

let sentinels: FakeSentinel[]
let request: ReturnType<typeof vi.fn>
let mounted: VueWrapper[] = []

function installWakeLock() {
  sentinels = []
  request = vi.fn(async () => {
    const s = new FakeSentinel()
    sentinels.push(s)
    return s
  })
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true, writable: true })
}

function removeWakeLock() {
  // @ts-expect-error: убираем свойство, которое сами добавили
  delete navigator.wakeLock
}

/** useWakeLock подписывается на onUnmounted, поэтому живёт только внутри компонента */
function mountLock() {
  let lock!: ReturnType<typeof useWakeLock>
  const wrapper = mount(
    defineComponent({
      setup() {
        lock = useWakeLock()
        return () => h('div')
      },
    }),
  )
  mounted.push(wrapper)
  return { lock, wrapper }
}

const visibility = (state: 'visible' | 'hidden') => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  mounted = []
  installWakeLock()
})

afterEach(() => {
  mounted.forEach((w) => w.unmount())
  vi.restoreAllMocks()
  removeWakeLock()
})

describe('useWakeLock', () => {
  it('поддерживается, если у navigator есть wakeLock', () => {
    expect(mountLock().lock.isSupported).toBe(true)
  })

  it('не поддерживается: enable и disable тихо ничего не делают', async () => {
    removeWakeLock()
    const { lock } = mountLock()
    expect(lock.isSupported).toBe(false)
    await expect(lock.enable()).resolves.toBeUndefined()
    await expect(lock.disable()).resolves.toBeUndefined()
    expect(lock.isActive.value).toBe(false)
  })

  it('enable берёт замок экрана', async () => {
    const { lock } = mountLock()
    expect(lock.isActive.value).toBe(false)
    await lock.enable()
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('screen')
    expect(lock.isActive.value).toBe(true)
  })

  it('повторный enable второй замок не просит', async () => {
    const { lock } = mountLock()
    await lock.enable()
    await lock.enable()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('disable отпускает замок', async () => {
    const { lock } = mountLock()
    await lock.enable()
    await lock.disable()
    expect(sentinels[0]!.release).toHaveBeenCalledTimes(1)
    expect(lock.isActive.value).toBe(false)
  })

  it('disable без enable не падает и ничего не отпускает', async () => {
    const { lock } = mountLock()
    await expect(lock.disable()).resolves.toBeUndefined()
    expect(request).not.toHaveBeenCalled()
  })

  it('после disable и enable замок берётся заново', async () => {
    const { lock } = mountLock()
    await lock.enable()
    await lock.disable()
    await lock.enable()
    expect(request).toHaveBeenCalledTimes(2)
    expect(lock.isActive.value).toBe(true)
  })

  it('браузер снял замок (вкладка в фон): isActive гаснет, а при возвращении замок берётся заново', async () => {
    const { lock } = mountLock()
    await lock.enable()
    sentinels[0]!.releasedByBrowser()
    expect(lock.isActive.value).toBe(false)

    visibility('hidden')
    await flush()
    expect(request).toHaveBeenCalledTimes(1) // в фоне не просим

    visibility('visible')
    await flush()
    expect(request).toHaveBeenCalledTimes(2)
    expect(lock.isActive.value).toBe(true)
  })

  it('если сессию уже закончили (disable), при возвращении на вкладку замок не берётся', async () => {
    const { lock } = mountLock()
    await lock.enable()
    await lock.disable()
    visibility('visible')
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('если замок и так держится, возвращение на вкладку второго не просит', async () => {
    const { lock } = mountLock()
    await lock.enable()
    visibility('visible')
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('до enable возвращение на вкладку замок не берёт', async () => {
    mountLock()
    visibility('visible')
    await flush()
    expect(request).not.toHaveBeenCalled()
  })

  it('отказ браузера: не падаем, пишем в консоль, замок не активен', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    request.mockRejectedValue(new DOMException('вкладка не видна', 'NotAllowedError'))
    const { lock } = mountLock()
    await expect(lock.enable()).resolves.toBeUndefined()
    expect(lock.isActive.value).toBe(false)
    expect(err).toHaveBeenCalledTimes(1)
  })

  it('после отказа следующая попытка (возвращение на вкладку) может получить замок', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    request.mockRejectedValueOnce(new DOMException('вкладка не видна', 'NotAllowedError'))
    const { lock } = mountLock()
    await lock.enable()
    visibility('visible')
    await flush()
    expect(lock.isActive.value).toBe(true)
  })

  it('компонент ушёл со сцены: замок отпускается', async () => {
    const { lock, wrapper } = mountLock()
    await lock.enable()
    wrapper.unmount()
    await flush()
    expect(sentinels[0]!.release).toHaveBeenCalledTimes(1)
  })

  it('после ухода компонента подписка на видимость снята: замок сам не берётся', async () => {
    const { lock, wrapper } = mountLock()
    await lock.enable()
    wrapper.unmount()
    await flush()
    sentinels[0]!.releasedByBrowser()
    visibility('visible')
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
  })
})
