import { afterEach, describe, expect, it, vi } from 'vitest'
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
  it('три ссылки в порядке Часы, Будильник, Покой', async () => {
    const w = mountWithRouter(BottomNav)
    expect(links(w).map((a) => a.text())).toEqual(['Часы', 'Будильник', 'Покой'])
  })

  it('ведут на /, /alarm, /calm', async () => {
    const w = mountWithRouter(BottomNav)
    expect(links(w).map((a) => a.attributes('href'))).toEqual(['/', '/alarm', '/calm'])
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
    await links(w)[2]!.trigger('click')
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe('/calm'))
  })

  it('просто показ панели звука не издаёт', async () => {
    mountWithRouter(BottomNav)
    expect(sounds.tap).not.toHaveBeenCalled()
  })
})
