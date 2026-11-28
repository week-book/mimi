<script setup lang="ts">
const now = useNow()
const hello = computed(() => (now.value ? greetingFor(now.value) : null))

// Ближайший включённый будильник и время отбоя из настроек «Сна».
const { alarms } = useAlarms()
const nextWhen = computed(() => {
  if (!now.value) return '\u00a0'
  const next = findNext(alarms.value, now.value)
  return next ? formatWhen(next.at, now.value) : 'Пока не заведён'
})
const { sleep } = useSleep()
const bedtime = computed(() => `Ложись в ${bedTimeText(sleep)}`)
</script>

<template>
  <main class="home">
    <header class="home__head">
      <h1 class="home__greeting">{{ hello ? `${hello.title}, солнышко` : '\u00a0' }}</h1>
      <p class="home__date">{{ now ? formatDate(now) : '\u00a0' }}</p>
    </header>

    <div class="home__time" role="timer" aria-label="Текущее время">
      {{ now ? `${pad2(now.getHours())}:${pad2(now.getMinutes())}` : '--:--' }}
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
      <div class="next__chip">{{ bedtime }}</div>
    </section>
  </main>
</template>

<style scoped>
.home { display: flex; flex-direction: column; }
.home__head { margin-top: 28px; color: var(--c-primary); }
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
.next__chip {
  flex: none;
  padding: 8px 14px;
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--c-primary);
  background: var(--c-pink-pale);
  border-radius: var(--r-chip);
}
</style>
