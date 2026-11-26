<script setup lang="ts">
const route = useRoute()
// страница выбирает фон через definePageMeta({ bg: 'calm' | 'night' | 'session' | 'ring' })
const variant = computed(
  () => (route.meta.bg as 'day' | 'calm' | 'night' | 'session' | 'ring' | undefined) ?? 'day',
)
// и может спрятать нижнюю навигацию через definePageMeta({ hideNav: true }) (экран сессии)
const hideNav = computed(() => route.meta.hideNav === true)
</script>

<template>
  <div class="shell" :class="{ 'shell--night': variant === 'night', 'shell--bare': hideNav }">
    <AppBackground :variant="variant" />
    <div class="shell__page">
      <slot />
    </div>
    <BottomNav v-if="!hideNav" :night="variant === 'night'" />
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
/* без нижней навигации место под неё не нужно */
.shell--bare .shell__page { padding-bottom: calc(env(safe-area-inset-bottom) + 28px); }
.shell--night { color: var(--c-night-text-soft); }
</style>
