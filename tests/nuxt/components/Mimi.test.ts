import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import Mimi from '~/components/Mimi.vue'
import type { MimiMood } from '~/utils/mood'

const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
mockNuxtImport('useUiSounds', () => () => sounds)

let mounted: VueWrapper[] = []

beforeEach(() => {
  vi.useFakeTimers()
  // requestAnimationFrame в happy-dom не подчиняется фейковым таймерам: ставим на его место setTimeout на один кадр
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16))
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  vi.setSystemTime(new Date(2026, 5, 15, 14, 0, 0)) // 14:00 по местному времени теста
})
afterEach(() => {
  mounted.forEach((w) => w.unmount())
  mounted = []
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function mountMimi(props: Record<string, unknown> = {}) {
  const w = await mountSuspended(Mimi, { props })
  mounted.push(w as unknown as VueWrapper)
  return w
}

type MimiWrapper = Awaited<ReturnType<typeof mountMimi>>
const svg = (w: MimiWrapper) => w.find('svg.mimi')

// scoped-стили добавляют data-v-хеш: он зависит от сборки и в снимке только мешает
const markup = (w: MimiWrapper) => svg(w).html().replace(/ data-v-[0-9a-f]+=""/g, '')

async function at(hour: number, minute = 0) {
  vi.setSystemTime(new Date(2026, 5, 15, hour, minute, 0))
}

/** Нажатие: реакция ставится на следующем кадре, поэтому прокручиваем часы */
async function tap(w: MimiWrapper) {
  await svg(w).trigger('click')
  await vi.advanceTimersByTimeAsync(20)
}

describe('Mimi: снимки рисунка по настроениям', () => {
  const moods: MimiMood[] = ['sleepy', 'lively', 'yawny', 'asleep']

  it.each(moods)('настроение %s', async (mood) => {
    const w = await mountMimi({ mood })
    expect(markup(w)).toMatchSnapshot()
  })

  it('ночная шёрстка', async () => {
    const w = await mountMimi({ mood: 'asleep', night: true, bob: false })
    expect(markup(w)).toMatchSnapshot()
  })

  it('без настроения (открытые глаза)', async () => {
    const w = await mountMimi()
    expect(markup(w)).toMatchSnapshot()
  })

  it('глаза закрыты руками', async () => {
    const w = await mountMimi({ eyes: 'closed' })
    expect(markup(w)).toMatchSnapshot()
  })

  it('снимки настроений различаются между собой (правка рисунка не сольёт их в одинаковые)', async () => {
    const shots = new Set<string>()
    for (const mood of moods) shots.add(markup(await mountMimi({ mood })))
    expect(shots.size).toBe(4)
  })
})

describe('Mimi: поведение по настроению', () => {
  it('без настроения: открытые глаза, покачивается, без классов настроения', async () => {
    const w = await mountMimi()
    expect(w.find('.mimi__eyes').exists()).toBe(true)
    expect(svg(w).classes()).toContain('anim-bob')
    expect(svg(w).classes()).not.toContain('mimi--slow')
    expect(svg(w).classes()).not.toContain('mimi--hop')
  })

  it('sleepy: сонные глазки-щёлочки, медленное покачивание, опущенные уши', async () => {
    const w = await mountMimi({ mood: 'sleepy' })
    expect(w.find('.mimi__eyes--sleepy').exists()).toBe(true)
    expect(w.find('.mimi__eyes').exists()).toBe(false)
    expect(svg(w).classes()).toContain('mimi--slow')
    expect(w.find('.mimi__ears--droop').exists()).toBe(true)
  })

  it('lively: открытые глаза с морганием, подпрыгивает', async () => {
    const w = await mountMimi({ mood: 'lively' })
    expect(w.find('.mimi__eyes--blink').exists()).toBe(true)
    expect(svg(w).classes()).toContain('mimi--hop')
    expect(svg(w).classes()).not.toContain('mimi--slow')
  })

  it('lively без bob: не подпрыгивает', async () => {
    const w = await mountMimi({ mood: 'lively', bob: false })
    expect(svg(w).classes()).not.toContain('mimi--hop')
    expect(svg(w).classes()).not.toContain('anim-bob')
  })

  it('yawny: медленное покачивание, уши не опущены', async () => {
    const w = await mountMimi({ mood: 'yawny' })
    expect(svg(w).classes()).toContain('mimi--slow')
    expect(w.find('.mimi__ears--droop').exists()).toBe(false)
    expect(w.find('.mimi__eyes').exists()).toBe(true)
  })

  it('asleep: глаза закрыты дугами, не покачивается', async () => {
    const w = await mountMimi({ mood: 'asleep' })
    expect(w.find('.mimi__eyes').exists()).toBe(false)
    expect(w.find('.mimi__eyes--sleepy').exists()).toBe(false)
    expect(svg(w).classes()).not.toContain('anim-bob')
    expect(svg(w).find('path[d^="M39 68"]').exists()).toBe(true)
  })

  it('eyes="closed" закрывает глаза при любом настроении', async () => {
    for (const mood of ['lively', 'yawny', 'sleepy'] as MimiMood[]) {
      const w = await mountMimi({ mood, eyes: 'closed' })
      expect(w.find('.mimi__eyes').exists()).toBe(false)
      expect(w.find('.mimi__eyes--sleepy').exists()).toBe(false)
    }
  })

  it('night добавляет класс ночной шёрстки', async () => {
    expect(svg(await mountMimi()).classes()).not.toContain('mimi--night')
    expect(svg(await mountMimi({ night: true })).classes()).toContain('mimi--night')
  })

  it('size: число даёт px, строка уходит как есть', async () => {
    expect(svg(await mountMimi({ size: 64 })).attributes('style')).toContain('width: 64px')
    expect(svg(await mountMimi({ size: '10rem' })).attributes('style')).toContain('width: 10rem')
    expect(svg(await mountMimi()).attributes('style')).toContain('width: 130px')
  })

  it('есть подпись для скринридера', async () => {
    const w = await mountMimi()
    expect(svg(w).attributes('role')).toBe('img')
    expect(svg(w).attributes('aria-label')).toBe('Зайка Мими')
  })
})

describe('Mimi: настроение по времени суток (alive)', () => {
  it.each([
    [8, 'mimi--slow', 'sleepy'],
    [14, 'mimi--hop', 'lively'],
    [20, 'mimi--slow', 'yawny'],
  ])('в %i:00 Мими %s (%s)', async (hour, cls) => {
    await at(hour)
    const w = await mountMimi({ alive: true })
    expect(svg(w).classes()).toContain(cls)
  })

  it('утром сонные глазки, ночью спит', async () => {
    await at(8)
    const morning = await mountMimi({ alive: true })
    expect(morning.find('.mimi__eyes--sleepy').exists()).toBe(true)
    // useNow один на всех и держит время, пока смонтирован хоть кто-то: первую убираем до второй
    morning.unmount()
    mounted = []
    await at(2)
    const night = await mountMimi({ alive: true })
    expect(night.find('.mimi__eyes').exists()).toBe(false)
    expect(svg(night).classes()).not.toContain('anim-bob')
  })

  it('без alive время суток игнорируется', async () => {
    await at(2)
    const w = await mountMimi()
    expect(svg(w).classes()).toContain('anim-bob')
    expect(w.find('.mimi__eyes').exists()).toBe(true)
  })

  it('mood, заданный руками, главнее времени суток', async () => {
    await at(2)
    const w = await mountMimi({ alive: true, mood: 'lively' })
    expect(svg(w).classes()).toContain('mimi--hop')
  })

  it('настроение меняется, когда часы переходят границу (10:59 → 11:00)', async () => {
    await at(10, 59)
    vi.setSystemTime(new Date(2026, 5, 15, 10, 59, 0))
    const w = await mountMimi({ alive: true })
    expect(svg(w).classes()).toContain('mimi--slow')
    await vi.advanceTimersByTimeAsync(61_000)
    expect(svg(w).classes()).toContain('mimi--hop')
  })
})

describe('Mimi: реакции на нажатия', () => {
  it('без alive нажатия ничего не делают и звуков нет', async () => {
    const w = await mountMimi({ mood: 'lively' })
    await tap(w)
    await tap(w)
    await tap(w)
    expect(sounds.tap).not.toHaveBeenCalled()
    expect(sounds.giggle).not.toHaveBeenCalled()
    expect(svg(w).classes()).not.toContain('mimi--wiggle')
  })

  it('первое нажатие: покачивание и тихий «tap»', async () => {
    const w = await mountMimi({ alive: true, mood: 'lively' })
    await tap(w)
    expect(svg(w).classes()).toContain('mimi--wiggle')
    expect(sounds.tap).toHaveBeenCalledTimes(1)
  })

  it('второе нажатие: моргание', async () => {
    const w = await mountMimi({ alive: true, mood: 'yawny' })
    await tap(w)
    await vi.advanceTimersByTimeAsync(800)
    await tap(w)
    expect(w.find('.mimi__eyes--blink').exists()).toBe(true)
  })

  it('хихиканье видно: сердечки и счастливые закрытые глаза, потом проходит', async () => {
    const w = await mountMimi({ alive: true, mood: 'lively' })
    await tap(w) // wiggle
    await vi.advanceTimersByTimeAsync(800)
    await tap(w) // blink
    await vi.advanceTimersByTimeAsync(500)
    await tap(w) // giggle
    expect(sounds.giggle).toHaveBeenCalledTimes(1)
    expect(w.find('.mimi__hearts').exists()).toBe(true)
    expect(w.find('.mimi__eyes').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(1200)
    expect(w.find('.mimi__hearts').exists()).toBe(false)
    expect(w.find('.mimi__eyes').exists()).toBe(true)
  })

  it('покачивание сходит через 0,7 с', async () => {
    const w = await mountMimi({ alive: true, mood: 'lively' })
    await tap(w)
    expect(svg(w).classes()).toContain('mimi--wiggle')
    await vi.advanceTimersByTimeAsync(800)
    expect(svg(w).classes()).not.toContain('mimi--wiggle')
  })

  it('вечером (yawny) каждое третье нажатие это зевок: звук yawn, открытый ротик, потом проходит', async () => {
    const w = await mountMimi({ alive: true, mood: 'yawny' })
    await tap(w)
    await vi.advanceTimersByTimeAsync(1200)
    await tap(w)
    await vi.advanceTimersByTimeAsync(1200)
    await tap(w)
    expect(sounds.yawn).toHaveBeenCalledTimes(1)
    expect(sounds.giggle).not.toHaveBeenCalled()
    expect(w.find('.mimi__yawn').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(1400)
    expect(w.find('.mimi__yawn').exists()).toBe(true) // зевок длится 1,6 с, а не меньше
    await vi.advanceTimersByTimeAsync(300)
    expect(w.find('.mimi__yawn').exists()).toBe(false)
  })

  it('в бодром настроении зевка нет ни на каком нажатии', async () => {
    const w = await mountMimi({ alive: true, mood: 'lively' })
    for (let i = 0; i < 6; i++) {
      await tap(w)
      await vi.advanceTimersByTimeAsync(1200)
    }
    expect(sounds.yawn).not.toHaveBeenCalled()
    expect(sounds.giggle).toHaveBeenCalledTimes(2)
  })
})

describe('Mimi: зевает сама и не оставляет таймеров', () => {
  it('вечером сама зевает: в первые 9 секунд нет, за 16 секунд хотя бы раз', async () => {
    const w = await mountMimi({ alive: true, mood: 'yawny' })
    let seenBefore9 = false
    let seen = false
    for (let ms = 0; ms < 17_000; ms += 100) {
      await vi.advanceTimersByTimeAsync(100)
      const now = w.find('.mimi__yawn').exists()
      if (ms < 8_900 && now) seenBefore9 = true
      if (now) seen = true
    }
    expect(seenBefore9).toBe(false)
    expect(seen).toBe(true)
  })

  it('без alive сама не зевает даже вечером', async () => {
    const w = await mountMimi({ mood: 'yawny' })
    for (let ms = 0; ms < 40_000; ms += 500) {
      await vi.advanceTimersByTimeAsync(500)
      expect(w.find('.mimi__yawn').exists()).toBe(false)
    }
  })

  it('бодрая Мими сама не зевает', async () => {
    const w = await mountMimi({ alive: true, mood: 'lively' })
    for (let ms = 0; ms < 40_000; ms += 500) {
      await vi.advanceTimersByTimeAsync(500)
      expect(w.find('.mimi__yawn').exists()).toBe(false)
    }
  })

  it('после снятия компонента таймеры зевка и реакций остановлены', async () => {
    const w = await mountMimi({ alive: true, mood: 'yawny' })
    await tap(w)
    w.unmount()
    mounted = []
    expect(vi.getTimerCount()).toBe(0)
  })
})
