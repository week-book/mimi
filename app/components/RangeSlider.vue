<script setup lang="ts">
const props = withDefaults(
  defineProps<{ label: string; min?: number; max?: number; step?: number; disabled?: boolean }>(),
  { min: 0, max: 1, step: 0.01, disabled: false },
)
const model = defineModel<number>({ required: true })

// доля заполненной части дорожки, чтобы нарисовать «розовую» часть слева от ползунка
const fill = computed(() => `${((model.value - props.min) / (props.max - props.min)) * 100}%`)

function onInput(event: Event) {
  model.value = (event.target as HTMLInputElement).valueAsNumber
}
</script>

<template>
  <input
    class="range"
    type="range"
    :min="min"
    :max="max"
    :step="step"
    :value="model"
    :disabled="disabled"
    :aria-label="label"
    :style="{ '--fill': fill }"
    @input="onInput"
  />
</template>

<style scoped>
.range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 44px; /* высота зоны нажатия, сама дорожка тоньше */
  margin: 0;
  background: transparent;
  cursor: pointer;
}
.range:disabled { opacity: 0.45; cursor: default; }

.range::-webkit-slider-runnable-track {
  height: 8px;
  border-radius: 4px;
  background: linear-gradient(to right, var(--c-pink) var(--fill), var(--c-track) var(--fill));
}
.range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 20px;
  height: 20px;
  margin-top: -6px; /* (8 - 20) / 2: центрируем ползунок на дорожке */
  border: 0;
  border-radius: 50%;
  background: var(--c-accent);
  box-shadow: 0 1px 4px rgba(138, 48, 85, 0.3);
}
.range::-moz-range-track { height: 8px; border-radius: 4px; background: var(--c-track); }
.range::-moz-range-progress { height: 8px; border-radius: 4px; background: var(--c-pink); }
.range::-moz-range-thumb { width: 20px; height: 20px; border: 0; border-radius: 50%; background: var(--c-accent); }

.range:focus-visible { outline: none; }
.range:focus-visible::-webkit-slider-thumb { outline: 3px solid var(--c-pink); outline-offset: 2px; }
</style>
