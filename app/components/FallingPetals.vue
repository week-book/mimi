<script setup lang="ts">
// Падающие лепестки сакуры для экрана сессии (SVG вместо эмодзи).
// Набор фиксированный, как в макете: left — доля ширины в %, size — px,
// отрицательная задержка раскидывает лепестки по экрану сразу при открытии.
// settling: новые лепестки не появляются, летящие долетают и скрываются
const props = defineProps<{ settling?: boolean }>()
function onCycleEnd(e: AnimationEvent) {
  if (props.settling) (e.target as SVGElement).style.visibility = 'hidden'
}

const PETAL = 'M12 2c5 4 7 10 0 20C5 12 7 6 12 2z'

const petals = [
  { left: 5, size: 22, delay: 0, duration: 11 },
  { left: 21, size: 16, delay: -5, duration: 13 },
  { left: 36, size: 26, delay: -2, duration: 10 },
  { left: 51, size: 18, delay: -8, duration: 12 },
  { left: 64, size: 22, delay: -3, duration: 14 },
  { left: 77, size: 16, delay: -7, duration: 11 },
  { left: 89, size: 24, delay: -1, duration: 13 },
  { left: 28, size: 18, delay: -9, duration: 15 },
  { left: 15, size: 14, delay: -12, duration: 12 },
  { left: 72, size: 20, delay: -10, duration: 16 },
]
</script>

<template>
  <div class="petals" aria-hidden="true">
    <svg
      v-for="(p, i) in petals"
      :key="i"
      class="petal"
      viewBox="0 0 24 24"
      :style="{
        left: p.left + '%',
        width: p.size + 'px',
        height: p.size + 'px',
        animationDelay: p.delay + 's',
        animationDuration: p.duration + 's',
      }"
      @animationiteration="onCycleEnd"
    >
      <path :d="PETAL" />
    </svg>
  </div>
</template>

<style scoped>
.petals { position: fixed; inset: 0; overflow: hidden; pointer-events: none; }
.petal {
  position: absolute;
  top: -40px;
  fill: var(--c-pink-soft);
  animation: petal-fall linear infinite;
}
@keyframes petal-fall {
  0% { transform: translate(0, 0) rotate(0); }
  50% { transform: translate(24px, 55vh) rotate(160deg); }
  100% { transform: translate(-10px, 115vh) rotate(320deg); }
}
@media (prefers-reduced-motion: reduce) {
  .petals { display: none; }
}
</style>
