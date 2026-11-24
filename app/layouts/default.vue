<script setup lang="ts">
const route = useRoute()
// страница выбирает фон через definePageMeta({ bg: 'calm' | 'night' })
const variant = computed(() => (route.meta.bg as 'day' | 'calm' | 'night' | undefined) ?? 'day')
</script>

<template>
  <div class="shell" :class="{ 'shell--night': variant === 'night' }">
    <AppBackground :variant="variant" />
    <div class="shell__page">
      <slot />
    </div>
    <BottomNav />
  </div>
</template>

<style scoped>
.shell {
  position: relative;
  min-height: 100dvh;
  isolation: isolate;
}
.shell__page {
  max-width: 480px;
  margin: 0 auto;
  min-height: 100dvh;
  padding: calc(env(safe-area-inset-top) + 28px) var(--space-page)
    calc(env(safe-area-inset-bottom) + 118px);
}
.shell--night { color: var(--c-night-text-soft); }
</style>
