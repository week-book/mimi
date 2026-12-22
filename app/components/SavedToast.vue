<script setup lang="ts">
// Тёмная плашка над нижней панелью (макет «Будильники, после сохранения»).
// Область role="status" есть всегда, чтобы скринридер прочитал появившийся текст.
const { message } = useSavedToast()
</script>

<template>
  <div class="toast" role="status">
    <p v-if="message" class="toast__body">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>
      {{ message }}
    </p>
  </div>
</template>

<style scoped>
.toast {
  position: fixed;
  z-index: 6;
  left: calc(var(--space-page) + max(0px, (100vw - 480px) / 2));
  /* справа остаётся место для кнопки «+» */
  right: calc(var(--space-page) + 76px + max(0px, (100vw - 480px) / 2));
  bottom: calc(110px + env(safe-area-inset-bottom));
  pointer-events: none;
}
.toast__body {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  margin: 0;
  padding: 8px 18px 8px 14px;
  border-radius: 28px;
  background: var(--c-ink);
  box-shadow: 0 8px 20px rgba(90, 42, 68, 0.35);
  font-size: 15px;
  font-weight: var(--fw-black);
  line-height: 1.25;
  color: #fff;
  animation: toast-in 0.25s ease-out;
}
.toast__body svg { flex: none; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
@keyframes toast-in { from { opacity: 0; transform: translateY(12px); } }
@media (prefers-reduced-motion: reduce) {
  .toast__body { animation: none; }
}
</style>
