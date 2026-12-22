<script setup lang="ts">
const now = useNow()
const { parts, hour12 } = useAppSettings()
const time = computed(() => (now.value ? parts(now.value.getHours(), now.value.getMinutes()) : { time: '--:--', period: '' }))
const hello = computed(() => (now.value ? greetingFor(now.value) : null))

// Ближайший включённый будильник и сколько до него осталось.
const { alarms } = useAlarms()
const next = computed(() => {
  if (!now.value) return null
  const found = findNext(alarms.value, now.value)
  if (!found) return { when: 'Будильников нет', until: '' }
  return { when: formatWhen(found.at, now.value, hour12.value), until: formatUntil(found.at, now.value) }
})
// «через» и сам срок стоят друг под другом
const until = computed(() => {
  const text = next.value?.until ?? ''
  return text.startsWith('через ') ? ['через', text.slice(6)] : [text]
})

// Работающий таймер: строка под будильником, ведёт на вкладку «Таймер». Таймер один, поэтому и строка одна.
const countdown = useCountdown()
const timerRow = computed(() => {
  const st = countdown.state.value
  if (st.status !== 'running' && st.status !== 'paused') return null
  const left = formatRemaining(countdown.remaining(now.value?.getTime() ?? Date.now()))
  return {
    title: st.status === 'paused' ? 'Таймер на паузе' : 'Таймер идёт',
    total: `из ${formatDuration(Math.round(st.totalMs / 1000))}`,
    left,
    label: `Таймер, ${st.status === 'paused' ? 'на паузе, ' : ''}осталось ${left}`,
    percent: Math.round(countdown.progress(now.value?.getTime() ?? Date.now()) * 100),
  }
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

    <section class="next" aria-label="Следующий будильник">
      <svg class="next__icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="13" r="7.5" /><path d="M12 9.5V13l2.5 1.5M4.5 6L7 3.5M19.5 6L17 3.5" /></svg>
      <div class="next__text">
        <div class="next__label">Следующий будильник</div>
        <div class="next__when">{{ next?.when ?? '\u00a0' }}</div>
      </div>
      <div v-if="next?.until" class="next__until">
        <template v-for="(line, i) in until" :key="i"><br v-if="i"> {{ line }}</template>
      </div>
      <NuxtLink v-else-if="next" to="/alarm/new" class="next__add">Завести</NuxtLink>
    </section>

    <NuxtLink v-if="timerRow" to="/timer" class="next next--timer" :aria-label="timerRow.label">
      <svg class="next__icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="13.5" r="6.5" /><path d="M12 10.5V13.5l2 1.5M9.5 3.5h5M12 3.5V7" /></svg>
      <div class="next__text">
        <div class="next__label">{{ timerRow.title }}</div>
        <div class="next__when">{{ timerRow.total }}</div>
      </div>
      <div class="next__left">{{ timerRow.left }}</div>
      <span class="next__bar" aria-hidden="true"><span class="next__fill" :style="{ width: `${timerRow.percent}%` }" /></span>
    </NuxtLink>

    <WorldClocks class="home__world" />
  </main>
</template>

<style scoped>
/* высота экрана за вычетом полей страницы: список городов занимает всё, что осталось */
.home {
  display: flex;
  flex-direction: column;
  min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 146px);
}
.home__head { position: relative; margin-top: 16px; padding-right: 56px; color: var(--c-primary); }
.home__settings {
  position: absolute; right: 0; top: 0; width: 48px; height: 48px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; background: var(--c-card); color: var(--c-primary);
}
.home__greeting { margin: 0; font-size: 18px; font-weight: var(--fw-bold); }
.home__date { margin: 2px 0 0; font-size: 15px; color: var(--c-muted); }

.home__time {
  margin-top: 20px;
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
  margin: 0 0 44px;
  padding: 14px 16px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
  font-size: 15px;
  font-weight: var(--fw-bold);
  line-height: 1.35;
  color: var(--c-ink);
}

.home__world { flex: 1 0 170px; margin-top: 14px; }

.next {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  margin-top: 14px;
  padding: 6px 16px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.72);
}
.next__icon { flex: none; fill: none; stroke: var(--c-primary); stroke-width: 2; stroke-linecap: round; }
.next__text { flex: 1; min-width: 0; }
.next__label { font-size: 12px; font-weight: var(--fw-bold); color: var(--c-muted); }
.next__when { font-size: 16px; font-weight: var(--fw-black); color: var(--c-ink); }
.next__until { flex: none; text-align: right; font-size: 14px; font-weight: var(--fw-black); color: var(--c-primary); }
.next--timer { position: relative; overflow: hidden; padding-bottom: 10px; text-decoration: none; }
.next--timer:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
.next__left { flex: none; font-size: 26px; font-weight: var(--fw-black); color: var(--c-primary); font-variant-numeric: tabular-nums; }
.next__bar { position: absolute; left: 16px; right: 16px; bottom: 5px; height: 4px; border-radius: 2px; background: var(--c-pink-pale); }
.next__fill { display: block; height: 4px; border-radius: 2px; background: var(--c-accent); }
.next__add {
  flex: none;
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 22px;
  background: var(--c-accent);
  color: #fff;
  font-size: 14px;
  font-weight: var(--fw-black);
  text-decoration: none;
}
.next__add:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
</style>
