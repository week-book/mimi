<script setup lang="ts">
const feedback = useFeedback()
const route = useRoute()
const router = useRouter()

// Иконки из макета (обводка 1.8)
const items = [
  { to: '/', label: 'Часы', paths: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z', 'M12 7v5l3 2'] },
  { to: '/alarm', label: 'Будильник', paths: ['M6 17h12l-1.5-2V10a4.5 4.5 0 0 0-9 0v5zM10 20h4'] },
  { to: '/timer', label: 'Таймер', paths: ['M12 7a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z', 'M12 13.5V10M9.5 3.5h5M12 3.5V7'] },
  {
    to: '/calm',
    label: 'Покой',
    paths: ['M12 19c-4 0-7-3-7-7 3 0 5 1 7 3 2-2 4-3 7-3 0 4-3 7-7 7zM12 15c-2-2-2-6 0-9 2 3 2 7 0 9z'],
  },
]

// Ссылки с replace: смена вкладок не копится в истории (карта навигации в макете).
// Скольжение по панели: подсветка идёт за пальцем, переход при отпускании
const { slide, down, click } = useNavSlide({
  onStep: feedback.tabSlide,
  onPick: (i) => {
    const to = items[i]?.to
    if (to && to !== route.path) void router.replace(to)
  },
})
</script>

<template>
  <nav
    class="nav"
    :class="{ 'nav--sliding': slide, 'nav--away': slide && slide.over === null }"
    aria-label="Основная навигация"
    @pointerdown="down"
    @click.capture="click"
    @contextmenu.prevent
  >
    <span
      v-if="slide && slide.over !== null"
      class="nav__pill"
      aria-hidden="true"
      :style="{ left: `${slide.left}px`, top: `${slide.top}px`, width: `${slide.width}px`, height: `${slide.height}px` }"
    />
    <NuxtLink
      v-for="(it, i) in items"
      :key="it.to"
      :to="it.to"
      replace
      draggable="false"
      class="nav__item"
      :class="{ 'nav__item--over': slide?.over === i }"
      data-feedback="none"
      @click="feedback.tabPress()"
    >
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
  /* жест ведём сами: без прокрутки страницы, выделения и меню ссылки по удержанию */
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
}
.nav__pill {
  position: absolute;
  border-radius: var(--r-nav-item);
  background: var(--c-pink-light);
  box-shadow: 0 4px 12px rgba(138, 48, 85, 0.25);
  pointer-events: none;
}
.nav__item {
  position: relative; /* подписи поверх подсветки */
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
/* во время скольжения исходная вкладка остаётся в рамке, а заливка уходит под палец */
.nav--sliding .nav__item.router-link-exact-active {
  background: transparent;
  color: var(--c-muted);
  box-shadow: inset 0 0 0 2px #c9a8f0;
}
.nav--sliding .nav__item.nav__item--over {
  color: var(--c-primary);
  font-weight: var(--fw-black);
}
/* палец ушёл за панель: подсветка снова на исходной вкладке */
.nav--away .nav__item.router-link-exact-active {
  background: var(--c-pink-pale);
  color: var(--c-primary);
  box-shadow: none;
}
/* вкладка вдавливается; во время скольжения нажатой осталась бы исходная, поэтому там не показываем */
.nav__item:active { box-shadow: inset 0 3px 8px rgba(138, 48, 85, 0.2); }
.nav--sliding .nav__item:active { scale: 1; filter: none; outline: none; }
.nav__item:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
.nav__icon {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
