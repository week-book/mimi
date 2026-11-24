<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <section class="card">
    <h2 class="card__title">{{ title }}</h2>
    <slot />
  </section>
</template>

<style scoped>
.card {
  padding: 12px 16px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
}
.card__title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: var(--fw-black);
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: var(--c-muted);
}
</style>
