<script setup lang="ts">
// Экран по макету «Сон»: тёмный фон, засыпающая Мими, время отбоя, подъём и часы сна, переключатель напоминания.
definePageMeta({ bg: 'night' })

const now = useNow()
const { sleep } = useSleep()

const hours = computed(() => formatDuration(sleepMinutes(sleep)))
const status = computed(() => (now.value ? bedStatus(sleep, now.value) : null))

const { editing, editor, toggleEditing, hourModel, minuteModel } = useBedtimeEditor()
const { native, testSent, needsPermission, allowNotifications, reminderModel, lead, leadOptions, sendTest } =
  useSleepReminder()
</script>

<template>
  <main class="sleep">
    <header class="sleep__head">
      <h1 class="sleep__title">Сон</h1>
      <p class="sleep__sub">Пора заботиться о себе</p>
    </header>

    <div class="sleep__mimi">
      <Mimi eyes="closed" night :size="150" />
      <span class="zz anim-drift" aria-hidden="true">z<small> z</small></span>
    </div>

    <button
      type="button"
      class="bed"
      :aria-expanded="editing === 'bed'"
      :aria-label="`Время отбоя ${bedTimeText(sleep)}. Изменить`"
      @click="toggleEditing('bed')"
    >
      {{ bedTimeText(sleep) }}
    </button>
    <p class="sleep__status" aria-live="polite">{{ status?.headline ?? '\u00a0' }}</p>

    <section class="bubble">
      <Mimi eyes="closed" night :size="44" />
      <p class="bubble__text">{{ status?.bubble ?? '\u00a0' }}</p>
    </section>

    <section class="card card--split" aria-label="Подъём и длительность сна">
      <button
        type="button"
        class="card__half"
        :aria-expanded="editing === 'wake'"
        :aria-label="`Подъём ${wakeTimeText(sleep)}. Изменить`"
        @click="toggleEditing('wake')"
      >
        <span class="card__label">Подъём</span>
        <span class="card__value">{{ wakeTimeText(sleep) }}</span>
      </button>
      <div class="card__half card__half--end">
        <span class="card__label">Сна получится</span>
        <span class="card__value">{{ hours }}</span>
      </div>
    </section>

    <section v-if="editing" ref="editor" class="editor" :aria-label="editing === 'bed' ? 'Время отбоя' : 'Время подъёма'">
      <div class="editor__bar">
        <h2 class="editor__title">{{ editing === 'bed' ? 'Во сколько ложимся' : 'Во сколько встаём' }}</h2>
        <button type="button" class="editor__done" @click="editing = null">Готово</button>
      </div>
      <div class="editor__wheels">
        <TimeWheel :key="`h-${editing}`" v-model="hourModel" :max="24" label="Часы" />
        <span class="editor__colon" aria-hidden="true">:</span>
        <TimeWheel :key="`m-${editing}`" v-model="minuteModel" :max="60" label="Минуты" />
      </div>
    </section>

    <section class="reminder">
      <div class="reminder__row">
        <div>
          <div class="reminder__title">Напомнить за {{ sleep.leadMinutes }} минут</div>
          <div v-if="sleep.reminderOn" class="reminder__hint">Напомню в {{ reminderTimeText(sleep) }}</div>
        </div>
        <ToggleSwitch v-model="reminderModel" label="Напоминание о сне" />
      </div>

      <ChipSelect v-if="sleep.reminderOn" v-model="lead" label="Напомнить за" :options="leadOptions" />

      <div v-if="needsPermission" class="notice" role="status">
        <span>Уведомления выключены, и Мими не сможет напомнить</span>
        <button type="button" class="notice__btn" @click="allowNotifications">Разрешить</button>
      </div>

      <p v-if="!native" class="reminder__web">Напоминание приходит только в приложении на телефоне, в браузере его не будет</p>

      <button v-if="native && sleep.reminderOn" type="button" class="test" :disabled="testSent" @click="sendTest">
        {{ testSent ? 'Жди уведомление, оно придёт через 10 секунд' : 'Проверить напоминание через 10 секунд' }}
      </button>
    </section>
  </main>
</template>

<style scoped>
.sleep { display: flex; flex-direction: column; align-items: stretch; color: #fff; }

.sleep__head { margin-top: 28px; }
.sleep__title { margin: 0; font-size: 30px; font-weight: var(--fw-black); color: var(--c-night-pink); }
.sleep__sub { margin: 0; font-size: 15px; color: var(--c-night-text-soft); }

.sleep__mimi { position: relative; align-self: center; margin-top: 28px; }
.zz {
  position: absolute;
  left: 105px;
  top: 8px;
  font-size: 26px;
  font-weight: var(--fw-black);
  color: var(--c-night-ear);
}
.zz small { font-size: 18px; }

.bed {
  align-self: center;
  margin-top: 14px;
  padding: 0 14px;
  min-height: 64px;
  border: 0;
  border-radius: 24px;
  background: transparent;
  font-size: 64px;
  font-weight: var(--fw-black);
  line-height: 1;
  color: #fff;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.bed[aria-expanded='true'] { background: rgba(255, 255, 255, 0.12); }
.bed:focus-visible,
.card__half:focus-visible,
.editor__done:focus-visible,
.notice__btn:focus-visible,
.test:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }

.sleep__status { margin: 8px 0 0; text-align: center; font-size: 16px; font-weight: var(--fw-bold); color: #f4eaff; }

.bubble, .card, .reminder {
  background: rgba(255, 255, 255, 0.12);
  border-radius: var(--r-card);
}
.bubble { display: flex; align-items: center; gap: 12px; margin-top: 28px; padding: 16px 18px; }
.bubble__text { margin: 0; font-size: 14px; font-weight: var(--fw-bold); line-height: 1.35; color: #fff; }

.card { margin-top: 16px; }
.card--split { display: flex; justify-content: space-between; padding: 4px 8px; }
.card__half {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-height: 44px;
  padding: 12px;
  border: 0;
  border-radius: 20px;
  background: transparent;
  color: #fff;
  font: inherit;
  text-align: left;
}
button.card__half { cursor: pointer; }
.card__half--end { align-items: flex-end; text-align: right; }
.card__label { font-size: 13px; font-weight: var(--fw-bold); color: var(--c-night-text-soft); }
.card__value { font-size: 24px; font-weight: var(--fw-black); font-variant-numeric: tabular-nums; }

/* барабаны на белой карточке, как в редакторе будильника: цвета TimeWheel рассчитаны на светлый фон */
.editor { margin-top: 16px; padding: 12px 16px 16px; background: var(--c-card); border-radius: var(--r-card); box-shadow: var(--shadow-card); }
.editor__bar { display: flex; align-items: center; justify-content: space-between; }
.editor__title { margin: 0; font-size: 16px; font-weight: var(--fw-black); color: var(--c-primary); }
.editor__done {
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 22px;
  background: transparent;
  font-size: 16px;
  font-weight: var(--fw-black);
  color: var(--c-accent);
  cursor: pointer;
}
.editor__wheels { display: flex; align-items: center; justify-content: center; gap: 10px; }
.editor__colon { margin-top: -2px; font-size: 48px; font-weight: var(--fw-black); color: var(--c-primary); }

.reminder { display: flex; flex-direction: column; gap: 14px; margin-top: 16px; padding: 16px 18px; }
.reminder__row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.reminder__title { font-size: 15px; font-weight: var(--fw-bold); color: #fff; }
.reminder__hint { margin-top: 2px; font-size: 13px; font-weight: var(--fw-medium); color: var(--c-night-text-soft); }
.reminder__web { margin: 0; font-size: 13px; line-height: 1.35; color: var(--c-night-text-soft); }

.notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px 10px 14px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.14);
  font-size: 13px;
  font-weight: var(--fw-bold);
  line-height: 1.3;
  color: #fff;
}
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

.test {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--c-night-pink);
  text-align: left;
  cursor: pointer;
}
.test:disabled { color: var(--c-night-text-soft); cursor: default; }
</style>
