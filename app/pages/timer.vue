<script setup lang="ts">
// «Таймер» (макеты «Таймер, выбор времени», «Таймер, идёт», «Таймер, пауза»).
// Звонок таймера: отдельный экран pages/timer-ring.vue, его открывает useCountdownRuntime.
definePageMeta({ bg: 'calm' })

const countdown = useCountdown()
const feedback = useFeedback()
const { clock } = useAppSettings()
const now = useNow()
const nowMs = computed(() => now.value?.getTime() ?? Date.now())

const status = countdown.status
const picking = computed(() => status.value === 'idle')

// ---------- выбор времени ----------
// Барабаны могут стоять на нулях (идёт прокрутка), поэтому у них свои числа; в таймер уходит только срок больше нуля.
const initial = fromSeconds(countdown.selected.value)
const h = ref(initial.h)
const m = ref(initial.m)
const s = ref(initial.s)
const total = computed(() => toSeconds(h.value, m.value, s.value))

watch(total, (t) => {
  if (t > 0) countdown.selected.value = t
})
// после «Сбросить» барабаны показывают тот же срок, с которого начинали
watch(picking, (on) => {
  if (on) showSeconds(countdown.selected.value)
})

function showSeconds(seconds: number) {
  const p = fromSeconds(seconds)
  h.value = p.h
  m.value = p.m
  s.value = p.s
}

const quick = QUICK_MINUTES.map((min) => ({ value: min * 60, label: `${min} мин` }))
const quickValue = computed(() => (quick.some((q) => q.value === total.value) ? total.value : 0))
function pickQuick(value: string | number) {
  showSeconds(Number(value))
}

function start() {
  if (total.value <= 0) return
  feedback.success()
  countdown.start()
}

// ---------- отсчёт ----------
const RING = 2 * Math.PI * 118
const left = computed(() => countdown.remaining(nowMs.value))
const leftText = computed(() => formatRemaining(left.value))
const dash = computed(() => `${(countdown.progress(nowMs.value) * RING).toFixed(1)} ${RING.toFixed(1)}`)
const paused = computed(() => status.value === 'paused')
const totalText = computed(() => {
  const st = countdown.state.value
  return st.status === 'idle' ? '' : `из ${formatDuration(Math.round(st.totalMs / 1000))}`
})
const endsText = computed(() => {
  const st = countdown.state.value
  if (st.status !== 'running') return 'Время остановлено'
  const at = new Date(st.endAt)
  return `Закончится в ${clock(at.getHours(), at.getMinutes())}`
})
const subtitle = computed(() => (picking.value ? 'Сколько отсчитать?' : paused.value ? 'На паузе' : 'Идёт отсчёт'))
</script>

<template>
  <main class="timer">
    <header class="timer__head">
      <div>
        <h1 class="timer__title">Таймер</h1>
        <p class="timer__sub">{{ subtitle }}</p>
      </div>
      <Mimi :size="64" alive />
    </header>

    <template v-if="picking">
      <section class="card picker" aria-label="Время таймера">
        <div class="picker__cols" aria-hidden="true">
          <span class="picker__label">часы</span>
          <span class="picker__label">минуты</span>
          <span class="picker__label">секунды</span>
        </div>
        <div class="picker__wheels">
          <TimeWheel v-model="h" :max="24" label="Часы" />
          <TimeWheel v-model="m" :max="60" label="Минуты" />
          <TimeWheel v-model="s" :max="60" label="Секунды" />
        </div>
      </section>

      <section class="card quick" aria-label="Быстрые значения">
        <h2 class="quick__title">Быстро</h2>
        <ChipSelect :model-value="quickValue" label="Быстрое время" :options="quick" @update:model-value="pickQuick" />
      </section>
    </template>

    <template v-else>
      <div class="dial">
        <svg class="dial__ring" :class="{ 'dial__ring--paused': paused }" viewBox="0 0 270 270" role="img" :aria-label="`Осталось ${leftText}`">
          <circle class="dial__track" cx="135" cy="135" r="118" />
          <circle class="dial__arc" cx="135" cy="135" r="118" :stroke-dasharray="dash" transform="rotate(-90 135 135)" />
        </svg>
        <div class="dial__text">
          <div class="dial__time" :class="{ 'dial__time--paused': paused }" role="timer">{{ leftText }}</div>
          <div class="dial__total">{{ paused ? 'на паузе' : totalText }}</div>
        </div>
      </div>
      <p class="timer__ends">{{ endsText }}</p>
    </template>

    <div class="dock-fade" aria-hidden="true" />
    <div class="dock">
      <button v-if="picking" type="button" class="dock__main" data-feedback="none" :disabled="total <= 0" @click="start">Старт</button>
      <template v-else>
        <button type="button" class="dock__main" @click="paused ? countdown.resume() : countdown.pause()">{{ paused ? 'Продолжить' : 'Пауза' }}</button>
        <button type="button" class="dock__side" @click="countdown.reset()">Сбросить</button>
      </template>
    </div>
  </main>
</template>

<style scoped>
.timer { display: flex; flex-direction: column; gap: 12px; padding-bottom: 96px; }
.timer__head { display: flex; align-items: center; justify-content: space-between; margin-top: 16px; }
.timer__title { margin: 0; font-size: 30px; font-weight: var(--fw-black); color: var(--c-primary); }
.timer__sub { margin: 0; font-size: 14px; color: var(--c-muted); }

.card { background: var(--c-card); border-radius: 24px; box-shadow: var(--shadow-card); padding: 12px 16px; }

.picker__cols, .picker__wheels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); justify-items: center; gap: 4px; }
.picker__label { font-size: 13px; font-weight: var(--fw-black); letter-spacing: 0.4px; text-transform: uppercase; color: var(--c-muted); }
/* три барабана должны влезать и в экран 320px */
.picker__wheels :deep(.wheel) { width: min(92px, 100%); }

.quick__title { margin: 0 0 8px; font-size: 13px; font-weight: var(--fw-black); letter-spacing: 0.4px; text-transform: uppercase; color: var(--c-muted); }

.dial { position: relative; align-self: center; width: min(270px, 100%); aspect-ratio: 1; margin-top: 8px; }
.dial__ring { width: 100%; height: 100%; }
.dial__track { fill: var(--c-card); stroke: var(--c-pink-pale); stroke-width: 14; }
.dial__arc { fill: none; stroke: var(--c-accent); stroke-width: 14; stroke-linecap: round; transition: stroke-dasharray 1s linear; }
.dial__ring--paused .dial__track { stroke: #ebdde6; }
.dial__ring--paused .dial__arc { stroke: #8f7a98; }
.dial__text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.dial__time { font-size: min(60px, 15vw); font-weight: var(--fw-black); line-height: 1; color: var(--c-ink); font-variant-numeric: tabular-nums; }
.dial__time--paused { color: var(--c-muted); }
.dial__total { margin-top: 8px; font-size: 15px; font-weight: var(--fw-bold); color: var(--c-muted); }
.timer__ends { margin: 4px 0 0; text-align: center; font-size: 16px; font-weight: var(--fw-bold); color: var(--c-ink); }

/* «Старт» и «Пауза» закреплены над нижней панелью; под ними затухание, чтобы контент не просвечивал */
.dock-fade {
  position: fixed;
  z-index: 4;
  left: 0;
  right: 0;
  bottom: calc(88px + env(safe-area-inset-bottom));
  height: 112px;
  background: linear-gradient(180deg, rgba(255, 225, 236, 0), rgba(255, 225, 236, 0.96) 55%);
  pointer-events: none;
}
.dock {
  position: fixed;
  z-index: 5;
  left: max(var(--space-page), calc((100vw - 432px) / 2));
  right: max(var(--space-page), calc((100vw - 432px) / 2));
  bottom: calc(100px + env(safe-area-inset-bottom));
  display: flex;
  gap: 12px;
}
.dock__main, .dock__side {
  min-height: 60px;
  padding: 0 24px;
  border: 0;
  border-radius: 30px;
  font-weight: var(--fw-black);
  cursor: pointer;
}
.dock__main { flex: 1; background: var(--c-accent); color: #fff; font-size: 20px; box-shadow: var(--shadow-button); }
.dock__side { flex: none; background: var(--c-card); color: var(--c-primary); font-size: 18px; }
.dock__main:disabled { opacity: 0.5; box-shadow: none; cursor: default; }
.dock__main:focus-visible, .dock__side:focus-visible { outline: 3px solid var(--c-primary); outline-offset: 3px; }

@media (prefers-reduced-motion: reduce) {
  .dial__arc { transition: none; }
}
</style>
