<script setup lang="ts">
import type { RepeatPreset } from '~/utils/alarms'

// /alarm/new — создание, /alarm/<id> — редактирование
definePageMeta({ hideNav: true })

const { editingId, draft, snooze, snoozeOptions, melody, goBack, save, confirmDelete, askDelete } = useAlarmEditor()

// В 12-часовом виде два барабана вместо одного (12, 1…11 и AM/PM). Будильник по-прежнему хранится в 0..23.
const { hour12 } = useAppSettings()
const dialHour = computed({
  get: () => draft.hour % 12,
  set: (h: number) => (draft.hour = h + (draft.hour >= 12 ? 12 : 0)),
})
const period = computed({
  get: () => (draft.hour >= 12 ? 1 : 0),
  set: (p: number) => (draft.hour = (draft.hour % 12) + p * 12),
})
const dialText = (h: number) => String(h || 12)
const periodText = (p: number) => (p ? 'PM' : 'AM')

// Пресет выводится из дней. Выбранное «Свои» держится, пока человек сам не нажмёт другой пресет:
// иначе дни недели пропали бы из-под пальца, как только получились бы «Будни».
const custom = ref(presetFor(draft.days) === 'custom')
const preset = computed(() => (custom.value ? 'custom' : presetFor(draft.days)))
function pickPreset(value: RepeatPreset) {
  custom.value = value === 'custom'
  if (value !== 'custom') draft.days = [...PRESET_DAYS[value]]
}
const everyDay = () => (draft.days = WEEK_DAYS.map((d) => d.iso))

const now = useNow()
const when = computed(() => (now.value ? ringsAt(nextOccurrence(draft, now.value)!, now.value, hour12.value) : '\u00a0'))
</script>

<template>
  <main class="edit">
    <header class="edit__bar">
      <button type="button" class="edit__cancel" @click="goBack">Отмена</button>
      <h1 class="edit__title">{{ editingId === null ? 'Новый будильник' : 'Будильник' }}</h1>
      <span class="edit__spacer" aria-hidden="true" />
    </header>

    <section class="time" :class="{ 'time--12': hour12 }" aria-label="Время">
      <TimeWheel v-if="hour12" key="h12" v-model="dialHour" :max="12" label="Часы" :format="dialText" />
      <TimeWheel v-else key="h24" v-model="draft.hour" :max="24" label="Часы" />
      <span class="time__colon" aria-hidden="true">:</span>
      <TimeWheel v-model="draft.minute" :max="60" label="Минуты" />
      <TimeWheel v-if="hour12" v-model="period" :max="2" :loop="false" label="AM или PM" :format="periodText" />
    </section>

    <div class="field">
      <label for="alarm-name" class="field__label">Название</label>
      <input id="alarm-name" v-model="draft.label" type="text" class="field__input" maxlength="40" :placeholder="DEFAULT_ALARM_LABEL" autocomplete="off" >
    </div>

    <div class="field">
      <div class="field__label">Повтор</div>
      <div class="presets" role="group" aria-label="Повтор">
        <button
          v-for="p in REPEAT_PRESETS"
          :key="p.value"
          type="button"
          data-feedback="chip"
          class="preset"
          :class="{ 'preset--on': preset === p.value }"
          :aria-pressed="preset === p.value"
          @click="pickPreset(p.value)"
        >
          {{ p.label }}
        </button>
      </div>
      <template v-if="preset === 'custom'">
        <div class="custom">
          <span class="field__label">Дни недели</span>
          <button type="button" data-feedback="chip" class="preset preset--all" :class="{ 'preset--on': draft.days.length === 7 }" :aria-pressed="draft.days.length === 7" @click="everyDay">Каждый день</button>
        </div>
        <DayPicker v-model="draft.days" />
      </template>
      <p class="field__when">{{ when }}</p>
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

    <button type="button" class="save" data-feedback="none" @click="save">Сохранить</button>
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
/* три колонки должны влезать в экран 320px */
.time--12 .wheel { width: 72px; }
.time--12 .wheel:last-child :deep(.wheel__item--on) { font-size: 32px; }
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
.field__when { margin: 2px 0 0 6px; font-size: 14px; font-weight: var(--fw-black); color: var(--c-primary); }

.presets { display: flex; flex-wrap: wrap; gap: 6px; }
.preset {
  flex: 1 0 auto;
  min-height: 44px;
  padding: 0 6px;
  border: 0;
  border-radius: 22px;
  background: var(--c-card);
  box-shadow: 0 0 0 2px #eadff2 inset;
  font-size: 13px;
  font-weight: var(--fw-bold);
  white-space: nowrap;
  color: var(--c-primary);
  cursor: pointer;
}
.preset--on { background: var(--c-accent); box-shadow: none; color: #fff; font-weight: var(--fw-black); }
.preset--all { flex: none; padding: 0 16px; }
.preset:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
.custom { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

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
.save:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
.edit__cancel:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; border-radius: 12px; }
</style>
