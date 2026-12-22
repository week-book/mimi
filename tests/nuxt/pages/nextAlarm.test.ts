import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import HomePage from '~/pages/index.vue'
import ListPage from '~/pages/alarm/index.vue'
import { newAlarmDraft, resetAlarms, useAlarms } from '~/composables/useAlarms'
import { saveAppSettings } from '~/utils/appSettings'
import { installFakeStorage } from '../helpers/fakeStorage'

beforeAll(() => saveAppSettings({ timeFormat: '24' }))
// воскресенье, 07:42
beforeEach(() => {
  installFakeStorage()
  resetAlarms()
  saveAppSettings({ timeFormat: '24' })
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 22, 7, 42))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('«Часы» и список: через сколько', () => {
  it('без будильников «Часы» предлагают завести', async () => {
    const page = await mountSuspended(HomePage)
    expect(page.text()).toContain('Будильников нет')
    expect(page.get('a[href="/alarm/new"]').text()).toBe('Завести')
    page.unmount()
  })

  it('с будильником показывают срок и обновляют его', async () => {
    useAlarms().add(newAlarmDraft())
    const home = await mountSuspended(HomePage)
    const list = await mountSuspended(ListPage)
    expect(home.text()).toContain('Завтра, 07:30')
    expect(home.get('.next__until').text()).toBe('через 23 ч 48 мин')
    expect(list.text()).toContain('Прозвенит через 23 ч 48 мин')
    await vi.advanceTimersByTimeAsync(60_005)
    expect(list.text()).toContain('Прозвенит через 23 ч 47 мин')
    home.unmount()
    list.unmount()
  })
})
