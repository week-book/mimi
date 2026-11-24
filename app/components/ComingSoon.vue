<script setup lang="ts">
withDefaults(defineProps<{ title: string; text: string; night?: boolean }>(), { night: false })
</script>

<template>
  <main class="soon">
    <Mimi :eyes="night ? 'closed' : 'open'" :night="night" :size="140" />
    <h1 class="soon__title" :class="{ 'soon__title--night': night }">{{ title }}</h1>
    <p class="soon__text">{{ text }}</p>
  </main>
</template>

<style scoped>
.soon {
  min-height: calc(100dvh - 160px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
}
.soon__title { margin: 12px 0 0; font-size: 28px; font-weight: var(--fw-black); color: var(--c-primary); }
.soon__title--night { color: var(--c-night-pink); }
.soon__text { margin: 0; max-width: 28ch; color: var(--c-muted); }
</style>
