<script setup lang="ts">
// Карточки выбранных городов по две в ряд. Список собирается в «Настройках».
const { cities, hour12 } = useAppSettings()
const now = useNow()
// метка AM/PM набирается мельче цифр, поэтому делим строку
const split = (text: string) => text.split(' ')
</script>

<template>
  <section v-if="cities.length" class="world" aria-label="Время в других городах">
    <div v-for="c in cities" :key="c.tz" class="world__card">
      <div class="world__city">{{ c.name }}</div>
      <time class="world__time"><template v-for="(part, i) in split(now ? timeIn(now, c.tz, hour12) : '--:--')" :key="i"><span :class="{ world__period: i }">{{ i ? ` ${part}` : part }}</span></template></time>
    </div>
  </section>
</template>

<style scoped>
.world { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.world__card {
  padding: 16px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
}
.world__period { font-size: 0.45em; }
.world__city { font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }
.world__time {
  display: block;
  font-size: 30px;
  font-weight: var(--fw-black);
  color: var(--c-primary);
  font-variant-numeric: tabular-nums;
}
</style>
