import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import HomePage from '~/pages/index.vue'
import { newAlarmDraft, resetAlarms, useAlarms } from '~/composables/useAlarms'
import { resetCountdown, useCountdown } from '~/composables/useCountdown'
import { stopCountdownRuntime } from '~/composables/useCountdownRuntime'
import { saveAppSettings } from '~/utils/appSettings'
import { installFakeAudio } from '../helpers/fakeAudio'
import { installFakeStorage } from '../helpers/fakeStorage'

// «Часы» с работающим таймером (Спринт 27, макет «Часы, таймер идёт»): строка под «Следующим будильником».
let wrapper: VueWrapper | null = null

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 22, 7, 42))
  installFakeAudio()
  installFakeStorage()
  stopCountdownRuntime()
  resetAlarms()
  resetCountdown()
  saveAppSettings({ timeFormat: '24' })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  resetCountdown()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const mount = async () => (wrapper = await mountSuspended(HomePage))
const row = () => wrapper!.find('a[href="/timer"].next')

describe('«Часы»: таймер', () => {
  it('таймера нет: строки нет', async () => {
    await mount()
    expect(row().exists()).toBe(false)
  })

  it('идёт: иконка, «из 10 мин», остаток и полоска, строка ведёт на «Таймер»', async () => {
    useCountdown().selected.value = 600
    useCountdown().start()
    await vi.advanceTimersByTimeAsync(328_000)
    await mount()
    expect(row().exists()).toBe(true)
    expect(row().text()).toContain('Таймер идёт')
    expect(row().text()).toContain('из 10 мин')
    expect(row().text()).toContain('04:32')
    expect(row().attributes('aria-label')).toBe('Таймер, осталось 04:32')
    expect(row().find('.next__fill').attributes('style')).toContain('width: 45%')
  })

  it('остаток обновляется каждую секунду', async () => {
    useCountdown().selected.value = 600
    useCountdown().start()
    await mount()
    await vi.advanceTimersByTimeAsync(61_010)
    expect(row().find('.next__left').text()).toBe('08:59')
  })

  it('на паузе: «Таймер на паузе», остаток стоит', async () => {
    useCountdown().selected.value = 600
    useCountdown().start()
    await vi.advanceTimersByTimeAsync(300_000)
    useCountdown().pause()
    await mount()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(row().text()).toContain('Таймер на паузе')
    expect(row().find('.next__left').text()).toBe('05:00')
    expect(row().attributes('aria-label')).toBe('Таймер, на паузе, осталось 05:00')
  })

  it('время вышло или «Сбросить»: строка пропадает', async () => {
    useCountdown().selected.value = 60
    useCountdown().start()
    await mount()
    expect(row().exists()).toBe(true)
    useCountdown().reset()
    await vi.advanceTimersByTimeAsync(10)
    expect(row().exists()).toBe(false)
  })

  it('рядом с будильником: обе строки видны, будильник выше таймера', async () => {
    useAlarms().add(newAlarmDraft())
    useCountdown().start()
    await mount()
    const sections = wrapper!.findAll('.next')
    expect(sections).toHaveLength(2)
    expect(sections[0]!.text()).toContain('Следующий будильник')
    expect(sections[1]!.text()).toContain('Таймер идёт')
  })

  it('длиннее часа: остаток с часами', async () => {
    useCountdown().selected.value = 3725
    useCountdown().start()
    await mount()
    expect(row().find('.next__left').text()).toBe('1:02:05')
  })
})
