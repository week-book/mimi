<script setup lang="ts">
// Две карточки, как в макете. Города можно менять здесь.
const cities = [
  { name: 'Прага', tz: 'Europe/Prague' },
  { name: 'Токио', tz: 'Asia/Tokyo' },
]
const now = useNow()
</script>

<template>
  <section class="world" aria-label="Время в других городах">
    <div v-for="c in cities" :key="c.tz" class="world__card">
      <div class="world__city">{{ c.name }}</div>
      <time class="world__time">{{ now ? timeIn(now, c.tz) : '--:--' }}</time>
    </div>
  </section>
</template>

<style scoped>
.world { display: flex; gap: 12px; }
.world__card {
  flex: 1;
  padding: 16px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
}
.world__city { font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }
.world__time {
  display: block;
  font-size: 30px;
  font-weight: var(--fw-black);
  color: var(--c-primary);
  font-variant-numeric: tabular-nums;
}
</style>
