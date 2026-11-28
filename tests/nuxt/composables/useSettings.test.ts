import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeStorage, type FakeStorage } from '../helpers/fakeStorage'

const KEY = 'mimi:calm:settings:v1'

const DEFAULTS = {
  durationMinutes: 5,
  breath: { preset: '4-4', inhale: 4, hold: 0, exhale: 4 },
  breathCueStyle: 'tone',
  ambientOn: true,
  musicVolume: 0.5,
}

let ls: FakeStorage
type Api = ReturnType<Awaited<ReturnType<typeof fresh>>['useSettings']>

/** Свежая копия модуля: `state` и `loaded` обнуляются между тестами */
async function fresh() {
  vi.resetModules()
  return await import('~/composables/useSettings')
}

/** Кладёт сохранённые настройки, загружает и отдаёт то, что получилось в состоянии */
async function loadWith(saved: unknown) {
  ls.seed(KEY, saved)
  const { useSettings } = await fresh()
  return useSettings().settings
}

beforeEach(() => {
  ls = installFakeStorage()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useSettings: загрузка', () => {
  it('пустое хранилище: значения по умолчанию, в хранилище ничего не пишется', async () => {
    const { useSettings } = await fresh()
    expect(JSON.parse(JSON.stringify(useSettings().settings))).toEqual(DEFAULTS)
    expect(ls.peek(KEY)).toBeNull()
  })

  it('нормальные данные восстанавливаются целиком', async () => {
    const saved = {
      durationMinutes: 25,
      breath: { preset: 'custom', inhale: 5, hold: 2, exhale: 7 },
      breathCueStyle: 'pulses',
      ambientOn: false,
      musicVolume: 0.8,
    }
    expect(JSON.parse(JSON.stringify(await loadWith(saved)))).toEqual(saved)
  })

  it('состояние общее: второй вызов видит те же объекты и не перечитывает хранилище', async () => {
    ls.seed(KEY, { durationMinutes: 20 })
    const { useSettings } = await fresh()
    const a = useSettings()
    ls.seed(KEY, { durationMinutes: 99 })
    const b = useSettings()
    expect(b.settings).toBe(a.settings)
    expect(b.settings.durationMinutes).toBe(20)
  })

  describe('мусор вместо данных: остаются значения по умолчанию, ничего не падает', () => {
    it.each([
      ['не JSON', '{сломалось'],
      ['обрезанный JSON', '{"durationMinutes": 3'],
      ['пустая строка', ''],
      ['null', 'null'],
      ['число', '7'],
      ['строка', '"тишина"'],
      ['true', 'true'],
      ['пустой массив', '[]'],
      ['пустой объект', '{}'],
      ['массив вместо объекта', '[{"durationMinutes":30}]'],
    ])('%s', async (_n, raw) => {
      const s = await loadWith(raw)
      expect(JSON.parse(JSON.stringify(s))).toEqual(DEFAULTS)
    })

    it('getItem бросает исключение: значения по умолчанию', async () => {
      ls.failGet = true
      const { useSettings } = await fresh()
      expect(JSON.parse(JSON.stringify(useSettings().settings))).toEqual(DEFAULTS)
    })

    it('все поля испорчены разом: всё по умолчанию', async () => {
      const s = await loadWith({
        durationMinutes: 'долго',
        breath: 'быстро',
        breathCueStyle: 42,
        ambientOn: 'да',
        musicVolume: '0.9',
      })
      expect(JSON.parse(JSON.stringify(s))).toEqual(DEFAULTS)
    })

    it('одно поле испорчено: остальные нормальные загружаются', async () => {
      const s = await loadWith({ durationMinutes: 'x', ambientOn: false, musicVolume: 0.2, breathCueStyle: 'off' })
      expect(s).toMatchObject({ durationMinutes: 5, ambientOn: false, musicVolume: 0.2, breathCueStyle: 'off' })
    })

    it('лишние неизвестные поля в состояние не попадают', async () => {
      const s = await loadWith({ durationMinutes: 10, hacker: '<script>' })
      expect(s).not.toHaveProperty('hacker')
    })
  })

  describe('durationMinutes: границы 1-180', () => {
    it.each([
      [1, 1],
      [180, 180],
      [0, 1],
      [-5, 1],
      [181, 180],
      [10_000, 180],
      [5.4, 5],
      [5.5, 6],
      [90, 90],
    ])('%s → %s', async (input, expected) => {
      expect((await loadWith({ durationMinutes: input })).durationMinutes).toBe(expected)
    })

    it.each([['"30"'], ['null'], ['true'], ['[30]'], ['{}']])('не число (%s) → 5', async (json) => {
      expect((await loadWith(`{"durationMinutes": ${json}}`)).durationMinutes).toBe(5)
    })
  })

  describe('дыхание: вдох 1-20, задержка 0-20, выдох 1-20', () => {
    const breath = async (b: unknown) => (await loadWith({ breath: b })).breath

    it.each([
      [{ inhale: 1 }, 1],
      [{ inhale: 20 }, 20],
      [{ inhale: 0 }, 1],
      [{ inhale: -3 }, 1],
      [{ inhale: 21 }, 20],
      [{ inhale: 999 }, 20],
    ])('вдох %j → %s', async (b, expected) => {
      expect((await breath(b)).inhale).toBe(expected)
    })

    it.each([
      [{ hold: 0 }, 0],
      [{ hold: 20 }, 20],
      [{ hold: -1 }, 0],
      [{ hold: 21 }, 20],
      [{ hold: 7.4 }, 7],
    ])('задержка %j → %s (ноль допустим: без задержки)', async (b, expected) => {
      expect((await breath(b)).hold).toBe(expected)
    })

    it.each([
      [{ exhale: 1 }, 1],
      [{ exhale: 20 }, 20],
      [{ exhale: 0 }, 1],
      [{ exhale: 100 }, 20],
    ])('выдох %j → %s', async (b, expected) => {
      expect((await breath(b)).exhale).toBe(expected)
    })

    it('числа строками → по умолчанию (4 / 0 / 4)', async () => {
      expect(await breath({ inhale: '6', hold: '2', exhale: '8' })).toMatchObject({ inhale: 4, hold: 0, exhale: 4 })
    })

    it.each([
      ['4-4'],
      ['6-6'],
      ['4-7-8'],
      ['custom'],
    ])('известный ритм «%s» принимается', async (preset) => {
      expect((await breath({ preset })).preset).toBe(preset)
    })

    it.each([['5-5'], [''], [4], [null], ['CUSTOM']])('неизвестный ритм %j → 4-4', async (preset) => {
      expect((await breath({ preset })).preset).toBe('4-4')
    })

    it.each([
      ['строка', 'быстро'],
      ['число', 7],
      ['null', null],
      ['true', true],
    ])('breath-%s вместо объекта: остаётся по умолчанию', async (_n, b) => {
      expect(await breath(b)).toEqual(DEFAULTS.breath)
    })

    it('breath-массив: поля не находятся, остаётся по умолчанию', async () => {
      expect(await breath([6, 0, 6])).toEqual(DEFAULTS.breath)
    })

    it('breath без части полей: недостающие по умолчанию', async () => {
      expect(await breath({ inhale: 6 })).toEqual({ preset: '4-4', inhale: 6, hold: 0, exhale: 4 })
    })
  })

  describe('сигнал дыхания', () => {
    it.each([['off'], ['tone'], ['interval'], ['pulses']])('«%s» принимается', async (style) => {
      expect((await loadWith({ breathCueStyle: style })).breathCueStyle).toBe(style)
    })

    it.each([['siren'], [''], ['TONE'], [1], [null], [['tone']]])('неизвестный стиль %j → tone', async (style) => {
      expect((await loadWith({ breathCueStyle: style })).breathCueStyle).toBe('tone')
    })
  })

  describe('громкость: 0-1', () => {
    it.each([
      [0, 0],
      [1, 1],
      [0.35, 0.35],
      [1.5, 1],
      [100, 1],
      [-0.2, 0],
      [-100, 0],
    ])('%s → %s', async (input, expected) => {
      expect((await loadWith({ musicVolume: input })).musicVolume).toBe(expected)
    })

    it.each([['"0.9"'], ['null'], ['true'], ['[1]']])('не число (%s) → 0.5', async (json) => {
      expect((await loadWith(`{"musicVolume": ${json}}`)).musicVolume).toBe(0.5)
    })
  })

  describe('ambientOn', () => {
    it('false и true сохраняются', async () => {
      expect((await loadWith({ ambientOn: false })).ambientOn).toBe(false)
      expect((await loadWith({ ambientOn: true })).ambientOn).toBe(true)
    })

    it.each([['"false"'], ['0'], ['null'], ['"да"']])('не булево (%s) → true', async (json) => {
      expect((await loadWith(`{"ambientOn": ${json}}`)).ambientOn).toBe(true)
    })
  })
})

describe('useSettings: сохранение', () => {
  it('каждый сеттер пишет в ключ mimi:calm:settings:v1 всё состояние целиком', async () => {
    const { useSettings } = await fresh()
    const api = useSettings()
    api.setDuration(20)
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ ...DEFAULTS, durationMinutes: 20 })
    api.setBreath({ preset: '4-7-8', inhale: 4, hold: 7, exhale: 8 })
    api.setBreathCueStyle('interval')
    api.setAmbient(false)
    api.setMusicVolume(0.25)
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({
      durationMinutes: 20,
      breath: { preset: '4-7-8', inhale: 4, hold: 7, exhale: 8 },
      breathCueStyle: 'interval',
      ambientOn: false,
      musicVolume: 0.25,
    })
    expect(ls.keys()).toEqual([KEY])
  })

  // Каждый сеттер проверяем отдельно: следующий вызов пишет состояние целиком и скрыл бы забытое сохранение
  it.each([
    ['setDuration', (a: Api) => a.setDuration(33), { durationMinutes: 33 }],
    ['setBreath', (a: Api) => a.setBreath({ preset: '6-6', inhale: 6, hold: 0, exhale: 6 }), { breath: { preset: '6-6', inhale: 6, hold: 0, exhale: 6 } }],
    ['setBreathCueStyle', (a: Api) => a.setBreathCueStyle('pulses'), { breathCueStyle: 'pulses' }],
    ['setAmbient', (a: Api) => a.setAmbient(false), { ambientOn: false }],
    ['setMusicVolume', (a: Api) => a.setMusicVolume(0.75), { musicVolume: 0.75 }],
  ])('%s сам сохраняет изменение в хранилище', async (_name, call, patch) => {
    const api = (await fresh()).useSettings()
    expect(ls.peek(KEY)).toBeNull()
    call(api)
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ ...DEFAULTS, ...patch })
  })

  it('записанное читается обратно после «перезапуска» (новый модуль)', async () => {
    const first = (await fresh()).useSettings()
    first.setDuration(45)
    first.setBreath({ preset: 'custom', inhale: 5, hold: 1, exhale: 9 })
    first.setBreathCueStyle('off')
    first.setAmbient(false)
    first.setMusicVolume(0.9)
    const after = (await fresh()).useSettings().settings
    expect(JSON.parse(JSON.stringify(after))).toEqual({
      durationMinutes: 45,
      breath: { preset: 'custom', inhale: 5, hold: 1, exhale: 9 },
      breathCueStyle: 'off',
      ambientOn: false,
      musicVolume: 0.9,
    })
  })

  it('setBreath копирует объект: правка исходного потом не меняет настройки', async () => {
    const api = (await fresh()).useSettings()
    const mine = { preset: 'custom' as const, inhale: 5, hold: 0, exhale: 5 }
    api.setBreath(mine)
    mine.inhale = 15
    expect(api.settings.breath.inhale).toBe(5)
  })

  // Сеттеры ничего не проверяют: контролем границ занимается интерфейс (шаги и слайдеры).
  // Но если в хранилище всё же попало лишнее, при следующем запуске значение приводится к границам.
  it('сеттеры не проверяют значения, но при следующей загрузке они приводятся к границам', async () => {
    const api = (await fresh()).useSettings()
    api.setDuration(500)
    api.setMusicVolume(7)
    api.setBreath({ preset: 'custom', inhale: 0, hold: 99, exhale: 50 })
    expect(api.settings.durationMinutes).toBe(500) // в памяти как есть
    const reloaded = (await fresh()).useSettings().settings
    expect(reloaded.durationMinutes).toBe(180)
    expect(reloaded.musicVolume).toBe(1)
    expect(reloaded.breath).toMatchObject({ inhale: 1, hold: 20, exhale: 20 })
  })

  it('setItem бросает исключение: приложение не падает, настройка живёт до закрытия', async () => {
    const api = (await fresh()).useSettings()
    ls.failSet = true
    expect(() => api.setDuration(30)).not.toThrow()
    expect(() => api.setBreath({ preset: '6-6', inhale: 6, hold: 0, exhale: 6 })).not.toThrow()
    expect(() => api.setBreathCueStyle('off')).not.toThrow()
    expect(() => api.setAmbient(false)).not.toThrow()
    expect(() => api.setMusicVolume(0.1)).not.toThrow()
    expect(api.settings.durationMinutes).toBe(30)
    expect(api.settings.musicVolume).toBe(0.1)
    expect(ls.peek(KEY)).toBeNull()
  })

  it('после мусора в хранилище первое же сохранение перезаписывает его нормальными данными', async () => {
    ls.seed(KEY, '{сломалось')
    const api = (await fresh()).useSettings()
    api.setDuration(15)
    expect(JSON.parse(ls.peek(KEY)!)).toEqual({ ...DEFAULTS, durationMinutes: 15 })
  })
})

describe('describeBreath и BREATH_PRESETS', () => {
  it('без задержки задержка в тексте не упоминается', async () => {
    const { describeBreath } = await fresh()
    expect(describeBreath({ inhale: 4, hold: 0, exhale: 4 })).toBe('вдох 4 сек · выдох 4 сек')
  })

  it('с задержкой текст идёт по порядку фаз', async () => {
    const { describeBreath } = await fresh()
    expect(describeBreath({ inhale: 4, hold: 7, exhale: 8 })).toBe('вдох 4 сек · задержка 7 сек · выдох 8 сек')
  })

  it('готовые ритмы укладываются в границы настроек и совпадают с идентификатором', async () => {
    const { BREATH_PRESETS } = await fresh()
    expect(BREATH_PRESETS.map((p) => p.id)).toEqual(['4-4', '6-6', '4-7-8'])
    for (const p of BREATH_PRESETS) {
      expect(p.inhale).toBeGreaterThanOrEqual(1)
      expect(p.inhale).toBeLessThanOrEqual(20)
      expect(p.hold).toBeGreaterThanOrEqual(0)
      expect(p.hold).toBeLessThanOrEqual(20)
      expect(p.exhale).toBeGreaterThanOrEqual(1)
      expect(p.exhale).toBeLessThanOrEqual(20)
      expect(p.id).toBe(`${p.inhale}-${p.hold ? `${p.hold}-` : ''}${p.exhale}`)
    }
  })
})
