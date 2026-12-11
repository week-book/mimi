<script setup lang="ts">
// Экран звонка (макет Ring): на Android его открывает полноэкранное уведомление,
// пока звук и вибрация идут из нативного сервиса, поэтому страница сама ничего не играет.
definePageMeta({ hideNav: true, bg: 'ring' })

const router = useRouter()
const { ringing, farewell, dismiss, snooze, finishFarewell } = useRinger()
const now = useNow()

const hello = computed(() => (now.value ? greetingFor(now.value) : null))
const { parts } = useAppSettings()
const time = computed(() => {
  if (now.value) return parts(now.value.getHours(), now.value.getMinutes())
  return ringing.value ? parts(ringing.value.hour, ringing.value.minute) : { time: '--:--', period: '' }
})

// сюда попали, но ничего не звонит (перезагрузили страницу, будильник уже выключен)
onMounted(() => {
  if (!ringing.value && !farewell.value) void router.replace('/')
})

// Прощальный кадр: приложение открыл сам звонок, значит после «Выключить» или «Отложить» оно сворачивается.
// Сначала «Часы» (чтобы при следующем открытии не было экрана звонка), потом сворачиваем.
const byeTitle = computed(() =>
  farewell.value?.kind === 'snooze' ? `Отложено на ${farewell.value.snoozeMinutes} мин` : 'Будильник выключен',
)
let byeTimer: ReturnType<typeof setTimeout> | undefined
watch(
  farewell,
  (f) => {
    if (!f) return
    clearTimeout(byeTimer)
    byeTimer = setTimeout(async () => {
      await router.replace('/')
      await finishFarewell()
    }, FAREWELL_MS)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(byeTimer))
</script>

<template>
  <main class="ring">
    <span class="glow" aria-hidden="true" />
    <svg class="spark spark--a anim-twinkle" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z" fill="#E8749A" /></svg>
    <svg class="spark spark--b anim-twinkle" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z" fill="#C9A8F0" /></svg>
    <svg class="spark spark--c anim-twinkle" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C4 14 2 10 2 7a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-2 7-10 14z" fill="#FFFFFF" /></svg>

    <template v-if="farewell">
      <header class="ring__head" role="status">
        <p class="ring__date">{{ byeTitle }}</p>
        <h1 class="ring__bye">Хорошего дня</h1>
      </header>
      <div class="ring__mimi">
        <Mimi :size="220" :bob="false" class="ring__bob" />
      </div>
      <p class="ring__phrase ring__phrase--bye">Приложение закроется само</p>
    </template>

    <template v-else>
    <header class="ring__head">
      <p class="ring__date">{{ now ? formatDate(now) : '\u00a0' }}</p>
      <div class="ring__time" :class="{ 'ring__time--12': time.period }" role="timer" aria-label="Текущее время">
        {{ time.time }}<span v-if="time.period" class="ring__period"> {{ time.period }}</span>
      </div>
      <h1 class="ring__label">{{ ringing?.label || DEFAULT_ALARM_LABEL }}</h1>
    </header>

    <div class="ring__mimi">
      <Mimi :size="220" :bob="false" class="ring__bob" />
    </div>

    <p class="ring__phrase">{{ hello ? `${hello.title}! Пора вставать` : '\u00a0' }}</p>

    <div class="ring__actions">
      <button type="button" class="ring__wake" @click="dismiss">Проснулась</button>
      <button type="button" class="ring__more" @click="snooze">Ещё {{ ringing?.snoozeMinutes ?? 5 }} минут</button>
    </div>
    </template>
  </main>
</template>

<style scoped>
.ring {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  /* высота экрана за вычетом полей страницы: кнопки прижаты к низу */
  min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 56px);
  text-align: center;
  color: var(--c-ink);
}

.glow {
  position: absolute;
  left: 50%;
  top: 80px;
  width: 300px;
  height: 300px;
  margin-left: -150px;
  border-radius: 50%;
  background: #fff3d6;
  filter: blur(30px);
  animation: glow 5s ease-in-out infinite;
}
@keyframes glow {
  0%, 100% { transform: scale(0.94); opacity: 0.75; }
  50% { transform: scale(1.08); opacity: 1; }
}

.spark { position: absolute; }
.spark--a { left: 6%; top: 150px; width: 18px; height: 18px; }
.spark--b { right: 8%; top: 200px; width: 16px; height: 16px; animation-delay: 1s; }
.spark--c { right: 12%; top: 90px; width: 18px; height: 18px; animation-delay: 2s; }

.ring__head { position: relative; margin-top: 16px; }
.ring__date { margin: 0; font-size: 16px; font-weight: var(--fw-bold); }
.ring__date::first-letter { text-transform: uppercase; }
.ring__time {
  margin-top: 6px;
  font-size: 84px;
  font-weight: var(--fw-black);
  line-height: 1;
  color: var(--c-primary);
  font-variant-numeric: tabular-nums;
}
.ring__time--12 { font-size: min(84px, 21vw); }
.ring__period { font-size: 0.32em; }
.ring__bye { margin: 10px 0 0; font-size: 48px; font-weight: var(--fw-black); line-height: 1.1; color: var(--c-primary); }
.ring__phrase--bye { margin-bottom: 120px; }
.ring__label { margin: 10px 0 0; font-size: 22px; font-weight: var(--fw-black); }

.ring__mimi { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; }
.ring__bob { animation: ring-bob 2.4s ease-in-out infinite; transform-origin: 50% 90%; }
@keyframes ring-bob {
  0%, 100% { transform: translateY(0) rotate(-3deg); }
  50% { transform: translateY(-12px) rotate(3deg); }
}

.ring__phrase { position: relative; margin: 0 0 22px; font-size: 17px; font-weight: var(--fw-bold); }

.ring__actions { position: relative; width: 100%; display: flex; flex-direction: column; gap: 14px; padding-bottom: 28px; }
.ring__wake {
  min-height: 76px;
  border: 0;
  border-radius: 38px;
  background: var(--c-accent);
  color: #fff;
  font-size: 26px;
  font-weight: var(--fw-black);
  box-shadow: 0 10px 24px rgba(194, 59, 110, 0.4);
  cursor: pointer;
}
.ring__more {
  min-height: 60px;
  border: 0;
  border-radius: 30px;
  background: #fff;
  color: var(--c-primary);
  font-size: 19px;
  font-weight: var(--fw-black);
  box-shadow: 0 6px 18px rgba(138, 48, 85, 0.12);
  cursor: pointer;
}
.ring__wake:focus-visible, .ring__more:focus-visible { outline: 3px solid var(--c-primary); outline-offset: 3px; }

@media (prefers-reduced-motion: reduce) {
  .glow, .ring__bob { animation: none; }
}
</style>
