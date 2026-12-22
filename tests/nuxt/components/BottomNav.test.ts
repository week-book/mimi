import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import BottomNav from '~/components/BottomNav.vue'
import { mountWithRouter } from '../helpers/mountWithRouter'

const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
mockNuxtImport('useUiSounds', () => () => sounds)

afterEach(async () => {
  vi.clearAllMocks()
  await useRouter().push('/')
})

type Wrapper = ReturnType<typeof mountWithRouter>
const links = (w: Wrapper) => w.findAll('a')
const active = (w: Wrapper) =>
  links(w)
    .filter((a) => a.classes().includes('router-link-exact-active'))
    .map((a) => a.text())

describe('BottomNav: ссылки', () => {
  it('четыре ссылки в порядке Часы, Будильник, Таймер, Покой', async () => {
    const w = mountWithRouter(BottomNav)
    expect(links(w).map((a) => a.text())).toEqual(['Часы', 'Будильник', 'Таймер', 'Покой'])
  })

  it('ведут на /, /alarm, /timer, /calm', async () => {
    const w = mountWithRouter(BottomNav)
    expect(links(w).map((a) => a.attributes('href'))).toEqual(['/', '/alarm', '/timer', '/calm'])
  })

  it('это nav с подписью, у каждой ссылки есть иконка, скрытая от скринридера', async () => {
    const w = mountWithRouter(BottomNav)
    expect(w.element.tagName).toBe('NAV')
    expect(w.attributes('aria-label')).toBe('Основная навигация')
    for (const a of links(w)) {
      const icon = a.find('svg')
      expect(icon.exists()).toBe(true)
      expect(icon.attributes('aria-hidden')).toBe('true')
    }
  })
})

describe('BottomNav: активная вкладка', () => {
  it('на главной активна только «Часы»', async () => {
    await useRouter().push('/')
    const w = mountWithRouter(BottomNav)
    expect(active(w)).toEqual(['Часы'])
  })

  it('на /alarm активен только «Будильник» (главная при этом не подсвечена)', async () => {
    await useRouter().push('/alarm')
    const w = mountWithRouter(BottomNav)
    expect(active(w)).toEqual(['Будильник'])
  })

  it('на /calm активен «Покой»', async () => {
    await useRouter().push('/calm')
    const calm = mountWithRouter(BottomNav)
    expect(active(calm)).toEqual(['Покой'])
  })

  it('при переходе подсветка переезжает на новую вкладку', async () => {
    await useRouter().push('/')
    const w = mountWithRouter(BottomNav)
    expect(active(w)).toEqual(['Часы'])
    await useRouter().push('/calm')
    await w.vm.$nextTick()
    expect(active(w)).toEqual(['Покой'])
  })

  // Активность считается «точно» (router-link-exact-active): на вложенных страницах вроде /alarm/3 вкладка
  // «Будильник» не подсвечена. Сегодня это ни на что не влияет, потому что у /alarm/[id] стоит hideNav
  // и панели там нет. Тест фиксирует поведение на случай, если появится вложенная страница с панелью.
  it('на вложенной странице /alarm/3 ни одна вкладка не подсвечена', async () => {
    await useRouter().push('/alarm/3')
    const w = mountWithRouter(BottomNav)
    expect(active(w)).toEqual([])
  })
})

describe('BottomNav: звук', () => {
  it('клик по вкладке играет «tap»', async () => {
    const w = mountWithRouter(BottomNav)
    await links(w)[1]!.trigger('click')
    expect(sounds.tap).toHaveBeenCalledTimes(1)
  })

  it('клик по вкладке ведёт на её страницу', async () => {
    const w = mountWithRouter(BottomNav)
    await links(w)[3]!.trigger('click')
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe('/calm'))
  })

  it('просто показ панели звука не издаёт', async () => {
    mountWithRouter(BottomNav)
    expect(sounds.tap).not.toHaveBeenCalled()
  })
})

// Панель 4 вкладок по 90 px: вкладка i занимает x от 30 + i*90 до 120 + i*90, по высоте 700…756
const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect
const center = (i: number) => 75 + i * 90

function mountSized() {
  const w = mountWithRouter(BottomNav)
  w.element.getBoundingClientRect = () => rect(24, 694, 372, 68)
  links(w).forEach((a, i) => (a.element.getBoundingClientRect = () => rect(30 + i * 90, 700, 90, 56)))
  return w
}

const pointer = (target: EventTarget, type: string, x: number, y = 728) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0 }),
  )
const path = () => useRouter().currentRoute.value.path

describe('BottomNav: скольжение', () => {
  const buzz = vi.fn()
  let w: ReturnType<typeof mountSized>

  beforeEach(async () => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: buzz })
    await useRouter().push('/')
    w = mountSized()
  })
  afterEach(() => {
    pointer(window, 'pointercancel', 0)
    w.unmount()
  })

  const press = (i: number) => pointer(links(w)[i]!.element, 'pointerdown', center(i))
  const moveTo = async (x: number, y?: number) => {
    pointer(window, 'pointermove', x, y)
    await w.vm.$nextTick()
  }

  it('подсветка идёт за пальцем, а переход происходит только при отпускании', async () => {
    press(0)
    await moveTo(center(2))
    expect(w.find('.nav__pill').attributes('style')).toContain('left: 186px')
    expect(links(w)[2]!.classes()).toContain('nav__item--over')
    expect(path()).toBe('/')
    pointer(window, 'pointerup', center(2))
    await vi.waitFor(() => expect(path()).toBe('/timer'))
    await w.vm.$nextTick()
    expect(w.find('.nav__pill').exists()).toBe(false)
  })

  it('tick и вибрация по разу на каждую новую вкладку', async () => {
    press(0)
    await moveTo(center(0) + 20)
    expect(sounds.tick).not.toHaveBeenCalled()
    await moveTo(center(1))
    await moveTo(center(1) + 5)
    await moveTo(center(2))
    expect(sounds.tick).toHaveBeenCalledTimes(2)
    expect(buzz.mock.calls).toEqual([[5], [5]])
  })

  it('палец ушёл за панель: подсветки нет, при отпускании ничего не меняется', async () => {
    press(0)
    await moveTo(center(2))
    await moveTo(center(2), 600)
    expect(w.find('.nav__pill').exists()).toBe(false)
    expect(w.classes()).toContain('nav--away')
    pointer(window, 'pointerup', center(2), 600)
    await flushPromises()
    expect(path()).toBe('/')
  })

  it('pointercancel (жест забрала система) отменяет переход', async () => {
    press(0)
    await moveTo(center(3))
    pointer(window, 'pointercancel', center(3))
    pointer(window, 'pointerup', center(3))
    await flushPromises()
    expect(path()).toBe('/')
  })

  it('касание у края экрана скольжение не начинает', async () => {
    pointer(links(w)[0]!.element, 'pointerdown', 10)
    await moveTo(center(2))
    expect(w.find('.nav__pill').exists()).toBe(false)
  })

  it('click после скольжения гасится: вернулись на исходную вкладку без звука tap', async () => {
    press(0)
    await moveTo(center(2))
    await moveTo(center(0))
    pointer(window, 'pointerup', center(0))
    await links(w)[0]!.trigger('click')
    expect(sounds.tap).not.toHaveBeenCalled()
  })

  it('дрожание пальца меньше 8 px остаётся обычным нажатием', async () => {
    press(3)
    await moveTo(center(3) + 4)
    pointer(window, 'pointerup', center(3) + 4)
    await links(w)[3]!.trigger('click')
    expect(sounds.tap).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(path()).toBe('/calm'))
  })
})
