<script setup lang="ts">
import type { BreathCueStyle, BreathPresetId } from '~/types'

definePageMeta({ bg: 'calm' })

const { settings, setDuration, setBreath, setBreathCueStyle, setAmbient, setMusicVolume } = useSettings()
const { lofi, cue } = useMeditationAudio()

/* ---------- Длительность ---------- */
// В режиме разработки (npm run dev) добавлена «1 мин», чтобы быстро проверять конец сессии.
// В сборке для телефона её нет.
const durationOptions = (import.meta.dev ? [1, 5, 10, 15, 20] : [5, 10, 15, 20]).map((m) => ({
  value: m,
  label: `${m} мин`,
}))
const duration = computed({
  get: () => settings.durationMinutes,
  set: (v: string | number) => setDuration(Number(v)),
})

/* ---------- Ритм дыхания ---------- */
const breathOptions = [
  ...BREATH_PRESETS.map((p) => ({ value: p.id, label: p.id })),
  { value: 'custom', label: 'Своё' },
]
const breathChoice = computed({
  get: () => settings.breath.preset,
  set: (v: string | number) => {
    const id = v as BreathPresetId
    if (id === 'custom') {
      // «Своё» стартует с тех чисел, что были выбраны до этого
      setBreath({ ...settings.breath, preset: 'custom' })
      return
    }
    const preset = BREATH_PRESETS.find((p) => p.id === id)!
    setBreath({ preset: id, inhale: preset.inhale, hold: preset.hold, exhale: preset.exhale })
  },
})

// шаги вдох/задержка/выдох для «Своё»: любое изменение сразу сохраняется
function customPart(key: 'inhale' | 'hold' | 'exhale') {
  return computed({
    get: () => settings.breath[key],
    set: (v: number) => setBreath({ ...settings.breath, preset: 'custom', [key]: v }),
  })
}
const inhale = customPart('inhale')
const hold = customPart('hold')
const exhale = customPart('exhale')

/* ---------- Сигналы дыхания ---------- */
const cueOptions: { value: BreathCueStyle; label: string }[] = [
  { value: 'tone', label: 'Тон' },
  { value: 'interval', label: 'Интервал' },
  { value: 'pulses', label: 'Пульсы' },
  { value: 'off', label: 'Тишина' },
]
const cueChoice = computed({
  get: () => settings.breathCueStyle,
  set: (v: string | number) => setBreathCueStyle(v as BreathCueStyle),
})

// «Послушать вдох и выдох»: проигрываем выбранный сигнал для каждой фазы по очереди.
// Если у ритма есть задержка (4-7-8), её сигнал тоже звучит между вдохом и выдохом.
type CuePhase = 'inhale' | 'hold' | 'exhale'
const CUE_GAP_MS = 1600
const listening = ref(false)
let listenTimers: ReturnType<typeof setTimeout>[] = []

function clearListenTimers() {
  listenTimers.forEach(clearTimeout)
  listenTimers = []
}

function listen() {
  if (listening.value || settings.breathCueStyle === 'off') return
  listening.value = true
  const phases: CuePhase[] = ['inhale', ...(settings.breath.hold > 0 ? (['hold'] as const) : []), 'exhale']
  phases.forEach((phase, i) => {
    listenTimers.push(setTimeout(() => cue.preview(phase, settings.breathCueStyle), i * CUE_GAP_MS))
  })
  listenTimers.push(setTimeout(() => (listening.value = false), phases.length * CUE_GAP_MS))
}

/* ---------- Эмбиент ---------- */
// Переключатель сразу включает музыку, чтобы можно было подобрать громкость на слух.
// Выключили или ушли с экрана — музыка стихает.
const ambientOn = computed({
  get: () => settings.ambientOn,
  set: (on: boolean) => {
    setAmbient(on)
    if (on) lofi.start()
    else lofi.stop()
  },
})
const volume = computed({
  get: () => settings.musicVolume,
  set: (v: number) => {
    lofi.setVolume(v)
    setMusicVolume(v)
  },
})
lofi.setVolume(settings.musicVolume)

/* ---------- Начать ---------- */
// Если уходим в сессию, музыка не должна стихнуть и начаться заново: передаём её дальше.
let handoff = false

async function begin() {
  handoff = true
  // запускаем здесь, по нажатию: браузер разрешает звук только после действия пользователя
  if (settings.ambientOn) lofi.start()
  await navigateTo('/session')
}

onBeforeUnmount(() => {
  clearListenTimers()
  if (!handoff) lofi.stop()
})
</script>

<template>
  <main class="calm">
    <header class="calm__head">
      <div>
        <h1 class="calm__title">Покой</h1>
        <p class="calm__sub">Настрой всё под себя</p>
      </div>
      <Mimi eyes="closed" :size="64" />
    </header>

    <SettingCard title="Длительность">
      <ChipSelect v-model="duration" label="Длительность" :options="durationOptions" />
    </SettingCard>

    <SettingCard title="Ритм дыхания">
      <ChipSelect v-model="breathChoice" label="Ритм дыхания" :options="breathOptions" />
      <div v-if="settings.breath.preset === 'custom'" class="calm__steppers">
        <NumberStepper v-model="inhale" label="Вдох" :min="1" :max="20" />
        <NumberStepper v-model="hold" label="Задержка" :min="0" :max="20" />
        <NumberStepper v-model="exhale" label="Выдох" :min="1" :max="20" />
      </div>
      <p class="calm__summary">{{ describeBreath(settings.breath) }}</p>
    </SettingCard>

    <SettingCard title="Сигналы дыхания">
      <ChipSelect v-model="cueChoice" label="Сигналы дыхания" :options="cueOptions" />
      <button
        type="button"
        class="calm__listen"
        :disabled="listening || settings.breathCueStyle === 'off'"
        @click="listen"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
        {{ listening ? 'Слушаем…' : 'Послушать вдох и выдох' }}
      </button>
    </SettingCard>

    <SettingCard title="Эмбиент">
      <div class="calm__row">
        <div>
          <div class="calm__row-title">Мягкий лоу-фай</div>
          <div class="calm__row-sub">тёплые джазовые аккорды</div>
        </div>
        <ToggleSwitch v-model="ambientOn" label="Эмбиент" />
      </div>
      <div class="calm__volume">
        <span class="calm__volume-label">Громкость</span>
        <RangeSlider v-model="volume" label="Громкость эмбиента" :disabled="!settings.ambientOn" />
      </div>
    </SettingCard>

    <button type="button" class="calm__start" @click="begin">Начать</button>
  </main>
</template>

<style scoped>
.calm { display: flex; flex-direction: column; gap: 12px; }

.calm__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.calm__title { margin: 0; font-size: 30px; font-weight: var(--fw-black); color: var(--c-primary); }
.calm__sub { margin: 0; font-size: 14px; color: var(--c-muted); }

.calm__steppers { display: flex; flex-direction: column; gap: 4px; margin-top: 10px; }
.calm__summary { margin: 10px 0 0; font-size: 14px; font-weight: var(--fw-bold); color: var(--c-ink); }

.calm__listen {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 14px;
  font-weight: var(--fw-black);
  color: var(--c-accent);
  cursor: pointer;
}
.calm__listen svg { fill: currentColor; }
.calm__listen:disabled { opacity: 0.5; cursor: default; }
.calm__listen:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; border-radius: 8px; }

.calm__row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.calm__row-title { font-size: 16px; font-weight: var(--fw-black); color: var(--c-ink); }
.calm__row-sub { font-size: 13px; color: var(--c-muted); }

.calm__volume { display: flex; align-items: center; gap: 10px; margin-top: 4px; }
.calm__volume-label { flex: none; font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }

.calm__start {
  min-height: 60px;
  margin-top: 4px;
  border: 0;
  border-radius: 30px;
  background: var(--c-accent);
  color: #fff;
  font-size: 20px;
  font-weight: var(--fw-black);
  box-shadow: var(--shadow-button);
  cursor: pointer;
  transition: transform 0.1s;
}
.calm__start:active { transform: scale(0.98); }
.calm__start:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
</style>
