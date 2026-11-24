<script setup lang="ts">
// Ряд «таблеток» для выбора одного варианта: длительность, ритм, сигнал.
// Использование: <ChipSelect v-model="x" label="Длительность" :options="[{ value: 5, label: '5 мин' }]" />
type Value = string | number

defineProps<{
  options: { value: Value; label: string }[]
  label: string // для скринридера: что выбираем
}>()

const model = defineModel<Value>({ required: true })

function pick(value: Value) {
  model.value = value
}
</script>

<template>
  <div class="chips" role="group" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      class="chip"
      :class="{ 'chip--on': model === o.value }"
      :aria-pressed="model === o.value"
      @click="pick(o.value)"
    >
      {{ o.label }}
    </button>
  </div>
</template>

<style scoped>
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  min-height: 44px;
  padding: 0 12px; /* чтобы четыре чипа помещались в один ряд на экране 390px */
  border: 0;
  border-radius: 22px;
  font-size: 15px;
  font-weight: var(--fw-black);
  background: var(--c-card-tint);
  color: var(--c-primary);
  cursor: pointer;
  transition: background 0.2s, color 0.2s, transform 0.1s;
}
.chip:active { transform: scale(0.96); }
.chip--on { background: var(--c-accent); color: #fff; }
.chip:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
</style>
