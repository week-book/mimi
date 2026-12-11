import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { installFakeStorage } from '../helpers/fakeStorage'
import AlarmEditPage from '~/pages/alarm/[id].vue'
import { newAlarmDraft, rawAlarms, resetAlarms, useAlarms } from '~/composables/useAlarms'

// Экран создания и правки будильника (/alarm/new и /alarm/<id>) целиком. Мелодия, роутер и разрешения подменены.
// Писалось как страховка перед выносом логики в composables/useAlarmEditor.ts.

const h = vi.hoisted(() => ({
  router: { back: vi.fn(), replace: vi.fn() },
  navigate: vi.fn(),
  permissions: vi.fn(async () => true),
  melody: { stop: vi.fn(), toggle: vi.fn(), start: vi.fn() },
}))
const playing = ref(false)
const sounds = await vi.hoisted(async () => (await import('../helpers/fakeSounds')).makeFakeSounds())
mockNuxtImport('useUiSounds', () => () => sounds)
mockNuxtImport('navigateTo', () => h.navigate)
mockNuxtImport('ensureAlarmPermissions', () => h.permissions)
mockNuxtImport('useAlarmMelody', () => () => ({ ...h.melody, playing }))

let wrapper: VueWrapper | null = null
let historyLength = 1

beforeEach(() => {
  installFakeStorage()
  resetAlarms()
  Object.values(h.router).forEach((f) => f.mockReset())

  Object.values(h.melody).forEach((f) => f.mockReset())
  h.navigate.mockReset()
  h.permissions.mockReset().mockResolvedValue(true)
  playing.value = false
  historyLength = 1
  Object.defineProperty(window.history, 'length', { configurable: true, get: () => historyLength })
})

afterEach(() => {
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(id = 'new') {
  wrapper = await mountSuspended(AlarmEditPage, { route: `/alarm/${id}` })
  // фейковые таймеры и шпионы включаем после монтирования: сам mountSuspended переходит на маршрут через роутер,
  // и без настоящих таймеров эта навигация зависает
  vi.useFakeTimers()
  const router = useRouter()
  vi.spyOn(router, 'back').mockImplementation(h.router.back)
  vi.spyOn(router, 'replace').mockImplementation(h.router.replace as never)
  return wrapper
}

const flush = async () => {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}
const btn = (w: VueWrapper, t: string) => w.findAll('button').find((b) => b.text() === t)
const saved = () => rawAlarms()

function existing(patch: Partial<ReturnType<typeof newAlarmDraft>> = {}) {
  return useAlarms().add({ ...newAlarmDraft(), label: 'Подъём', hour: 6, minute: 45, days: [1, 2, 3], ...patch })
}

describe('правка будильника: новый', () => {
  it('заголовок «Новый будильник», кнопки удаления нет, поля по умолчанию', async () => {
    const w = await open()
    expect(w.find('.edit__title').text()).toBe('Новый будильник')
    expect(btn(w, 'Удалить будильник')).toBeUndefined()
    const d = newAlarmDraft()
    expect((w.find('#alarm-name').element as HTMLInputElement).value).toBe(d.label)
  })

  it('«Сохранить» добавляет будильник: имя без лишних пробелов, включён; потом просит разрешения и уходит', async () => {
    const w = await open()
    await w.find('#alarm-name').setValue('  Зарядка  ')
    await btn(w, 'Сохранить')!.trigger('click')
    await flush()
    expect(saved()).toHaveLength(1)
    expect(saved()[0]).toMatchObject({ label: 'Зарядка', enabled: true })
    expect(h.melody.stop).toHaveBeenCalled()
    expect(h.permissions).toHaveBeenCalledTimes(1)
    expect(h.router.replace).toHaveBeenCalledWith('/alarm')
  })

  it('«Сохранить»: один звук success, без tap', async () => {
    const w = await open()
    document.body.appendChild(w.element) // клик должен дойти до слушателя отклика на document
    sounds.success.mockClear()
    sounds.tap.mockClear()
    await btn(w, 'Сохранить')!.trigger('click')
    await flush()
    expect(sounds.success).toHaveBeenCalledTimes(1)
    expect(sounds.tap).not.toHaveBeenCalled()
    w.element.remove()
  })

  it('если есть куда вернуться, уходит назад по истории, а не заменяет страницу', async () => {
    historyLength = 3
    const w = await open()
    await btn(w, 'Сохранить')!.trigger('click')
    await flush()
    expect(h.router.back).toHaveBeenCalledTimes(1)
    expect(h.router.replace).not.toHaveBeenCalled()
  })

  it('«Отмена» уходит, ничего не сохраняя', async () => {
    const w = await open()
    await btn(w, 'Отмена')!.trigger('click')
    expect(saved()).toHaveLength(0)
    expect(h.router.replace).toHaveBeenCalledWith('/alarm')
    expect(h.permissions).not.toHaveBeenCalled()
  })

  it('пресет меняет дни, «Свои» не схлопывается, «Каждый день» выбирает все', async () => {
    const w = await open()
    const pressed = () => w.findAll('.preset[aria-pressed="true"]').map((p) => p.text())
    expect(pressed()).toEqual(['Будни'])
    expect(w.find('.days').exists()).toBe(false)
    await btn(w, 'Свои')!.trigger('click')
    expect(pressed()).toEqual(['Свои']) // дни всё ещё Пн–Пт
    await btn(w, 'Каждый день')!.trigger('click')
    expect(w.findAll('.day--on')).toHaveLength(7)
    await btn(w, 'Выходные')!.trigger('click')
    expect(w.find('.days').exists()).toBe(false)
    expect(pressed()).toEqual(['Выходные'])
  })

  it('после сохранения готовит подтверждение, через 4 секунды убирает', async () => {
    const w = await open()
    await btn(w, 'Сохранить')!.trigger('click')
    await flush()
    expect(useSavedToast().message.value).toMatch(/^Прозвенит /)
    await vi.advanceTimersByTimeAsync(4000)
    expect(useSavedToast().message.value).toBe('')
  })

  it('без разрешения на уведомления подтверждения нет', async () => {
    useSavedToast().hide()
    h.permissions.mockResolvedValue(false)
    const w = await open()
    await btn(w, 'Сохранить')!.trigger('click')
    await flush()
    expect(useSavedToast().message.value).toBe('')
  })
})

describe('правка будильника: существующий', () => {
  it('подставляет значения будильника, заголовок «Будильник», есть кнопка удаления', async () => {
    const a = existing()
    const w = await open(String(a.id))
    expect(w.find('.edit__title').text()).toBe('Будильник')
    expect((w.find('#alarm-name').element as HTMLInputElement).value).toBe('Подъём')
    expect(btn(w, 'Удалить будильник')).toBeDefined()
  })

  it('неизвестный id: уходит на список с заменой страницы', async () => {
    await open('9999')
    expect(h.navigate).toHaveBeenCalledWith('/alarm', { replace: true })
  })

  it('«Сохранить» обновляет тот же будильник и включает его, новых не появляется', async () => {
    const a = existing({ enabled: false })
    const w = await open(String(a.id))
    await w.find('#alarm-name').setValue('Побудка')
    await btn(w, 'Сохранить')!.trigger('click')
    await flush()
    expect(saved()).toHaveLength(1)
    expect(saved()[0]).toMatchObject({ id: a.id, label: 'Побудка', enabled: true, hour: 6, minute: 45 })
  })

  it('черновик не трогает будильник до «Сохранить»', async () => {
    const a = existing()
    const w = await open(String(a.id))
    await w.find('#alarm-name').setValue('Черновик')
    await btn(w, 'Отмена')!.trigger('click')
    expect(saved()[0]!.label).toBe('Подъём')
  })

  it('удаление в два нажатия: сначала «Точно удалить?», второе нажатие удаляет и уходит', async () => {
    const a = existing()
    const w = await open(String(a.id))
    await btn(w, 'Удалить будильник')!.trigger('click')
    expect(saved()).toHaveLength(1)
    expect(btn(w, 'Точно удалить?')).toBeDefined()
    await btn(w, 'Точно удалить?')!.trigger('click')
    expect(saved()).toHaveLength(0)
    expect(h.melody.stop).toHaveBeenCalled()
    expect(h.router.replace).toHaveBeenCalledWith('/alarm')
  })

  it('через 3 секунды без второго нажатия кнопка возвращается', async () => {
    const a = existing()
    const w = await open(String(a.id))
    await btn(w, 'Удалить будильник')!.trigger('click')
    await vi.advanceTimersByTimeAsync(2999)
    expect(btn(w, 'Точно удалить?')).toBeDefined()
    await vi.advanceTimersByTimeAsync(1)
    await nextTick()
    expect(btn(w, 'Удалить будильник')).toBeDefined()
    expect(saved()).toHaveLength(1)
  })

  it('уход со страницы снимает таймер подтверждения', async () => {
    const a = existing()
    const w = await open(String(a.id))
    await btn(w, 'Удалить будильник')!.trigger('click')
    w.unmount()
    wrapper = null
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('правка будильника: мелодия', () => {
  it('кнопка «Послушать мелодию» переключает воспроизведение, подпись следует за состоянием', async () => {
    const w = await open()
    expect(w.find('.play').attributes('aria-label')).toBe('Послушать мелодию')
    await w.find('.play').trigger('click')
    expect(h.melody.toggle).toHaveBeenCalledTimes(1)
    playing.value = true
    await nextTick()
    expect(w.find('.play').attributes('aria-label')).toBe('Остановить мелодию')
  })

  it('уход со страницы останавливает мелодию', async () => {
    const w = await open()
    h.melody.stop.mockClear()
    w.unmount()
    wrapper = null
    expect(h.melody.stop).toHaveBeenCalledTimes(1)
  })
})
