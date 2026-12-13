<script setup lang="ts">
/**
 * Мими — зайка. Рисунок один в один из макета, плюс настроение и реакции.
 *
 * Использование:
 *   <Mimi />                         открытые глаза, 130px, покачивается
 *   <Mimi eyes="closed" :size="64" />
 *   <Mimi alive />                   настроение по времени суток + реагирует на нажатия
 *   <Mimi mood="yawny" />            настроение задано руками
 *
 * Настроения: sleepy (сонная: глазки-щёлочки, медленное покачивание), lively (бодрая:
 * моргает и подпрыгивает), yawny (зевает раз в несколько секунд), asleep (спит).
 */
import type { MimiMood } from '~/utils/mood'

const props = withDefaults(
  defineProps<{
    eyes?: 'open' | 'closed'
    size?: number | string // число = px, строка = любая CSS-единица
    bob?: boolean
    mood?: MimiMood | null
    smile?: boolean // широкая улыбка (финал сессии)
    alive?: boolean // true: настроение берётся из времени суток, нажатия вызывают реакции
  }>(),
  { eyes: 'open', size: 130, bob: true, mood: null, alive: false, smile: false },
)

const dimension = computed(() =>
  typeof props.size === 'number' ? `${props.size}px` : props.size,
)

const now = useNow()
const sounds = useUiSounds()

const currentMood = computed<MimiMood | null>(() => {
  if (props.mood) return props.mood
  if (props.alive && now.value) return moodFor(now.value)
  return null
})

// --- Реакции на нажатия ---
type Reaction = 'giggle' | 'wiggle' | 'blink' | null
const reaction = ref<Reaction>(null)
const hearts = ref(0) // ключ для перезапуска сердечек
let reactionTimer: ReturnType<typeof setTimeout> | undefined
let tapCount = 0

function react(kind: Exclude<Reaction, null>, ms: number) {
  reaction.value = null
  // сбросить и поставить заново на следующем кадре, чтобы анимация перезапустилась
  requestAnimationFrame(() => {
    reaction.value = kind
    if (kind === 'giggle') hearts.value++
  })
  clearTimeout(reactionTimer)
  reactionTimer = setTimeout(() => (reaction.value = null), ms)
}

function onTap() {
  if (!props.alive) return
  tapCount++
  const m = currentMood.value
  // Каждое нажатие немного разное; сонная и вечерняя Мими реагируют по-своему
  if (m === 'yawny' && tapCount % 3 === 0) {
    yawning.value = true
    sounds.yawn()
    setTimeout(() => (yawning.value = false), 1600)
    return
  }
  const kinds: [Exclude<Reaction, null>, number][] = [['giggle', 1100], ['wiggle', 700], ['blink', 400]]
  const [kind, ms] = kinds[tapCount % kinds.length]!
  react(kind, ms)
  if (kind === 'giggle') sounds.giggle()
  else sounds.tap()
}

// --- Зевота вечером: сама, раз в 9-16 секунд ---
const yawning = ref(false)
let yawnTimer: ReturnType<typeof setTimeout> | undefined
function scheduleYawn() {
  clearTimeout(yawnTimer)
  yawnTimer = setTimeout(() => {
    if (currentMood.value === 'yawny' && props.alive) {
      yawning.value = true
      setTimeout(() => (yawning.value = false), 1600)
    }
    scheduleYawn()
  }, 9000 + Math.random() * 7000)
}
onMounted(scheduleYawn)
onBeforeUnmount(() => {
  clearTimeout(yawnTimer)
  clearTimeout(reactionTimer)
})

// глаза: закрыты, если так просили, если Мими спит или если сейчас зевает/хихикает
const eyesShut = computed(
  () => props.eyes === 'closed' || currentMood.value === 'asleep' || yawning.value || reaction.value === 'giggle',
)
const eyesSleepy = computed(() => currentMood.value === 'sleepy' && !eyesShut.value)
const eyesBlinking = computed(() => reaction.value === 'blink')
const lively = computed(() => currentMood.value === 'lively' && !eyesShut.value)
</script>

<template>
  <span
    class="mimi-wrap"
    :class="{ 'mimi-wrap--alive': alive }"
    :style="{ width: dimension, height: dimension }"
  >
    <svg
      class="mimi"
      :class="[
        {
          'anim-bob': bob && currentMood !== 'asleep',
          'mimi--slow': currentMood === 'sleepy' || currentMood === 'yawny',
          'mimi--hop': currentMood === 'lively' && bob,
          'mimi--wiggle': reaction === 'wiggle',
        },
      ]"
      :style="{ width: dimension, height: dimension }"
      viewBox="0 0 120 120"
      role="img"
      aria-label="Зайка Мими"
      @click="onTap"
    >
      <!-- уши -->
      <g class="mimi__ears" :class="{ 'mimi__ears--droop': currentMood === 'sleepy' }">
        <ellipse cx="40" cy="30" rx="12" ry="26" class="mimi__fur" />
        <ellipse cx="80" cy="30" rx="12" ry="26" class="mimi__fur" transform="rotate(8 80 30)" />
        <ellipse cx="40" cy="32" rx="6" ry="17" class="mimi__ear" />
        <ellipse cx="80" cy="32" rx="6" ry="17" class="mimi__ear" transform="rotate(8 80 32)" />
      </g>

      <!-- голова и щёчки -->
      <circle cx="60" cy="72" r="42" class="mimi__fur" />
      <circle cx="34" cy="82" r="8" class="mimi__cheek" :class="{ 'mimi__cheek--glow': reaction === 'giggle' }" />
      <circle cx="86" cy="82" r="8" class="mimi__cheek" :class="{ 'mimi__cheek--glow': reaction === 'giggle' }" />

      <!-- глаза -->
      <template v-if="!eyesShut && !eyesSleepy">
        <g class="mimi__eyes" :class="{ 'mimi__eyes--blink': eyesBlinking || lively }">
          <circle cx="46" cy="68" r="4.5" class="mimi__ink" />
          <circle cx="74" cy="68" r="4.5" class="mimi__ink" />
          <circle cx="47.5" cy="66.5" r="1.5" fill="#fff" />
          <circle cx="75.5" cy="66.5" r="1.5" fill="#fff" />
        </g>
      </template>
      <!-- сонные глазки: полуприкрытые, с «веком» -->
      <template v-else-if="eyesSleepy">
        <g class="mimi__eyes--sleepy">
          <circle cx="46" cy="69" r="4.5" class="mimi__ink" />
          <circle cx="74" cy="69" r="4.5" class="mimi__ink" />
          <path d="M40 68.5h12M68 68.5h12" class="mimi__line" stroke-width="3.5" />
        </g>
      </template>
      <path v-else d="M39 68q7 7 14 0M67 68q7 7 14 0" class="mimi__line" stroke-width="3.5" />

      <!-- носик -->
      <ellipse cx="60" cy="77" rx="3.5" ry="2.5" class="mimi__nose" />

      <!-- ротик: улыбка, зевок или хихиканье -->
      <ellipse v-if="yawning" cx="60" cy="87" rx="5" ry="6.5" class="mimi__yawn" />
      <path v-else-if="reaction === 'giggle'" d="M52 82q8 10 16 0z" class="mimi__ink" />
      <path v-else-if="smile" d="M50 81q10 12 20 0" class="mimi__line mimi__smile" stroke-width="3" />
      <path v-else d="M54 83q6 6 12 0" class="mimi__line" stroke-width="3" />
    </svg>

    <!-- сердечки от хихиканья -->
    <svg v-if="reaction === 'giggle'" :key="hearts" class="mimi__hearts" viewBox="0 0 120 40" aria-hidden="true">
      <path class="heart heart--a" d="M30 30c-6-5-8-8-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3-2 6-8 11z" />
      <path class="heart heart--b" d="M62 28c-5-4-7-7-7-9.5a3.5 3.5 0 0 1 7-1 3.5 3.5 0 0 1 7 1c0 2.5-2 5.5-7 9.5z" />
      <path class="heart heart--c" d="M92 30c-6-5-8-8-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3-2 6-8 11z" />
    </svg>
  </span>
</template>

<style scoped>
.mimi-wrap { position: relative; display: inline-block; flex: none; }
.mimi-wrap--alive { cursor: pointer; -webkit-user-select: none; user-select: none; }

.mimi {
  --mimi-fur: #ffffff;
  --mimi-ear: var(--c-pink-light);
  display: block;
  flex: none;
}

.mimi__fur { fill: var(--mimi-fur); }
.mimi__ear { fill: var(--mimi-ear); }
.mimi__cheek { fill: var(--c-pink-soft); opacity: 0.8; transition: opacity 0.2s; }
.mimi__cheek--glow { opacity: 1; }
.mimi__ink { fill: var(--c-ink); }
.mimi__nose { fill: var(--c-pink); }
.mimi__line { fill: none; stroke: var(--c-ink); stroke-linecap: round; }
.mimi__yawn { fill: var(--c-ink); }
.mimi__smile { animation: mimi-smile 0.4s ease-out; }
@keyframes mimi-smile { from { opacity: 0.2; } }

/* сонная: покачивание медленнее, уши чуть опущены */
.mimi--slow.anim-bob { animation-duration: 6s; }
.mimi__ears { transform-origin: 60px 60px; transition: transform 0.6s; }
.mimi__ears--droop { transform: rotate(-3deg) translateY(3px); }

/* бодрая: вместо покачивания лёгкие подпрыгивания */
@keyframes mimi-hop {
  0%, 70%, 100% { transform: translateY(0) scale(1, 1); }
  78% { transform: translateY(2px) scale(1.04, 0.95); }
  88% { transform: translateY(-12px) scale(0.97, 1.04); }
  95% { transform: translateY(0) scale(1.03, 0.97); }
}
.mimi--hop.anim-bob { animation: mimi-hop 4.2s ease-in-out infinite; }

/* моргание: глаза «схлопываются» по вертикали */
@keyframes mimi-blink {
  0%, 92%, 100% { transform: scaleY(1); }
  96% { transform: scaleY(0.1); }
}
.mimi__eyes { transform-origin: 60px 68px; }
.mimi__eyes--blink { animation: mimi-blink 4s ease-in-out infinite; }

/* реакция «покрутила ушками» */
@keyframes mimi-wiggle {
  0%, 100% { transform: rotate(0); }
  20% { transform: rotate(-6deg) scale(1.04); }
  50% { transform: rotate(5deg) scale(1.04); }
  80% { transform: rotate(-3deg); }
}
.mimi--wiggle { animation: mimi-wiggle 0.7s ease-in-out; transform-origin: 50% 90%; }

/* сердечки поднимаются над головой и тают */
.mimi__hearts {
  position: absolute;
  left: 0;
  top: -18%;
  width: 100%;
  height: auto;
  pointer-events: none;
  overflow: visible;
}
.heart { fill: var(--c-pink-soft); opacity: 0; animation: heart-up 1.1s ease-out forwards; }
.heart--b { animation-delay: 0.12s; }
.heart--c { animation-delay: 0.24s; }
@keyframes heart-up {
  0% { opacity: 0; transform: translateY(8px) scale(0.6); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translateY(-22px) scale(1.1); }
}

@media (prefers-reduced-motion: reduce) {
  .mimi--hop.anim-bob, .mimi__eyes--blink, .mimi--wiggle, .heart { animation: none; }
  .heart { opacity: 1; }
}
</style>
