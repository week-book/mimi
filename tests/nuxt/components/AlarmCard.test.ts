import { saveAppSettings } from '~/utils/appSettings'
import { beforeAll, afterEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import AlarmCard from '~/components/AlarmCard.vue'
import type { Alarm } from '~/types'
import { mountWithRouter } from '../helpers/mountWithRouter'

const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
mockNuxtImport('useUiSounds', () => () => sounds)

afterEach(() => {
  vi.clearAllMocks()
})

function alarm(over: Partial<Alarm> = {}): Alarm {
  return {
    id: 5,
    hour: 7,
    minute: 5,
    label: 'Подъём',
    days: [1, 2, 3],
    enabled: true,
    melody: 'bell',
    gentleWake: true,
    snoozeMinutes: 10,
    ...over,
  }
}

const mountCard = (a: Alarm) => mountSuspended(AlarmCard, { props: { alarm: a } })

// в тестовом окружении системная локаль en-US (12 часов), а здесь проверяется 24-часовой вид
beforeAll(() => saveAppSettings({ timeFormat: '24' }))

describe('AlarmCard: что показывает', () => {
  it('время с нулями впереди', async () => {
    const w = await mountCard(alarm({ hour: 7, minute: 5 }))
    expect(w.find('.alarm__time').text()).toBe('07:05')
  })

  it('полночь и конец суток', async () => {
    expect((await mountCard(alarm({ hour: 0, minute: 0 }))).find('.alarm__time').text()).toBe('00:00')
    expect((await mountCard(alarm({ hour: 23, minute: 59 }))).find('.alarm__time').text()).toBe('23:59')
  })

  it('название будильника', async () => {
    const w = await mountCard(alarm({ label: 'Подъём' }))
    expect(w.find('.alarm__title').text()).toBe('Подъём')
  })

  it('пустое название: «Будильник» по умолчанию', async () => {
    const w = await mountCard(alarm({ label: '' }))
    expect(w.find('.alarm__title').text()).toBe('Будильник')
  })

  it('дни: «Пн Вт Ср»', async () => {
    const w = await mountCard(alarm({ days: [1, 2, 3] }))
    expect(w.find('.alarm__sub').text()).toBe('Пн Вт Ср')
  })

  it('дни по порядку недели, даже если в массиве они вразброс', async () => {
    const w = await mountCard(alarm({ days: [7, 1, 5] }))
    expect(w.find('.alarm__sub').text()).toBe('Пн Пт Вс')
  })

  it('без дней: «Один раз», все семь дней: «Каждый день»', async () => {
    expect((await mountCard(alarm({ days: [] }))).find('.alarm__sub').text()).toMatch(/^Один раз · (Сегодня|Завтра)$/)
    expect((await mountCard(alarm({ days: [1, 2, 3, 4, 5, 6, 7] }))).find('.alarm__sub').text()).toBe('Каждый день')
  })

  it('выключенный: к дням добавлено «Выключен», карточка помечена классом', async () => {
    const w = await mountCard(alarm({ enabled: false }))
    expect(w.find('.alarm__sub').text()).toMatch(/ · Выключен$/)
    expect(w.classes()).toContain('alarm--off')
  })

  it('включённый: класса alarm--off нет', async () => {
    const w = await mountCard(alarm({ enabled: true }))
    expect(w.classes()).not.toContain('alarm--off')
  })
})

describe('AlarmCard: ссылка в редактор', () => {
  it('ведёт на /alarm/<id>', async () => {
    const w = await mountCard(alarm({ id: 42 }))
    expect(w.find('a.alarm__main').attributes('href')).toBe('/alarm/42')
  })

  it('имя ссылки: время и название', async () => {
    const w = await mountCard(alarm())
    expect(w.findAll('a.alarm__main span:not(.period)').map((el) => el.text())).toEqual(['07:05', 'Подъём', 'Пн Вт Ср', ', изменить будильник'])
  })

  it('имя ссылки при пустом названии использует «Будильник»', async () => {
    const w = await mountCard(alarm({ label: '' }))
    expect(w.findAll('a.alarm__main span:not(.period)').map((el) => el.text())).toEqual(['07:05', 'Будильник', 'Пн Вт Ср', ', изменить будильник'])
  })

  it('переключатель не вложен в ссылку (две кнопки рядом, а не одна в другой)', async () => {
    const w = await mountCard(alarm())
    expect(w.find('a [role="switch"]').exists()).toBe(false)
    expect(w.find('[role="switch"]').exists()).toBe(true)
  })
})

describe('AlarmCard: переключатель', () => {
  it('отражает enabled: включён', async () => {
    const w = await mountCard(alarm({ enabled: true }))
    expect(w.find('[role="switch"]').attributes('aria-checked')).toBe('true')
  })

  it('отражает enabled: выключен', async () => {
    const w = await mountCard(alarm({ enabled: false }))
    expect(w.find('[role="switch"]').attributes('aria-checked')).toBe('false')
  })

  it('подписан временем и названием', async () => {
    const w = await mountCard(alarm())
    expect(w.find('[role="switch"]').attributes('aria-label')).toBe('Будильник 07:05 Подъём')
  })

  it('клик по включённому шлёт toggle(false)', async () => {
    const w = await mountCard(alarm({ enabled: true }))
    await w.find('[role="switch"]').trigger('click')
    expect(w.emitted('toggle')).toEqual([[false]])
  })

  it('клик по выключенному шлёт toggle(true)', async () => {
    const w = await mountCard(alarm({ enabled: false }))
    await w.find('[role="switch"]').trigger('click')
    expect(w.emitted('toggle')).toEqual([[true]])
  })

  it('сама карточка не меняет будильник: пока родитель не обновил alarm, переключатель остаётся как был', async () => {
    const a = alarm({ enabled: true })
    const w = await mountCard(a)
    await w.find('[role="switch"]').trigger('click')
    expect(a.enabled).toBe(true)
    expect(w.find('[role="switch"]').attributes('aria-checked')).toBe('true')
  })

  it('когда родитель обновил alarm, переключатель и подпись обновляются', async () => {
    const w = await mountCard(alarm({ enabled: true }))
    await w.setProps({ alarm: alarm({ enabled: false }) })
    expect(w.find('[role="switch"]').attributes('aria-checked')).toBe('false')
    expect(w.find('.alarm__sub').text()).toMatch(/ · Выключен$/)
  })

  it('клик по переключателю не открывает редактор, а клик по левой части открывает', async () => {
    const router = useRouter()
    await router.push('/')
    const w = mountWithRouter(AlarmCard, { alarm: alarm({ id: 5 }) })
    await w.find('[role="switch"]').trigger('click')
    expect(router.currentRoute.value.path).toBe('/')
    await w.find('a.alarm__main').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/alarm/5'))
    await router.push('/')
    w.unmount()
  })
})
