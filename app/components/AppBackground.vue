<script setup lang="ts">
defineProps<{ variant: 'day' | 'calm' | 'session' | 'ring' }>()

const CLOUD = 'M20 44a14 14 0 0 1 2-28 20 20 0 0 1 38-4 16 16 0 0 1 20 16 12 12 0 0 1-4 16z'
const SPARKLE = 'M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z'
const HEART = 'M12 21C4 14 2 10 2 7a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-2 7-10 14z'

// Декор из макета, координаты в рамке 390 px (рамка центрируется на широких экранах)
const stars = [
  { d: SPARKLE, x: 330, y: 170, s: 18, c: '#FFB3C6', t: 0 },
  { d: SPARKLE, x: 24, y: 200, s: 14, c: '#E8749A', t: 1 },
  { d: HEART, x: 340, y: 370, s: 20, c: '#FFB3C6', t: 0.5 },
  { d: SPARKLE, x: 300, y: 520, s: 12, c: '#C9A8F0', t: 2 },
]
const clouds = [
  { x: 250, y: 52, w: 90, d: 0 },
  { x: 10, y: 380, w: 70, d: -4 },
]
</script>

<template>
  <div class="bg" :class="`bg--${variant}`" aria-hidden="true">
    <div v-if="variant === 'day'" class="stage">
      <span class="blob anim-drift" style="left: -60px; top: 20px; width: 260px; height: 260px; background: #ffc9da" />
      <span class="blob anim-drift" style="left: 200px; top: 300px; width: 240px; height: 240px; background: #e4d2ff" />
      <span class="glow" />
      <svg
        v-for="(c, i) in clouds"
        :key="'c' + i"
        class="anim-drift"
        :style="{ position: 'absolute', left: c.x + 'px', top: c.y + 'px', animationDelay: c.d + 's' }"
        :width="c.w"
        :height="c.w / 2"
        viewBox="0 0 100 50"
      >
        <path :d="CLOUD" fill="#fff" opacity=".8" />
      </svg>
      <svg
        v-for="(s, i) in stars"
        :key="'s' + i"
        class="anim-twinkle"
        :style="{ position: 'absolute', left: s.x + 'px', top: s.y + 'px', animationDelay: s.t + 's' }"
        :width="s.s"
        :height="s.s"
        viewBox="0 0 24 24"
      >
        <path :d="s.d" :fill="s.c" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.bg {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  background: var(--bg-day);
}
.bg--calm { background: var(--bg-calm); }
.bg--ring { background: var(--bg-ring); }
.bg--session { background: var(--bg-day); }

.stage { position: absolute; top: 0; bottom: 0; left: 50%; width: 390px; margin-left: -195px; }
.blob { position: absolute; border-radius: 50%; filter: blur(28px); opacity: 0.7; }
.glow {
  position: absolute;
  left: 50%;
  top: 70px;
  width: 300px;
  height: 300px;
  margin-left: -150px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--c-glow) 0%, rgba(255, 243, 201, 0) 68%);
}
</style>
