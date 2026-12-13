<script setup lang="ts">
const { alarms, setEnabled } = useAlarms()
const native = hasNativeAlarms()

const now = useNow()
const headline = computed(() => {
  const next = now.value && findNext(alarms.value, now.value)
  return next ? ringsIn(next.at, now.value!) : ''
})
const quiet = computed(() => {
  if (!alarms.value.length) return 'Будильников пока нет'
  return alarms.value.some((a) => a.enabled) ? '\u00a0' : 'Все будильники выключены'
})

// Включили будильник: заодно проверяем, что Android разрешил уведомления
async function toggle(id: number, enabled: boolean) {
  setEnabled(id, enabled)
  if (enabled) {
    await ensureAlarmPermissions()
    await refreshStatus()
  }
}

/* ---------- Разрешения Android ---------- */
const status = ref<{ notifications: boolean; fullScreenIntent: boolean } | null>(null)

async function refreshStatus() {
  status.value = await readAlarmStatus()
}

async function allowNotifications() {
  const granted = await ensureAlarmPermissions()
  // если Android больше не показывает окно с вопросом, отправляем в настройки приложения
  if (!granted) await MimiAlarm.openNotificationSettings()
}

async function allowFullScreen() {
  await MimiAlarm.openFullScreenIntentSettings()
}

onMounted(() => {
  void refreshStatus()
  // вернулись из системных настроек: обновить подсказки
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible))
function onVisible() {
  if (document.visibilityState === 'visible') void refreshStatus()
}

/* ---------- Проверка звонка ---------- */
const testing = ref(false)
async function testRing() {
  if (!(await ensureAlarmPermissions())) return
  testing.value = true
  await MimiAlarm.scheduleTest({ seconds: 10 })
  setTimeout(() => (testing.value = false), 10_000)
}
</script>

<template>
  <main class="alarms">
    <header class="alarms__head">
      <div>
        <h1 class="alarms__title">Будильники</h1>
        <p class="alarms__sub" :class="{ 'alarms__sub--next': headline }">{{ headline || quiet }}</p>
      </div>
      <Mimi :size="76" alive />
    </header>

    <section v-if="status && !status.notifications" class="notice" aria-label="Нужно разрешение">
      <p class="notice__text">Чтобы Мими могла разбудить, разреши ей показывать уведомления.</p>
      <button type="button" class="notice__btn" @click="allowNotifications">Разрешить</button>
    </section>
    <section v-else-if="status && !status.fullScreenIntent" class="notice" aria-label="Нужно разрешение">
      <p class="notice__text">Чтобы будильник включался на заблокированном экране, разреши полноэкранные уведомления.</p>
      <button type="button" class="notice__btn" @click="allowFullScreen">Разрешить</button>
    </section>

    <ul v-if="alarms.length" class="alarms__list">
      <li v-for="a in alarms" :key="a.id">
        <AlarmCard :alarm="a" @toggle="toggle(a.id, $event)" />
      </li>
    </ul>

    <div v-else class="empty">
      <Mimi eyes="closed" :size="120" />
      <h2 class="empty__title">Здесь пока тихо</h2>
      <p class="empty__text">Нажми «+» и выбери время, Мими разбудит тебя мягко</p>
    </div>

    <button v-if="native" type="button" class="alarms__test" :disabled="testing" @click="testRing">
      {{ testing ? 'Звонок через 10 секунд…' : 'Проверить звонок через 10 секунд' }}
    </button>

    <NuxtLink to="/alarm/new" class="fab" aria-label="Добавить будильник">
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
    </NuxtLink>
  </main>
</template>

<style scoped>
.alarms__head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin: 16px 0 18px; }
.alarms__title { margin: 0; font-size: 30px; font-weight: var(--fw-black); color: var(--c-primary); }
.alarms__sub { margin: 0; font-size: 15px; color: var(--c-muted); }
.alarms__sub--next { font-weight: var(--fw-black); color: var(--c-primary); }

.alarms__list { list-style: none; margin: 0; padding: 0 0 72px; display: flex; flex-direction: column; gap: 14px; }

.notice {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  padding: 12px 16px;
  background: var(--c-card);
  border-radius: 22px;
  box-shadow: var(--shadow-card);
}
.notice__text { flex: 1; margin: 0; font-size: 14px; font-weight: var(--fw-bold); line-height: 1.35; color: var(--c-ink); }
.notice__btn {
  flex: none;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 22px;
  background: var(--c-accent);
  color: #fff;
  font-size: 14px;
  font-weight: var(--fw-black);
  cursor: pointer;
}
.notice__btn:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }

.empty { display: flex; flex-direction: column; align-items: center; gap: 14px; margin-top: 56px; text-align: center; }
.empty__title { margin: 0; font-size: 20px; font-weight: var(--fw-black); color: var(--c-ink); }
.empty__text { margin: 0; max-width: 28ch; line-height: 1.45; color: var(--c-muted); }

.alarms__test {
  display: block;
  margin: 8px auto 0;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  font-size: 14px;
  font-weight: var(--fw-black);
  color: var(--c-accent);
  cursor: pointer;
}
.alarms__test:disabled { opacity: 0.6; cursor: default; }
.alarms__test:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; border-radius: 12px; }

.fab {
  position: fixed;
  z-index: 5;
  /* на широких экранах кнопка остаётся у правого края колонки 480px */
  right: calc(var(--space-page) + max(0px, (100vw - 480px) / 2));
  bottom: calc(110px + env(safe-area-inset-bottom));
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 32px;
  background: var(--c-accent);
  color: #fff;
  box-shadow: var(--shadow-button);
  transition: transform 0.1s;
}
.fab svg { fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; }
.fab:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
</style>
