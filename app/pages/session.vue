<script setup lang="ts">
// Экран сессии дыхания. Логика взята из прежнего MeditationTimer.vue:
// пауза на «устройтесь поудобнее» → сессия → мягкое завершение.
// Сами useTimer, useBreathing, useBreathCue, useLofi, useWakeLock не менялись.
definePageMeta({ bg: 'session', hideNav: true })

const PREP_SECONDS = 5 // время устроиться поудобнее перед стартом
const RETURN_SECONDS = 6 // сколько показываем «Сессия завершена», потом возвращаемся

// prep — готовимся, running — идёт, paused — пауза,
// closing — время вышло, дышим до конца выдоха, done — «Сессия завершена»
type Stage = 'prep' | 'running' | 'paused' | 'closing' | 'done'

const { settings } = useSettings()
const { lofi, cue } = useMeditationAudio()

const timer = useTimer(settings.durationMinutes)
const breathing = useBreathing()
const wakeLock = useWakeLock()

breathing.config.inhale = settings.breath.inhale
breathing.config.hold = settings.breath.hold
breathing.config.exhale = settings.breath.exhale
cue.setStyle(settings.breathCueStyle)
lofi.setVolume(settings.musicVolume)

const stage = ref<Stage>('prep')
const prepCount = ref(PREP_SECONDS)

/* ---------- Счётчик секунд внутри фазы ---------- */
// useBreathing знает только название текущей фазы, а не сколько в ней осталось.
// Поэтому в момент начала каждой фазы запоминаем, когда она закончится,
// и раз в 200 мс пересчитываем, сколько секунд осталось.
const phaseSeq = ref(0) // растёт с каждой новой фазой: по нему перезапускается полоска фазы
const phaseEndsAt = ref(0)
const tickNow = ref(Date.now())

function phaseSeconds(label: string): number {
  if (label === 'Вдох') return breathing.config.inhale
  if (label === 'Задержка') return breathing.config.hold
  if (label === 'Выдох') return breathing.config.exhale
  return 0
}

function onPhaseStart(label: string) {
  tickNow.value = Date.now()
  phaseEndsAt.value = tickNow.value + phaseSeconds(label) * 1000
  phaseSeq.value++
  // подсказка для тех, кто дышит с закрытыми глазами
  if (label === 'Вдох') cue.playCue('inhale')
  else if (label === 'Задержка') cue.playCue('hold')
  else if (label === 'Выдох') cue.playCue('exhale')
}

const phaseLeft = computed(() => Math.max(1, Math.ceil((phaseEndsAt.value - tickNow.value) / 1000)))

/* ---------- Завершение и очистка ---------- */
let disposed = false
let prepId: ReturnType<typeof setInterval> | null = null
let tickId: ReturnType<typeof setInterval> | null = null
let returnId: ReturnType<typeof setTimeout> | null = null
let waitingForExhale = false

// Фаза дыхания сменилась. Реагируем сразу (flush: 'sync'), чтобы отсчёт и сигнал
// не опаздывали, а заодно ловим момент, когда начался выдох перед концом сессии.
watch(
  () => breathing.phase.value,
  (label) => {
    if (!breathing.active.value || !label) return
    onPhaseStart(label)
    if (waitingForExhale && label === 'Выдох') {
      waitingForExhale = false
      settleBreathing()
    }
  },
  { flush: 'sync' },
)

function cleanup() {
  disposed = true
  if (prepId) clearInterval(prepId)
  if (tickId) clearInterval(tickId)
  if (returnId) clearTimeout(returnId)
  prepId = tickId = returnId = null
  waitingForExhale = false
  timer.stop()
  breathing.stopBreathing()
  lofi.stop()
  wakeLock.disable()
}

async function leave() {
  if (disposed) return
  cleanup()
  await navigateTo('/calm')
}

/* ---------- Ход сессии ---------- */
function startPreparation() {
  prepId = setInterval(() => {
    prepCount.value--
    if (prepCount.value <= 0) {
      if (prepId) clearInterval(prepId)
      prepId = null
      beginSession()
    }
  }, 1000)
}

function beginSession() {
  stage.value = 'running'
  timer.start(onTimeUp)
  breathing.start()
}

function pause() {
  timer.pause()
  breathing.stopBreathing()
  wakeLock.disable()
  stage.value = 'paused'
}

function resume() {
  const before = breathing.phase.value
  wakeLock.enable()
  stage.value = 'running'
  timer.start(onTimeUp)
  breathing.start()
  // после паузы цикл снова начинается со «Вдох». Если пауза была на вдохе, название
  // фазы не поменялось и watch выше не сработает, поэтому запускаем отсчёт вручную
  if (breathing.phase.value === before) onPhaseStart(breathing.phase.value)
}

// Время сессии вышло (таймер уже сыграл колокольчик).
// Не обрываем дыхание на вдохе или задержке: дожидаемся выдоха и заканчиваем после него.
function onTimeUp() {
  stage.value = 'closing'
  if (breathing.active.value && breathing.phase.value !== 'Выдох') {
    waitingForExhale = true
  } else {
    settleBreathing()
  }
}

function settleBreathing() {
  breathing.requestGracefulStop(() => {
    if (disposed) return
    stage.value = 'done'
    returnId = setTimeout(leave, RETURN_SECONDS * 1000)
  })
}

function onPrimary() {
  if (stage.value === 'running') pause()
  else if (stage.value === 'paused') resume()
  else leave() // подготовка (отмена), завершение (пропустить / вернуться)
}

/* ---------- Что показываем ---------- */
const live = computed(() => stage.value === 'running' || stage.value === 'closing')

const title = computed(() => {
  if (stage.value === 'prep') return 'Устройтесь поудобнее'
  if (stage.value === 'paused') return 'Пауза'
  if (stage.value === 'done') return 'Сессия завершена'
  return breathing.phase.value
})
const counter = computed(() => {
  if (stage.value === 'prep') return String(prepCount.value)
  if (live.value) return String(phaseLeft.value)
  return ''
})

const primaryLabel = computed(
  () =>
    ({ prep: 'Отмена', running: 'Пауза', paused: 'Продолжить', closing: 'Пропустить', done: 'Вернуться' })[
      stage.value
    ],
)
const hint = computed(
  () =>
    ({
      prep: 'Через несколько секунд начнём',
      running: 'Сессия мягко дождётся конца выдоха и только потом закончится',
      paused: 'Сессия на паузе, время не идёт',
      closing: 'Дышим до конца выдоха',
      done: 'Не спешите возвращаться',
    })[stage.value],
)

// Круг дышит вместе с фазами: на вдохе растёт за время вдоха, на выдохе так же сжимается,
// на задержке стоит. Длительность анимации = длительность фазы из настроек.
const orbStyle = computed(() => {
  const label = breathing.phase.value
  if (!live.value || !label) return { transform: 'scale(0.92)', transitionDuration: '0.8s' }
  if (label === 'Вдох') return { transform: 'scale(1.08)', transitionDuration: `${breathing.config.inhale}s` }
  if (label === 'Выдох') return { transform: 'scale(0.92)', transitionDuration: `${breathing.config.exhale}s` }
  return { transform: 'scale(1.08)', transitionDuration: '0s' } // задержка: остаёмся как есть
})

// полоска фаз: ширина каждой части пропорциональна её длительности
const segments = computed(() => {
  const c = breathing.config
  const list = [{ key: 'Вдох', label: `вдох ${c.inhale}`, dur: c.inhale }]
  if (c.hold > 0) list.push({ key: 'Задержка', label: `задержка ${c.hold}`, dur: c.hold })
  list.push({ key: 'Выдох', label: `выдох ${c.exhale}`, dur: c.exhale })
  return list
})
const activeKey = computed(() => (live.value ? breathing.phase.value : ''))

const cueNames = { tone: 'тон', interval: 'интервал', pulses: 'пульсы', off: 'тишина' }
const ambientChip = computed(() => (settings.ambientOn ? 'Эмбиент: лоу-фай' : 'Эмбиент: выкл'))
const cueChip = computed(() => `Сигнал: ${cueNames[settings.breathCueStyle]}`)

onMounted(() => {
  // музыка могла уже играть с экрана «Покой»: start() второй раз ничего не ломает
  if (settings.ambientOn) lofi.start()
  wakeLock.enable() // экран не гаснет, пока идёт сессия
  tickId = setInterval(() => (tickNow.value = Date.now()), 200)
  startPreparation()
})

// уход с экрана любым способом (в том числе системной кнопкой «Назад»)
// останавливает таймеры, дыхание, музыку и разрешает экрану гаснуть
onBeforeUnmount(cleanup)
</script>

<template>
  <div class="session">
    <FallingPetals />

    <main class="session__body">
      <header class="session__top">
        <span class="session__top-label">Осталось</span>
        <span class="session__pill" role="timer">{{ timer.display.value }}</span>
      </header>

      <div class="session__phase">
        <h1 class="session__title" :class="{ 'session__title--long': title.length > 9 }">
          {{ title }}
        </h1>
        <p class="session__count">{{ counter }}&nbsp;</p>
      </div>

      <div class="session__orbwrap">
        <div class="session__halo">
          <div class="session__orb" :style="orbStyle">
            <Mimi eyes="closed" size="min(130px, 43cqmin)" />
          </div>
        </div>
      </div>

      <div class="session__strip" aria-hidden="true">
        <div v-for="s in segments" :key="s.key" class="seg" :style="{ flex: `${s.dur} 1 0` }">
          <div class="seg__bar">
            <span
              v-if="activeKey === s.key"
              :key="phaseSeq"
              class="seg__fill"
              :style="{ animationDuration: `${s.dur}s` }"
            />
          </div>
          <span class="seg__label">{{ s.label }}</span>
        </div>
      </div>

      <div class="session__chips">
        <span class="session__chip">{{ ambientChip }}</span>
        <span class="session__chip">{{ cueChip }}</span>
      </div>

      <div class="session__actions">
        <button type="button" class="btn btn--primary" @click="onPrimary">{{ primaryLabel }}</button>
        <button v-if="stage === 'running' || stage === 'paused'" type="button" class="btn btn--light" @click="leave">
          Закончить
        </button>
      </div>

      <p class="session__hint" aria-live="polite">{{ hint }}</p>
    </main>
  </div>
</template>

<style scoped>
.session { position: relative; }

/* лепестки лежат под содержимым */
.session__body {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
  /* высота экрана без отступов оболочки (28 сверху и снизу + вырезы) */
  height: calc(100dvh - 56px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  min-height: 600px;
}

.session__top { display: flex; align-items: center; justify-content: space-between; color: var(--c-primary); }
.session__top-label { font-size: 15px; font-weight: var(--fw-bold); }
.session__pill {
  padding: 6px 14px;
  border-radius: var(--r-chip);
  background: rgba(255, 255, 255, 0.7);
  font-size: 15px;
  font-weight: var(--fw-black);
  font-variant-numeric: tabular-nums;
}

.session__phase { margin-top: 18px; text-align: center; }
.session__title {
  margin: 0;
  font-size: 44px;
  font-weight: var(--fw-black);
  line-height: 1;
  color: var(--c-primary);
}
/* Длинные надписи («Устройтесь поудобнее», «Сессия завершена») остаются в одну строку той же высоты,
   что и «Вдох», поэтому круг не подпрыгивает при смене этапов. */
.session__title--long { font-size: clamp(22px, 7vw, 28px); line-height: 44px; white-space: nowrap; }
.session__count {
  min-height: 28px;
  margin: 8px 0 0;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--c-muted);
  font-variant-numeric: tabular-nums;
}

/* Круг занимает всё свободное место по высоте, но не больше 300px. Единицы cqmin
   считаются от этого контейнера: так круг и Мими сами уменьшаются на низких экранах. */
.session__orbwrap { flex: 1; min-height: 200px; display: grid; place-items: center; container-type: size; }
.session__halo {
  width: min(300px, 100cqmin);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.55);
}
.session__orb {
  width: 80%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 0 14px var(--c-pink-pale), 0 12px 34px rgba(138, 48, 85, 0.14);
  transition-property: transform;
  transition-timing-function: ease-in-out;
  will-change: transform;
}

.session__strip { display: flex; gap: 6px; padding: 0 20px; }
.seg { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.seg__bar { height: 8px; overflow: hidden; border-radius: 4px; background: var(--c-pink-seg); }
.seg__fill {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: var(--c-accent);
  transform-origin: left;
  animation: seg-fill linear forwards;
}
.seg__label { font-size: 13px; font-weight: var(--fw-bold); color: var(--c-hint); white-space: nowrap; }
@keyframes seg-fill {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.session__chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.session__chip {
  padding: 8px 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.75);
  font-size: 13px;
  font-weight: var(--fw-bold);
  color: var(--c-primary);
}

.session__actions { display: flex; gap: 12px; }
.btn {
  min-height: 60px;
  border: 0;
  border-radius: 30px;
  font-size: 18px;
  font-weight: var(--fw-black);
  cursor: pointer;
  transition: transform 0.1s;
}
.btn:active { transform: scale(0.98); }
.btn:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
.btn--primary { flex: 1; background: var(--c-accent); color: #fff; box-shadow: var(--shadow-button); }
.btn--light { flex: none; padding: 0 26px; background: var(--c-card); color: var(--c-primary); }

/* место под две строки: подсказки разной длины не двигают круг */
.session__hint { min-height: 32px; margin: 0; text-align: center; font-size: 12px; font-weight: var(--fw-bold); color: var(--c-hint); }

@media (prefers-reduced-motion: reduce) {
  .seg__fill { animation-duration: 0.01s !important; }
}
</style>
