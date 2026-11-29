import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import type { Ref } from 'vue'
import { mount } from '@vue/test-utils'

// useNow хранит общий тик и счётчик пользователей на уровне модуля,
// поэтому на каждый тест берём свежую копию модуля.
type UseNow = typeof import('~/composables/useNow').useNow

async function fresh(): Promise<UseNow> {
  vi.resetModules()
  return (await import('~/composables/useNow')).useNow
}

/**
 * Монтирует компонент, который вызывает useNow внутри setup (там работают onMounted и onBeforeUnmount).
 * `initial`: что лежало в ref до монтирования.
 */
function mountNow(useNow: UseNow) {
  let now!: Ref<Date | null>
  let initial: Date | null | undefined
  const wrapper = mount(
    defineComponent({
      setup() {
        now = useNow()
        initial = now.value
        return () => h('div')
      },
    }),
  )
  return { wrapper, now, initial }
}

const T0 = '2026-03-10T12:00:00.000Z'
const ms = (iso: string) => new Date(iso).getTime()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(T0))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useNow', () => {
  it('до монтирования время null (серверный HTML и клиент совпадают), таймера нет', async () => {
    const useNow = await fresh()
    const { initial, wrapper } = mountNow(useNow)
    expect(initial).toBeNull()
    wrapper.unmount()
  })

  it('после монтирования сразу есть текущий момент и заведён один таймер', async () => {
    const useNow = await fresh()
    expect(vi.getTimerCount()).toBe(0)
    const { now, wrapper } = mountNow(useNow)
    expect(now.value!.getTime()).toBe(ms(T0))
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
  })

  it('один общий тик на всех: два компонента, один таймер и один и тот же ref', async () => {
    const useNow = await fresh()
    const a = mountNow(useNow)
    const b = mountNow(useNow)
    expect(vi.getTimerCount()).toBe(1)
    expect(a.now).toBe(b.now)
    a.wrapper.unmount()
    b.wrapper.unmount()
  })

  it('следующий тик на границе секунды, плюс 5 мс запаса', async () => {
    const useNow = await fresh()
    // 12:00:00.300 → до границы 700 мс, плюс 5
    vi.setSystemTime(new Date('2026-03-10T12:00:00.300Z'))
    const { now, wrapper } = mountNow(useNow)
    expect(now.value!.getTime()).toBe(ms('2026-03-10T12:00:00.300Z'))

    vi.advanceTimersByTime(704)
    expect(now.value!.getTime()).toBe(ms('2026-03-10T12:00:00.300Z'))
    vi.advanceTimersByTime(1)
    expect(now.value!.getTime()).toBe(ms('2026-03-10T12:00:01.005Z'))
    wrapper.unmount()
  })

  it('дальше тикает раз в секунду без «плавания»: всегда 5 мс после границы', async () => {
    const useNow = await fresh()
    const { now, wrapper } = mountNow(useNow)
    vi.advanceTimersByTime(1005) // первый тик: запуск был ровно на границе секунды
    expect(now.value!.getMilliseconds()).toBe(5)
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(1000)
      expect(now.value!.getMilliseconds()).toBe(5)
    }
    expect(now.value!.getTime()).toBe(ms('2026-03-10T12:00:06.005Z'))
    wrapper.unmount()
  })

  it('каждый тик отдаёт новый объект Date, а не тот же самый', async () => {
    const useNow = await fresh()
    const { now, wrapper } = mountNow(useNow)
    const first = now.value
    vi.advanceTimersByTime(1005)
    expect(now.value).not.toBe(first)
    wrapper.unmount()
  })

  it('компонент, пришедший позже, сразу видит время и не заводит второй таймер', async () => {
    const useNow = await fresh()
    const a = mountNow(useNow)
    vi.advanceTimersByTime(3005)
    const before = a.now.value
    const b = mountNow(useNow)
    expect(b.now.value).toBe(before) // `??=`: уже заполненное не трогаем
    expect(vi.getTimerCount()).toBe(1)
    a.wrapper.unmount()
    b.wrapper.unmount()
  })

  it('пока кто-то ещё смотрит на часы, таймер живёт', async () => {
    const useNow = await fresh()
    const a = mountNow(useNow)
    const b = mountNow(useNow)
    a.wrapper.unmount()
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(2005)
    expect(vi.getTimerCount()).toBe(1)
    expect(b.now.value!.getTime()).toBe(ms('2026-03-10T12:00:02.005Z'))
    b.wrapper.unmount()
  })

  it('после ухода последнего пользователя таймер останавливается', async () => {
    const useNow = await fresh()
    const a = mountNow(useNow)
    const b = mountNow(useNow)
    a.wrapper.unmount()
    b.wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('после остановки время больше не обновляется', async () => {
    const useNow = await fresh()
    const { now, wrapper } = mountNow(useNow)
    vi.advanceTimersByTime(1005)
    wrapper.unmount()
    const frozen = now.value
    vi.advanceTimersByTime(10_000)
    expect(now.value).toBe(frozen)
  })

  it('новый пользователь после полной остановки запускает тик заново', async () => {
    const useNow = await fresh()
    mountNow(useNow).wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    vi.setSystemTime(new Date('2026-03-10T12:05:00.000Z'))
    const second = mountNow(useNow)
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(1005)
    expect(second.now.value!.getTime()).toBe(ms('2026-03-10T12:05:01.005Z'))
    second.wrapper.unmount()
  })
})
