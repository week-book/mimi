<script setup lang="ts">
/**
 * Мими — зайка. Рисунок один в один из макета.
 *
 * Использование:
 *   <Mimi />                         открытые глаза, 130px, покачивается
 *   <Mimi eyes="closed" :size="64" />
 *   <Mimi night :bob="false" />      ночная шёрстка (экран «Сон»)
 */
const props = withDefaults(
  defineProps<{
    eyes?: 'open' | 'closed'
    size?: number | string // число = px, строка = любая CSS-единица
    night?: boolean
    bob?: boolean
  }>(),
  { eyes: 'open', size: 130, night: false, bob: true },
)

const dimension = computed(() =>
  typeof props.size === 'number' ? `${props.size}px` : props.size,
)
</script>

<template>
  <svg
    class="mimi"
    :class="{ 'mimi--night': night, 'anim-bob': bob }"
    :style="{ width: dimension, height: dimension }"
    viewBox="0 0 120 120"
    role="img"
    aria-label="Зайка Мими"
  >
    <!-- уши -->
    <ellipse cx="40" cy="30" rx="12" ry="26" class="mimi__fur" />
    <ellipse cx="80" cy="30" rx="12" ry="26" class="mimi__fur" transform="rotate(8 80 30)" />
    <ellipse cx="40" cy="32" rx="6" ry="17" class="mimi__ear" />
    <ellipse cx="80" cy="32" rx="6" ry="17" class="mimi__ear" transform="rotate(8 80 32)" />

    <!-- голова и щёчки -->
    <circle cx="60" cy="72" r="42" class="mimi__fur" />
    <circle cx="34" cy="82" r="8" class="mimi__cheek" />
    <circle cx="86" cy="82" r="8" class="mimi__cheek" />

    <!-- глаза -->
    <template v-if="eyes === 'open'">
      <circle cx="46" cy="68" r="4.5" class="mimi__ink" />
      <circle cx="74" cy="68" r="4.5" class="mimi__ink" />
      <circle cx="47.5" cy="66.5" r="1.5" fill="#fff" />
      <circle cx="75.5" cy="66.5" r="1.5" fill="#fff" />
    </template>
    <path
      v-else
      d="M39 68q7 7 14 0M67 68q7 7 14 0"
      class="mimi__line"
      stroke-width="3.5"
    />

    <!-- носик и ротик -->
    <ellipse cx="60" cy="77" rx="3.5" ry="2.5" class="mimi__nose" />
    <path d="M54 83q6 6 12 0" class="mimi__line" stroke-width="3" />
  </svg>
</template>

<style scoped>
.mimi {
  --mimi-fur: #ffffff;
  --mimi-ear: var(--c-pink-light);
  display: block;
  flex: none;
}
.mimi--night {
  --mimi-fur: var(--c-night-fur);
  --mimi-ear: var(--c-night-ear);
}

.mimi__fur { fill: var(--mimi-fur); }
.mimi__ear { fill: var(--mimi-ear); }
.mimi__cheek { fill: var(--c-pink-soft); opacity: 0.8; }
.mimi__ink { fill: var(--c-ink); }
.mimi__nose { fill: var(--c-pink); }
.mimi__line { fill: none; stroke: var(--c-ink); stroke-linecap: round; }
</style>
