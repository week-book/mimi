<script setup lang="ts">
// night: тёмная панель на экране «Сон»
defineProps<{ night?: boolean }>()
const sounds = useUiSounds()

// Иконки из макета (обводка 1.8)
const items = [
  { to: '/', label: 'Часы', paths: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z', 'M12 7v5l3 2'] },
  { to: '/alarm', label: 'Будильник', paths: ['M6 17h12l-1.5-2V10a4.5 4.5 0 0 0-9 0v5zM10 20h4'] },
  {
    to: '/calm',
    label: 'Покой',
    paths: ['M12 19c-4 0-7-3-7-7 3 0 5 1 7 3 2-2 4-3 7-3 0 4-3 7-7 7zM12 15c-2-2-2-6 0-9 2 3 2 7 0 9z'],
  },
  { to: '/sleep', label: 'Сон', paths: ['M18 14.5A7 7 0 0 1 9.5 6 7 7 0 1 0 18 14.5z'] },
]
</script>

<template>
  <nav class="nav" :class="{ 'nav--night': night }" aria-label="Основная навигация">
    <NuxtLink v-for="it in items" :key="it.to" :to="it.to" class="nav__item" @click="sounds.tap()">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" class="nav__icon">
        <path v-for="p in it.paths" :key="p" :d="p" />
      </svg>
      <span>{{ it.label }}</span>
    </NuxtLink>
  </nav>
</template>

<style scoped>
.nav {
  position: fixed;
  z-index: 10;
  left: 16px;
  right: 16px;
  bottom: calc(20px + env(safe-area-inset-bottom));
  max-width: 448px;
  margin: 0 auto;
  padding: 6px;
  display: flex;
  gap: 4px;
  background: var(--c-card);
  border-radius: var(--r-nav);
  box-shadow: var(--shadow-nav);
}
.nav__item {
  flex: 1;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border-radius: var(--r-nav-item);
  color: var(--c-muted);
  font-size: 12px;
  font-weight: var(--fw-bold);
  text-decoration: none;
  transition: background 0.2s, color 0.2s;
}
.nav__item.router-link-exact-active {
  background: var(--c-pink-pale);
  color: var(--c-primary);
}
.nav--night { background: rgba(255, 255, 255, 0.08); }
.nav--night .nav__item { color: var(--c-night-text); }
.nav--night .nav__item.router-link-exact-active {
  background: rgba(255, 255, 255, 0.14);
  color: var(--c-night-pink);
}
.nav__item:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
.nav__icon {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
