import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { installFakeStorage } from '../helpers/fakeStorage'
import SleepPage from '~/pages/sleep.vue'
import { resetSleep, useSleep } from '~/composables/useSleep'

// Страница «Сон» целиком. Native-обёртки подменены: проверяем, что экран делает с разрешением и пробным уведомлением.
// Писалось как страховка перед выносом логики напоминания в composables/useSleepReminder.ts.

const native = vi.hoisted(() => ({
  has: vi.fn(() => false),
  read: vi.fn(async () => 'n/a' as string),
  request: vi.fn(async () => 'granted' as string),
  sync: vi.fn(async (_s?: unknown) => {}),
  test: vi.fn(async (_s?: unknown, _seconds?: number) => true),
}))
mockNuxtImport('hasSleepReminders', () => native.has)
mockNuxtImport('readSleepPermission', () => native.read)
mockNuxtImport('requestSleepPermission', () => native.request)
mockNuxtImport('syncSleepReminder', () => native.sync)
mockNuxtImport('scheduleSleepTest', () => native.test)

let wrapper: VueWrapper | null = null

beforeEach(() => {
  vi.useFakeTimers()
  installFakeStorage()
  resetSleep()
  native.has.mockReset().mockReturnValue(false)
  native.read.mockReset().mockResolvedValue('n/a')
  native.request.mockReset().mockResolvedValue('granted')
  native.sync.mockReset().mockResolvedValue(undefined)
  native.test.mockReset().mockResolvedValue(true)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(opts: { native?: boolean; permission?: string } = {}) {
  native.has.mockReturnValue(opts.native ?? false)
  native.read.mockResolvedValue(opts.permission ?? 'n/a')
  wrapper = await mountSuspended(SleepPage)
  await settle()
  return wrapper
}

async function settle(ms = 0) {
  await vi.advanceTimersByTimeAsync(ms)
  await nextTick()
}

const text = (w: VueWrapper) => w.text().replace(/\u00a0/g, ' ')
const byText = (w: VueWrapper, t: string) => w.findAll('button').find((b) => b.text().includes(t))
const toggle = (w: VueWrapper) => w.find('[aria-label="Напоминание о сне"]')

describe('экран «Сон»: время и длительность', () => {
  it('показывает отбой, подъём и длительность сна из настроек', async () => {
    const w = await open()
    expect(w.find('.bed').text()).toBe('22:30')
    expect(text(w)).toContain('07:30')
    expect(text(w)).toContain('9 ч')
  })

  it('нажатие на отбой открывает барабаны, повторное закрывает, «Готово» тоже', async () => {
    const w = await open()
    expect(w.find('.editor').exists()).toBe(false)
    await w.find('.bed').trigger('click')
    expect(w.find('.editor').exists()).toBe(true)
    expect(w.find('.editor__title').text()).toBe('Во сколько ложимся')
    await w.find('.bed').trigger('click')
    expect(w.find('.editor').exists()).toBe(false)

    await w.find('.bed').trigger('click')
    await w.find('.editor__done').trigger('click')
    expect(w.find('.editor').exists()).toBe(false)
  })

  it('подъём и отбой переключают один и тот же редактор', async () => {
    const w = await open()
    await w.find('.bed').trigger('click')
    await w.find('button[aria-label^="Подъём"]').trigger('click')
    expect(w.find('.editor__title').text()).toBe('Во сколько встаём')
    expect(w.find('.editor').attributes('aria-label')).toBe('Время подъёма')
  })
})

describe('экран «Сон»: напоминание в браузере', () => {
  it('предупреждает, что напоминание придёт только в приложении, кнопок разрешения и проверки нет', async () => {
    const w = await open({ native: false })
    expect(text(w)).toContain('Напоминание приходит только в приложении')
    expect(byText(w, 'Проверить напоминание')).toBeUndefined()
    expect(w.find('.notice').exists()).toBe(false)
  })

  it('время напоминания и выбор «за сколько минут» видны при включённом напоминании', async () => {
    const w = await open()
    expect(text(w)).toContain('Напомнить за 30 минут')
    expect(text(w)).toContain('Напомню в 22:00')
    expect(w.findAll('[role="radio"], .chips button, [aria-label="Напомнить за"] button').length).toBeGreaterThan(0)
  })

  it('выключатель скрывает время напоминания и выбор минут', async () => {
    const w = await open()
    await toggle(w).trigger('click')
    expect(useSleep().sleep.reminderOn).toBe(false)
    expect(text(w)).not.toContain('Напомню в')
    expect(w.find('[aria-label="Напомнить за"]').exists()).toBe(false)
  })
})

describe('экран «Сон»: напоминание в приложении', () => {
  it('разрешение выдано: ни предупреждения, ни запроса; есть кнопка проверки', async () => {
    const w = await open({ native: true, permission: 'granted' })
    expect(w.find('.notice').exists()).toBe(false)
    expect(w.find('.reminder__web').exists()).toBe(false)
    expect(byText(w, 'Проверить напоминание через 10 секунд')).toBeDefined()
    expect(native.request).not.toHaveBeenCalled()
  })

  it('разрешения нет: предупреждение, «Разрешить» запрашивает и заново ставит расписание', async () => {
    const w = await open({ native: true, permission: 'denied' })
    expect(w.find('.notice').text()).toContain('Уведомления выключены')
    native.sync.mockClear()
    await byText(w, 'Разрешить')!.trigger('click')
    await settle()
    expect(native.request).toHaveBeenCalledTimes(1)
    expect(native.sync).toHaveBeenCalledTimes(1)
    expect(native.sync.mock.calls[0]![0]).toMatchObject({ bedHour: 22, reminderOn: true })
    expect(w.find('.notice').exists()).toBe(false)
  })

  it('разрешение осталось отклонённым: предупреждение не пропадает', async () => {
    native.request.mockResolvedValue('denied')
    const w = await open({ native: true, permission: 'denied' })
    await byText(w, 'Разрешить')!.trigger('click')
    await settle()
    expect(w.find('.notice').exists()).toBe(true)
  })

  it('включение напоминания без разрешения запрашивает его', async () => {
    const w = await open({ native: true, permission: 'prompt' })
    useSleep().update({ reminderOn: false })
    await nextTick()
    expect(w.find('.notice').exists()).toBe(false) // напоминание выключено, предупреждать не о чем
    await toggle(w).trigger('click')
    await settle()
    expect(useSleep().sleep.reminderOn).toBe(true)
    expect(native.request).toHaveBeenCalledTimes(1)
  })

  it('включение при выданном разрешении ничего не спрашивает', async () => {
    const w = await open({ native: true, permission: 'granted' })
    useSleep().update({ reminderOn: false })
    await nextTick()
    await toggle(w).trigger('click')
    await settle()
    expect(native.request).not.toHaveBeenCalled()
  })

  it('выключение напоминания разрешение не запрашивает', async () => {
    const w = await open({ native: true, permission: 'prompt' })
    await toggle(w).trigger('click')
    await settle()
    expect(useSleep().sleep.reminderOn).toBe(false)
    expect(native.request).not.toHaveBeenCalled()
  })
})

describe('экран «Сон»: проверка напоминания', () => {
  it('нажатие планирует уведомление через 10 секунд и блокирует кнопку на 10 секунд', async () => {
    const w = await open({ native: true, permission: 'granted' })
    await byText(w, 'Проверить напоминание')!.trigger('click')
    await settle()
    expect(native.test).toHaveBeenCalledTimes(1)
    expect(native.test.mock.calls[0]![1]).toBe(10)
    const sent = byText(w, 'Жди уведомление')!
    expect(sent.attributes('disabled')).toBeDefined()

    await settle(9_999)
    expect(byText(w, 'Жди уведомление')).toBeDefined()
    await settle(1)
    expect(byText(w, 'Проверить напоминание')!.attributes('disabled')).toBeUndefined()
  })

  it('не получилось запланировать: кнопка не блокируется, разрешение перечитывается', async () => {
    native.test.mockResolvedValue(false)
    const w = await open({ native: true, permission: 'granted' })
    native.read.mockClear()
    await byText(w, 'Проверить напоминание')!.trigger('click')
    await settle()
    expect(byText(w, 'Жди уведомление')).toBeUndefined()
    expect(native.read).toHaveBeenCalledTimes(1)
  })

  it('после проверки пользователь отозвал разрешение: появляется предупреждение', async () => {
    const w = await open({ native: true, permission: 'granted' })
    native.read.mockResolvedValue('denied')
    await byText(w, 'Проверить напоминание')!.trigger('click')
    await settle()
    expect(w.find('.notice').exists()).toBe(true)
  })

  it('уход со страницы снимает таймер кнопки', async () => {
    const w = await open({ native: true, permission: 'granted' })
    await byText(w, 'Проверить напоминание')!.trigger('click')
    await settle()
    const before = vi.getTimerCount()
    w.unmount()
    wrapper = null
    expect(vi.getTimerCount()).toBeLessThan(before)
    expect(vi.getTimerCount()).toBe(0)
  })
})
