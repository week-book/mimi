<script setup lang="ts">
// Барабан выбора часа или минуты: три строки, средняя выбрана (как в макете «Новый будильник»).
// Крутится пальцем, колесом мыши, стрелками ↑↓; закольцован (после 59 идёт 00).
// Технически: список из пяти одинаковых кругов чисел, scroll-snap держит строку по центру,
// а когда прокрутка успокоилась, барабан незаметно возвращается в средний круг.
const props = defineProps<{
  max: number // 24 для часов, 60 для минут
  label: string // для скринридера: «Часы»
}>()
const model = defineModel<number>({ required: true })

const ITEM = 56 // высота строки, px; видно три строки
const CYCLES = 5

const feedback = useFeedback()
const el = ref<HTMLElement | null>(null)
const centerIdx = ref(0)
let raf = 0
let settleTimer: ReturnType<typeof setTimeout> | undefined
// Строка, к которой барабан едет сам (стрелки, щелчок по строке). Пока плавная прокрутка не доехала,
// scrollTop и события прокрутки показывают промежуточные строки. Если считать следующее нажатие от них,
// шаги теряются, и тем чаще, чем медленнее кадры (слабый телефон, WebKit, загруженный CI).
// Поэтому следующий шаг считается от цели, а settle() ждёт, пока прокрутка до неё дойдёт.
let pendingIdx: number | null = null
let settleWaits = 0
const MAX_SETTLE_WAITS = 40 // 40 × 60 мс: страховка, если прокрутку что-то прервало

const items = computed(() => Array.from({ length: props.max * CYCLES }, (_, i) => i % props.max))
const valueAt = (idx: number) => ((idx % props.max) + props.max) % props.max

// Шаг, сделанный человеком: в центре другая цифра. Программные перестановки сюда не заходят.
function stepTo(idx: number) {
  if (valueAt(idx) !== valueAt(centerIdx.value)) feedback.wheel()
  centerIdx.value = idx
}

function jumpTo(idx: number, smooth: boolean) {
  pendingIdx = smooth ? idx : null
  settleWaits = 0
  el.value?.scrollTo({ top: (idx - 1) * ITEM, behavior: smooth ? 'smooth' : 'instant' })
  if (smooth) stepTo(idx)
  else centerIdx.value = idx
  // события прокрутки могут не прийти (уже стоим на этой строке, кадры встали): settle должен сработать в любом случае
  if (smooth) {
    clearTimeout(settleTimer)
    settleTimer = setTimeout(settle, 140)
  }
}

// пользователь взял барабан сам (колесо, палец): прежняя цель устарела
function cancelGlide() {
  pendingIdx = null
}

// ближайшая к текущему положению строка с нужным значением
function nearestIndex(value: number) {
  const base = centerIdx.value - valueAt(centerIdx.value) + value
  return [base - props.max, base, base + props.max].reduce((best, c) =>
    Math.abs(c - centerIdx.value) < Math.abs(best - centerIdx.value) ? c : best,
  )
}

function settle() {
  const node = el.value
  if (!node) return
  if (pendingIdx !== null) {
    const arrived = Math.abs(node.scrollTop - (pendingIdx - 1) * ITEM) <= 1
    if (!arrived && settleWaits++ < MAX_SETTLE_WAITS) {
      settleTimer = setTimeout(settle, 60) // ещё едем: промежуточную строку не фиксируем
      return
    }
    pendingIdx = null
  }
  let idx = Math.round(node.scrollTop / ITEM) + 1
  stepTo(idx) // до возврата в средний круг: тот молчит
  const cycle = Math.floor(idx / props.max)
  if (cycle < 1 || cycle > CYCLES - 2) {
    idx = Math.floor(CYCLES / 2) * props.max + valueAt(idx)
    jumpTo(idx, false)
  }
  centerIdx.value = idx
  const value = valueAt(idx)
  if (value !== model.value) model.value = value
}

function onScroll() {
  if (!raf) {
    raf = requestAnimationFrame(() => {
      raf = 0
      // пока едем к цели, подсвеченной остаётся цель, а не промежуточная строка
      if (el.value && pendingIdx === null) stepTo(Math.round(el.value.scrollTop / ITEM) + 1)
    })
  }
  clearTimeout(settleTimer)
  settleTimer = setTimeout(settle, 140)
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
  e.preventDefault()
  jumpTo((pendingIdx ?? centerIdx.value) + (e.key === 'ArrowDown' ? 1 : -1), true)
}

onMounted(() => {
  jumpTo(Math.floor(CYCLES / 2) * props.max + valueAt(model.value), false)
})
onBeforeUnmount(() => {
  clearTimeout(settleTimer)
  if (raf) cancelAnimationFrame(raf)
})

// значение поменяли снаружи (например, открыли существующий будильник)
watch(model, (v) => {
  if (v !== valueAt(centerIdx.value)) jumpTo(nearestIndex(v), false)
})
</script>

<template>
  <div class="wheel">
    <div class="wheel__pill" aria-hidden="true" />
    <div
      ref="el"
      class="wheel__list"
      role="spinbutton"
      tabindex="0"
      :aria-label="label"
      :aria-valuemin="0"
      :aria-valuemax="max - 1"
      :aria-valuenow="model"
      :aria-valuetext="pad2(model)"
      @scroll.passive="onScroll"
      @wheel.passive="cancelGlide"
      @touchstart.passive="cancelGlide"
      @keydown="onKey"
    >
      <div
        v-for="(n, i) in items"
        :key="i"
        class="wheel__item"
        :class="{ 'wheel__item--on': i === centerIdx }"
        aria-hidden="true"
        @click="jumpTo(i, true)"
      >
        {{ pad2(n) }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.wheel { position: relative; width: 92px; height: 168px; }
.wheel__pill {
  position: absolute;
  left: 0;
  right: 0;
  top: 53px;
  height: 62px;
  border-radius: 20px;
  background: var(--c-pink-pale);
}
.wheel__list {
  position: relative;
  height: 100%;
  overflow-y: auto;
  scroll-snap-type: y mandatory;
  scrollbar-width: none;
  overscroll-behavior: contain;
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 22%, #000 78%, transparent 100%);
  mask-image: linear-gradient(180deg, transparent 0, #000 22%, #000 78%, transparent 100%);
}
.wheel__list::-webkit-scrollbar { display: none; }
.wheel__list:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; border-radius: 20px; }
.wheel__item {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  scroll-snap-align: center;
  font-size: 26px;
  font-weight: var(--fw-bold);
  color: #c9b8d6;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  user-select: none;
  transition: color 0.12s, font-size 0.12s;
}
/* пока барабан держат, соседние цифры темнее; цифра в центре «щёлкает» */
.wheel__list:active .wheel__item:not(.wheel__item--on) { color: #9a8aa8; }
.wheel__item--on { font-size: 48px; font-weight: var(--fw-black); color: var(--c-primary); }
.wheel__item--on { animation: wheel-click 0.1s ease-out; }
@keyframes wheel-click { from { scale: 0.92; } }
@media (prefers-reduced-motion: reduce) {
  .wheel__item--on { animation: none; }
}
</style>
