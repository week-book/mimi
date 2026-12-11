<script setup lang="ts">
const now = useNow()
const { parts, hour12 } = useAppSettings()
const time = computed(() => (now.value ? parts(now.value.getHours(), now.value.getMinutes()) : { time: '--:--', period: '' }))
const hello = computed(() => (now.value ? greetingFor(now.value) : null))

// Ближайший включённый будильник.
const { alarms } = useAlarms()
const nextWhen = computed(() => {
  if (!now.value) return '\u00a0'
  const next = findNext(alarms.value, now.value)
  return next ? formatWhen(next.at, now.value, hour12.value) : 'Пока не заведён'
})
</script>

<template>
  <main class="home">
    <header class="home__head">
      <NuxtLink to="/settings" class="home__settings" aria-label="Настройки">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.5" /><circle cx="12" cy="12" r="7.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
      </NuxtLink>
      <h1 class="home__greeting">{{ hello ? `${hello.title}, солнышко` : '\u00a0' }}</h1>
      <p class="home__date">{{ now ? formatDate(now) : '\u00a0' }}</p>
    </header>

    <div class="home__time" :class="{ 'home__time--12': time.period }" role="timer" aria-label="Текущее время">
      {{ time.time }}<span v-if="time.period" class="home__period"> {{ time.period }}</span>
    </div>

    <div class="home__mimi">
      <Mimi :size="130" alive />
      <p class="home__bubble">{{ hello?.phrase ?? '\u00a0' }}</p>
    </div>

    <WorldClocks class="home__world" />

    <section class="next" aria-label="Следующий будильник">
      <div>
        <div class="next__label">Следующий будильник</div>
        <div class="next__when">{{ nextWhen }}</div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.home { display: flex; flex-direction: column; }
.home__head { position: relative; margin-top: 28px; padding-right: 56px; color: var(--c-primary); }
.home__settings {
  position: absolute; right: 0; top: 0; width: 48px; height: 48px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; background: var(--c-card); color: var(--c-primary);
}
.home__greeting { margin: 0; font-size: 18px; font-weight: var(--fw-bold); }
.home__date { margin: 2px 0 0; font-size: 15px; color: var(--c-muted); }

.home__time {
  margin-top: 32px;
  text-align: center;
  font-size: 96px;
  font-weight: var(--fw-black);
  letter-spacing: -2px;
  line-height: 1;
  color: var(--c-primary);
  font-variant-numeric: tabular-nums;
}

.home__time--12 { font-size: min(96px, 23vw); }
.home__period { font-size: 0.3em; letter-spacing: 0; }

.home__settings:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }

.home__mimi { display: flex; align-items: flex-end; gap: 10px; margin-top: 14px; }
.home__bubble {
  margin: 0 0 60px;
  padding: 14px 16px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
  font-size: 15px;
  font-weight: var(--fw-bold);
  line-height: 1.35;
  color: var(--c-ink);
}

.home__world { margin-top: 50px; }

.next {
  margin-top: 30px;
  padding: 18px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
}
.next__label { font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }
.next__when { font-size: 22px; font-weight: var(--fw-black); color: var(--c-primary); }
</style>
