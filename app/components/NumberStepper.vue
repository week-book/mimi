<script setup lang="ts">
// Строка «Вдох  [−] 4 [+]» для ритма «Своё»
const props = defineProps<{ label: string; min: number; max: number }>()
const model = defineModel<number>({ required: true })

function change(delta: number) {
  model.value = Math.min(props.max, Math.max(props.min, model.value + delta))
}
</script>

<template>
  <div class="stepper">
    <span class="stepper__label">{{ label }}</span>
    <div class="stepper__controls">
      <button
        type="button"
        data-feedback="stepper"
        class="stepper__btn"
        :aria-label="`${label}: меньше`"
        :disabled="model <= min"
        @click="change(-1)"
      >
        −
      </button>
      <span class="stepper__value" aria-live="polite">{{ model }} <small>сек</small></span>
      <button
        type="button"
        data-feedback="stepper"
        class="stepper__btn"
        :aria-label="`${label}: больше`"
        :disabled="model >= max"
        @click="change(1)"
      >
        +
      </button>
    </div>
  </div>
</template>

<style scoped>
.stepper { display: flex; align-items: center; justify-content: space-between; }
.stepper__label { font-size: 15px; font-weight: var(--fw-bold); color: var(--c-ink); }
.stepper__controls { display: flex; align-items: center; gap: 6px; }
.stepper__btn {
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  font-size: 22px;
  font-weight: var(--fw-black);
  line-height: 1;
  background: var(--c-card-tint);
  color: var(--c-primary);
  cursor: pointer;
}
.stepper__btn { --press-scale: 0.92; }
.stepper__btn:disabled { opacity: 0.4; cursor: default; }
.stepper__btn:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
.stepper__value {
  min-width: 56px;
  text-align: center;
  font-size: 18px;
  font-weight: var(--fw-black);
  color: var(--c-primary);
  font-variant-numeric: tabular-nums;
}
.stepper__value small { font-size: 12px; font-weight: var(--fw-bold); color: var(--c-muted); }
</style>
