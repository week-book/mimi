<script setup lang="ts">
const route = useRoute()
// страница выбирает фон через definePageMeta({ bg: 'calm' | 'session' | 'ring' })
const variant = computed(
  () => (route.meta.bg as 'day' | 'calm' | 'session' | 'ring' | undefined) ?? 'day',
)
// и может спрятать нижнюю навигацию через definePageMeta({ hideNav: true }) (экран сессии)
const hideNav = computed(() => route.meta.hideNav === true)
</script>

<template>
  <div class="shell" :class="{ 'shell--bare': hideNav }">
    <AppBackground :variant="variant" />
    <div class="shell__page">
      <slot />
    </div>
    <SavedToast v-if="!hideNav" />
    <BottomNav v-if="!hideNav" />
  </div>
</template>

<style scoped>
.shell {
  position: relative;
  min-height: 100dvh;
  isolation: isolate;
  overflow-x: clip; /* декор (свечение, шар) не должен давать горизонтальный скролл */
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
</style>
