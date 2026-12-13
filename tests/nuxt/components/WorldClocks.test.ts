import { saveAppSettings } from '~/utils/appSettings'
import { beforeAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import WorldClocks from '~/components/WorldClocks.vue'

// Время заморожено и задано в UTC, а города считают по своим поясам: результат не зависит от пояса,
// в котором идут тесты (проверено в `test:tz`-поясах).
// useNow тикает через 5 мс после границы секунды, поэтому «ровно минута» это 60 005 мс, а не 60 000:
// иначе последний тик ещё в 59-й секунде.
const MINUTE = 60_005

let mounted: VueWrapper[] = []

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  mounted.forEach((w) => w.unmount())
  mounted = []
  vi.useRealTimers()
})

async function mountClocks(iso: string) {
  vi.setSystemTime(new Date(iso))
  const w = await mountSuspended(WorldClocks)
  mounted.push(w as unknown as VueWrapper)
  return w
}

const cards = (w: Awaited<ReturnType<typeof mountClocks>>) =>
  w.findAll('.world__item').map((c) => [c.find('.world__city').text(), c.find('.world__time').text()])

// в тестовом окружении системная локаль en-US (12 часов), а здесь проверяется 24-часовой вид
beforeAll(() => saveAppSettings({ timeFormat: '24' }))

describe('WorldClocks', () => {
  it('два города в списке: Прага и Токио', async () => {
    const w = await mountClocks('2026-06-15T10:00:00Z')
    expect(cards(w).map(([city]) => city)).toEqual(['Прага', 'Токио'])
  })

  it('летом: Прага UTC+2, Токио UTC+9', async () => {
    const w = await mountClocks('2026-06-15T10:00:00Z')
    expect(cards(w)).toEqual([
      ['Прага', '12:00'],
      ['Токио', '19:00'],
    ])
  })

  it('зимой: Прага UTC+1 (переход на зимнее время учтён), Токио всё те же UTC+9', async () => {
    const w = await mountClocks('2026-01-15T10:00:00Z')
    expect(cards(w)).toEqual([
      ['Прага', '11:00'],
      ['Токио', '19:00'],
    ])
  })

  it('день в Токио уже следующий, когда в Праге ещё вечер: время переходит через полночь', async () => {
    const w = await mountClocks('2026-06-15T20:30:00Z')
    expect(cards(w)).toEqual([
      ['Прага', '22:30'],
      ['Токио', '05:30'],
    ])
  })

  it('время с нулём впереди и 24-часовой формат (00:05, а не 24:05)', async () => {
    const w = await mountClocks('2026-06-15T22:05:00Z')
    expect(cards(w)).toEqual([
      ['Прага', '00:05'],
      ['Токио', '07:05'],
    ])
  })

  it('минуты идут: через минуту показывает новое время', async () => {
    const w = await mountClocks('2026-06-15T10:00:00Z')
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(cards(w)).toEqual([
      ['Прага', '12:01'],
      ['Токио', '19:01'],
    ])
  })

  it('время обновляется без перезагрузки, через час и через границу суток', async () => {
    const w = await mountClocks('2026-06-15T21:59:00Z')
    expect(cards(w)[0]).toEqual(['Прага', '23:59'])
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(cards(w)[0]).toEqual(['Прага', '00:00'])
  })

  it('есть подпись секции для скринридера и элементы <time>', async () => {
    const w = await mountClocks('2026-06-15T10:00:00Z')
    expect(w.find('section').attributes('aria-label')).toBe('Время в других городах')
    expect(w.findAll('time')).toHaveLength(2)
  })

  it('после снятия компонента общий тик останавливается', async () => {
    const w = await mountClocks('2026-06-15T10:00:00Z')
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    w.unmount()
    mounted = []
    expect(vi.getTimerCount()).toBe(0)
  })
})
