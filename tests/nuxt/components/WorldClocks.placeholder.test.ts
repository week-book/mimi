import { saveAppSettings } from '~/utils/appSettings'
import { beforeAll, describe, expect, it } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { shallowRef } from 'vue'
import WorldClocks from '~/components/WorldClocks.vue'

// useNow до монтирования отдаёт null (так серверный HTML и клиент совпадают). Здесь он замокан и всегда null:
// после обычного монтирования заглушку уже не увидеть, поэтому проверяем её в отдельном файле.
const never = shallowRef<Date | null>(null)
mockNuxtImport('useNow', () => () => never)

// в тестовом окружении системная локаль en-US (12 часов), а здесь проверяется 24-часовой вид
beforeAll(() => saveAppSettings({ timeFormat: '24' }))

describe('WorldClocks: пока время неизвестно', () => {
  it('вместо времени «--:--», названия городов на месте', async () => {
    const w = await mountSuspended(WorldClocks)
    expect(w.findAll('.world__time').map((t) => t.text())).toEqual(['--:--', '--:--'])
    expect(w.findAll('.world__city').map((c) => c.text())).toEqual(['Прага', 'Токио'])
  })

  it('когда время появилось, заглушка заменяется настоящим временем', async () => {
    const w = await mountSuspended(WorldClocks)
    never.value = new Date('2026-06-15T10:00:00Z')
    await w.vm.$nextTick()
    expect(w.findAll('.world__time').map((t) => t.text())).toEqual(['12:00', '19:00'])
    never.value = null
  })
})
