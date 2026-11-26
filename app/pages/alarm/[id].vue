<script setup lang="ts">
import type { SnoozeMinutes } from '~/types'

// /alarm/new — создание, /alarm/<id> — редактирование
definePageMeta({ hideNav: true })

const router = useRouter()
const { get, add, update, remove } = useAlarms()
const melody = useAlarmMelody()

const idParam = String(useRoute().params.id)
const editingId = idParam === 'new' ? null : Number(idParam)
const existing = editingId === null ? undefined : get(editingId)
if (editingId !== null && !existing) void navigateTo('/alarm', { replace: true })

const draft = reactive<AlarmDraft>(
  existing
    ? { hour: existing.hour, minute: existing.minute, label: existing.label, days: [...existing.days], enabled: existing.enabled, melody: existing.melody, gentleWake: existing.gentleWake, snoozeMinutes: existing.snoozeMinutes }
    : newAlarmDraft(),
)

const snooze = computed({
  get: () => draft.snoozeMinutes,
  set: (v: string | number) => (draft.snoozeMinutes = Number(v) as SnoozeMinutes),
})
const snoozeOptions = SNOOZE_OPTIONS.map((m) => ({ value: m, label: `${m} мин` }))

function goBack() {
  if (window.history.length > 1) router.back()
  else void router.replace('/alarm')
}

async function save() {
  melody.stop()
  draft.label = draft.label.trim()
  draft.enabled = true // сохранённый будильник всегда включён
  if (editingId === null) add(draft)
  else update(editingId, draft)
  await ensureAlarmPermissions()
  goBack()
}

// удаление в два нажатия, чтобы не стереть случайно
const confirmDelete = ref(false)
let confirmTimer: ReturnType<typeof setTimeout> | undefined
function askDelete() {
  if (!confirmDelete.value) {
    confirmDelete.value = true
    confirmTimer = setTimeout(() => (confirmDelete.value = false), 3000)
    return
  }
  clearTimeout(confirmTimer)
  melody.stop()
  if (editingId !== null) remove(editingId)
  goBack()
}

onBeforeUnmount(() => {
  clearTimeout(confirmTimer)
  melody.stop()
})
</script>

<template>
  <main class="edit">
    <header class="edit__bar">
      <button type="button" class="edit__cancel" @click="goBack">Отмена</button>
      <h1 class="edit__title">{{ editingId === null ? 'Новый будильник' : 'Будильник' }}</h1>
      <span class="edit__spacer" aria-hidden="true" />
    </header>

    <section class="time" aria-label="Время">
      <TimeWheel v-model="draft.hour" :max="24" label="Часы" />
      <span class="time__colon" aria-hidden="true">:</span>
      <TimeWheel v-model="draft.minute" :max="60" label="Минуты" />
    </section>

    <div class="field">
      <label for="alarm-name" class="field__label">Название</label>
      <input id="alarm-name" v-model="draft.label" type="text" class="field__input" maxlength="40" :placeholder="DEFAULT_ALARM_LABEL" autocomplete="off" />
    </div>

    <div class="field">
      <div class="field__label">Повтор</div>
      <DayPicker v-model="draft.days" />
      <p class="field__hint">{{ draft.days.length === 0 ? 'Без повтора: прозвенит один раз и выключится' : describeDays(draft.days) }}</p>
    </div>

    <section class="row">
      <div>
        <div class="row__label">Мелодия</div>
        <div class="row__value">Утренний колокольчик</div>
      </div>
      <button
        type="button"
        class="play"
        :aria-label="melody.playing.value ? 'Остановить мелодию' : 'Послушать мелодию'"
        @click="melody.toggle()"
      >
        <svg v-if="!melody.playing.value" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
        <svg v-else viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="5" width="12" height="14" rx="2" /></svg>
      </button>
    </section>

    <section class="row">
      <div>
        <div class="row__value">Плавное пробуждение</div>
        <div class="row__label row__label--soft">Громкость растёт постепенно</div>
      </div>
      <ToggleSwitch v-model="draft.gentleWake" label="Плавное пробуждение" />
    </section>

    <section class="row row--snooze">
      <div class="row__value">Отложить</div>
      <ChipSelect v-model="snooze" label="Отложить на" :options="snoozeOptions" />
    </section>

    <button v-if="editingId !== null" type="button" class="delete" @click="askDelete">
      {{ confirmDelete ? 'Точно удалить?' : 'Удалить будильник' }}
    </button>

    <button type="button" class="save" @click="save">Сохранить</button>
  </main>
</template>

<style scoped>
.edit { display: flex; flex-direction: column; gap: 14px; }

.edit__bar { display: flex; align-items: center; justify-content: space-between; margin: -8px -8px 2px; }
.edit__cancel {
  min-height: 44px;
  padding: 0 8px;
  border: 0;
  background: transparent;
  font-size: 16px;
  font-weight: var(--fw-bold);
  color: var(--c-muted);
  cursor: pointer;
}
.edit__title { margin: 0; font-size: 20px; font-weight: var(--fw-black); color: var(--c-primary); }
.edit__spacer { width: 68px; }

.time {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 168px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
}
.time__colon { margin-top: -2px; font-size: 48px; font-weight: var(--fw-black); color: var(--c-primary); }

.field { display: flex; flex-direction: column; gap: 6px; }
.field__label { padding-left: 6px; font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }
.field__input {
  width: 100%;
  height: 52px;
  padding: 0 20px;
  border: 0;
  border-radius: 20px;
  background: var(--c-card);
  box-shadow: var(--shadow-card);
  font: inherit;
  font-size: 16px;
  font-weight: var(--fw-bold);
  color: var(--c-ink);
}
.field__input::placeholder { color: #9a8aa8; font-weight: var(--fw-medium); }
.field__input:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
.field__hint { margin: 2px 0 0 6px; font-size: 13px; color: var(--c-muted); }

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px 12px 20px;
  background: var(--c-card);
  border-radius: 22px;
  box-shadow: var(--shadow-card);
}
.row--snooze { flex-wrap: wrap; }
.row__label { font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }
.row__label--soft { margin-top: 2px; font-weight: var(--fw-medium); }
.row__value { font-size: 16px; font-weight: var(--fw-black); color: var(--c-ink); }

.play {
  flex: none;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 22px;
  background: var(--c-pink-pale);
  color: var(--c-primary);
  cursor: pointer;
}
.play svg { fill: currentColor; }
.play:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }

.delete {
  min-height: 44px;
  border: 0;
  background: transparent;
  font-size: 15px;
  font-weight: var(--fw-black);
  color: var(--c-accent);
  cursor: pointer;
}
.delete:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; border-radius: 12px; }

.save {
  position: sticky;
  bottom: calc(env(safe-area-inset-bottom) + 12px);
  min-height: 60px;
  margin-top: 4px;
  border: 0;
  border-radius: 30px;
  background: var(--c-accent);
  color: #fff;
  font-size: 20px;
  font-weight: var(--fw-black);
  box-shadow: var(--shadow-button);
  cursor: pointer;
  transition: transform 0.1s;
}
.save:active { transform: scale(0.98); }
.save:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
.edit__cancel:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; border-radius: 12px; }
</style>
