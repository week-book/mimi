<script setup lang="ts">
// Семь кружков Пн … Вс. v-model: массив ISO-номеров дней (1 = Пн … 7 = Вс).
const model = defineModel<number[]>({ required: true })

function toggle(iso: number) {
  model.value = model.value.includes(iso)
    ? model.value.filter((d) => d !== iso)
    : [...model.value, iso].sort((a, b) => a - b)
}
</script>

<template>
  <div class="days" role="group" aria-label="Повтор по дням недели">
    <button
      v-for="d in WEEK_DAYS"
      :key="d.iso"
      type="button"
      data-feedback="day"
      class="day"
      :class="{ 'day--on': model.includes(d.iso) }"
      :aria-pressed="model.includes(d.iso)"
      :aria-label="`${d.short}, ${d.full}`"
      @click="toggle(d.iso)"
    >
      {{ d.short }}
    </button>
  </div>
</template>

<style scoped>
.days { display: flex; justify-content: space-between; }
.day {
  width: 44px;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 21px;
  background: var(--c-card);
  color: var(--c-muted);
  font-size: 14px;
  font-weight: var(--fw-bold);
  box-shadow: 0 4px 12px rgba(138, 48, 85, 0.08);
  cursor: pointer;
  transition: background 0.2s, color 0.2s, transform 0.1s;
}
.day { --press-scale: 0.94; }
.day--on { background: var(--c-accent); color: #fff; font-weight: var(--fw-black); box-shadow: none; }
.day:focus-visible { outline: 3px solid var(--c-accent); outline-offset: 2px; }
/* на узких экранах семь кнопок по 44px помещаются только с заходом в поля страницы */
@media (max-width: 355px) {
  .days { margin-inline: -18px; }
}
</style>
