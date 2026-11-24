<script setup lang="ts">
const probe = useAlarmProbe()
const { isNative, platform, notifPerm, exactPerm, firesAt, log } = probe
const now = useNow()

type Verdict = 'todo' | 'ok' | 'late' | 'fail'
const scenarios = [
  { id: 'open', title: 'Приложение открыто', hint: 'Экран включён, Мими на экране. Поставь на 2 минуты и жди.' },
  { id: 'locked', title: 'Экран заблокирован', hint: 'Поставь на 2 минуты, нажми кнопку блокировки, положи телефон.' },
  { id: 'killed', title: 'Приложение закрыто', hint: 'Поставь на 2 минуты, смахни Мими из недавних, заблокируй экран.' },
  { id: 'doze', title: 'Долгий сон телефона', hint: 'Поставь на 30 минут, погаси экран и не трогай телефон.' },
] as const

const STORE = 'mimi:probe:v1'
const results = ref<Record<string, Verdict>>(Object.fromEntries(scenarios.map((s) => [s.id, 'todo'])))
const notes = ref('')
const delay = ref(2)
const copied = ref(false)

onMounted(async () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
    if (saved) {
      results.value = { ...results.value, ...saved.results }
      notes.value = saved.notes ?? ''
    }
  } catch { /* первый запуск */ }
  await probe.init()
  await probe.refreshPending()
})
watch([results, notes], () => {
  try { localStorage.setItem(STORE, JSON.stringify({ results: results.value, notes: notes.value })) } catch { /* ок */ }
}, { deep: true })

const permLabel: Record<string, string> = {
  granted: 'разрешено', denied: 'запрещено', prompt: 'ещё не спрашивали', unknown: 'неизвестно', 'n/a': 'не нужно',
}
const verdictLabel: Record<Verdict, string> = { todo: 'не проверено', ok: 'сработало', late: 'с опозданием', fail: 'не пришло' }

const countdown = computed(() => {
  if (!firesAt.value || !now.value) return null
  const s = Math.max(0, Math.round((firesAt.value.getTime() - now.value.getTime()) / 1000))
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`
})
const firesAtText = computed(() => (firesAt.value ? `${pad2(firesAt.value.getHours())}:${pad2(firesAt.value.getMinutes())}` : ''))

async function copyReport() {
  const lines = [
    `Проба будильников (${platform.value}${isNative.value ? '' : ', браузер'})`,
    `- Уведомления: ${permLabel[notifPerm.value]}`,
    `- Точные будильники: ${permLabel[exactPerm.value]}`,
    ...scenarios.map((s) => `- ${s.title}: ${verdictLabel[results.value[s.id] as Verdict]}`),
  ]
  if (notes.value.trim()) lines.push(`- Заметки: ${notes.value.trim()}`)
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    notes.value += (notes.value ? '\n' : '') + lines.join('\n')
  }
}
</script>

<template>
  <main class="probe">
    <header class="probe__head">
      <div>
        <h1 class="probe__title">Проба будильника</h1>
        <p class="probe__sub">Спринт 2: проверяем, будит ли Мими при закрытом приложении</p>
      </div>
      <Mimi :size="64" />
    </header>

    <p v-if="!isNative" class="probe__warn" role="status">
      Это браузер, расписание тут не проверить. Собери приложение под Android (шаги в ROADMAP) и открой эту вкладку на телефоне.
    </p>

    <section class="card" aria-label="Разрешения">
      <h2 class="card__title">1. Разрешения</h2>
      <dl class="status">
        <div><dt>Уведомления</dt><dd :data-ok="notifPerm === 'granted'">{{ permLabel[notifPerm] }}</dd></div>
        <div v-if="platform === 'android'"><dt>Точные будильники</dt><dd :data-ok="exactPerm === 'granted'">{{ permLabel[exactPerm] }}</dd></div>
      </dl>
      <div class="row">
        <button class="btn btn--soft" :disabled="!isNative" @click="probe.requestNotifications()">Разрешить уведомления</button>
        <button v-if="platform === 'android'" class="btn btn--soft" @click="probe.openExactSettings()">Точные будильники</button>
      </div>
    </section>

    <section class="card" aria-label="Запуск пробы">
      <h2 class="card__title">2. Позвонить через…</h2>
      <div class="chips" role="radiogroup" aria-label="Через сколько минут">
        <button
          v-for="m in [2, 10, 30]" :key="m"
          class="chip" role="radio" :aria-checked="delay === m" :data-on="delay === m"
          @click="delay = m"
        >{{ m }} мин</button>
      </div>
      <div class="row">
        <button class="btn" @click="probe.schedule(delay)">Запланировать</button>
        <button class="btn btn--soft" :disabled="!firesAt" @click="probe.cancel()">Отменить</button>
      </div>
      <p v-if="firesAt" class="wait" role="status">
        Сработает в {{ firesAtText }}<span v-if="countdown"> · осталось {{ countdown }}</span>
      </p>
    </section>

    <section class="card" aria-label="Результаты">
      <h2 class="card__title">3. Что получилось</h2>
      <ul class="cases">
        <li v-for="s in scenarios" :key="s.id" class="case">
          <div class="case__name">{{ s.title }}</div>
          <div class="case__hint">{{ s.hint }}</div>
          <div class="chips" role="radiogroup" :aria-label="s.title">
            <button
              v-for="v in (['ok', 'late', 'fail'] as const)" :key="v"
              class="chip chip--sm" role="radio"
              :aria-checked="results[s.id] === v" :data-on="results[s.id] === v" :data-v="v"
              @click="results[s.id] = results[s.id] === v ? 'todo' : v"
            >{{ verdictLabel[v] }}</button>
          </div>
        </li>
      </ul>
      <label class="notes">
        <span>Модель телефона, версия Android, что заметила</span>
        <textarea v-model="notes" rows="3" placeholder="Например: Pixel 7, Android 15, звук был тихий" />
      </label>
      <button class="btn" @click="copyReport">{{ copied ? 'Скопировано' : 'Скопировать результаты' }}</button>
    </section>

    <section class="card" aria-label="Журнал">
      <h2 class="card__title">Журнал</h2>
      <p v-if="!log.length" class="log__empty">Пока пусто</p>
      <ul v-else class="log">
        <li v-for="(l, i) in log" :key="i"><time>{{ l.at }}</time> {{ l.text }}</li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.probe { display: flex; flex-direction: column; gap: 14px; }
.probe__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 8px; }
.probe__title { margin: 0; font-size: 28px; font-weight: var(--fw-black); color: var(--c-primary); }
.probe__sub { margin: 2px 0 0; font-size: 14px; color: var(--c-muted); }
.probe__warn {
  margin: 0; padding: 12px 16px; font-size: 14px; font-weight: var(--fw-bold);
  color: var(--c-primary); background: var(--c-pink-pale); border-radius: var(--r-chip);
}

.card { padding: 18px 20px; background: var(--c-card); border-radius: var(--r-card); box-shadow: var(--shadow-card); }
.card__title { margin: 0 0 12px; font-size: 16px; font-weight: var(--fw-black); color: var(--c-primary); }

.status { margin: 0 0 12px; display: grid; gap: 6px; }
.status div { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; }
.status dt { color: var(--c-muted); font-weight: var(--fw-bold); }
.status dd { margin: 0; font-weight: var(--fw-bold); color: var(--c-accent); }
.status dd[data-ok='true'] { color: #2f7a4f; }

.row { display: flex; flex-wrap: wrap; gap: 10px; }
.btn {
  min-height: 48px; padding: 0 20px; border: 0; border-radius: 24px; cursor: pointer;
  font-weight: var(--fw-bold); font-size: 15px; color: #fff; background: var(--c-accent);
  box-shadow: var(--shadow-button);
}
.btn--soft { color: var(--c-primary); background: var(--c-pink-pale); box-shadow: none; }
.btn:disabled { opacity: 0.45; cursor: default; }
.btn:focus-visible, .chip:focus-visible, textarea:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }

.chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.chip {
  min-height: 44px; padding: 0 16px; border: 0; border-radius: var(--r-chip); cursor: pointer;
  font-weight: var(--fw-bold); font-size: 14px; color: var(--c-muted); background: var(--c-card-tint);
}
.chip--sm { min-height: 40px; padding: 0 12px; font-size: 13px; }
.chip[data-on='true'] { color: var(--c-primary); background: var(--c-pink-pale); box-shadow: inset 0 0 0 2px var(--c-pink); }
.chip[data-on='true'][data-v='ok'] { background: #dff3e6; color: #1f5c3a; box-shadow: inset 0 0 0 2px #7cc79b; }

.wait { margin: 12px 0 0; font-weight: var(--fw-bold); color: var(--c-primary); font-variant-numeric: tabular-nums; }

.cases { list-style: none; margin: 0 0 14px; padding: 0; display: grid; gap: 14px; }
.case__name { font-weight: var(--fw-black); color: var(--c-ink); }
.case__hint { margin: 2px 0 8px; font-size: 13px; color: var(--c-muted); }
.case .chips { margin-bottom: 0; }

.notes { display: grid; gap: 6px; margin-bottom: 14px; font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }
.notes textarea {
  width: 100%; padding: 12px 14px; font: inherit; font-weight: var(--fw-medium); color: var(--c-ink);
  background: var(--c-card-tint); border: 0; border-radius: var(--r-chip); resize: vertical;
}

.log { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: 13px; color: var(--c-ink); }
.log time { color: var(--c-muted); font-variant-numeric: tabular-nums; margin-right: 6px; }
.log__empty { margin: 0; font-size: 14px; color: var(--c-muted); }
</style>
