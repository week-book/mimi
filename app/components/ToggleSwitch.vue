<script setup lang="ts">
defineProps<{ label: string }>() // для скринридера, например «Эмбиент»
const model = defineModel<boolean>({ required: true })
const feedback = useFeedback()

function flip() {
  // model.value после записи ещё старое (обновится, когда родитель применит v-model), поэтому считаем один раз
  const next = !model.value
  model.value = next
  feedback.toggle(next)
}
</script>

<template>
  <button
    type="button"
    role="switch"
    data-feedback="none"
    class="switch"
    :class="{ 'switch--on': model }"
    :aria-checked="model"
    :aria-label="label"
    @click="flip"
  >
    <span class="switch__knob" />
  </button>
</template>

<style scoped>
/* кнопка 56×44, видимая дорожка 50×30 внутри неё */
.switch {
  position: relative;
  flex: none;
  width: 56px;
  height: 44px;
  margin: -7px -3px;
  padding: 0;
  border: 0;
  border-radius: 22px;
  background: transparent;
  cursor: pointer;
  --press-scale: 1; /* откликается бегунком, а не сжатием */
}
.switch::before {
  content: '';
  position: absolute;
  inset: 7px 3px;
  border-radius: 15px;
  background: var(--c-track);
  transition: background 0.2s;
}
.switch--on::before { background: var(--c-accent); }
.switch__knob {
  position: absolute;
  top: 9px;
  left: 5px;
  width: 26px;
  height: 26px;
  border-radius: 13px;
  background: #fff;
  box-shadow: 0 1px 4px rgba(138, 48, 85, 0.25);
  transition: transform 0.15s;
}
.switch--on .switch__knob { transform: translateX(20px); }
@media (prefers-reduced-motion: reduce) {
  .switch__knob { transition: none; }
}
.switch:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 0; }
</style>
