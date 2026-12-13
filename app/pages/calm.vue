<script setup lang="ts">
definePageMeta({ bg: 'calm' })

const { settings, durationOptions, duration, breathOptions, breathChoice, inhale, hold, exhale, cueOptions, cueChoice } =
  useCalmSettings()
const { listening, listen } = useCuePreview()
const { ambientOn, volume, begin } = useCalmAmbient()

const softEnter = useState('calm-soft-enter', () => false)
const fadeIn = softEnter.value // пришли из финала сессии
softEnter.value = false
</script>

<template>
  <main class="calm" :class="{ 'calm--enter': fadeIn }">
    <header class="calm__head">
      <div>
        <h1 class="calm__title">Покой</h1>
        <p class="calm__sub">Настрой всё под себя</p>
      </div>
      <Mimi eyes="closed" :size="64" />
    </header>

    <SettingCard title="Длительность">
      <ChipSelect v-model="duration" label="Длительность" :options="durationOptions" />
    </SettingCard>

    <SettingCard title="Ритм дыхания">
      <ChipSelect v-model="breathChoice" label="Ритм дыхания" :options="breathOptions" />
      <div v-if="settings.breath.preset === 'custom'" class="calm__steppers">
        <NumberStepper v-model="inhale" label="Вдох" :min="1" :max="20" />
        <NumberStepper v-model="hold" label="Задержка" :min="0" :max="20" />
        <NumberStepper v-model="exhale" label="Выдох" :min="1" :max="20" />
      </div>
      <p class="calm__summary">{{ describeBreath(settings.breath) }}</p>
    </SettingCard>

    <SettingCard title="Сигналы дыхания">
      <ChipSelect v-model="cueChoice" label="Сигналы дыхания" :options="cueOptions" />
      <button
        type="button"
        class="calm__listen"
        :disabled="listening || settings.breathCueStyle === 'off'"
        @click="listen"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
        {{ listening ? 'Слушаем…' : 'Послушать вдох и выдох' }}
      </button>
    </SettingCard>

    <SettingCard title="Эмбиент">
      <div class="calm__row">
        <div>
          <div class="calm__row-title">Мягкий лоу-фай</div>
          <div class="calm__row-sub">тёплые джазовые аккорды</div>
        </div>
        <ToggleSwitch v-model="ambientOn" label="Эмбиент" />
      </div>
      <div class="calm__volume">
        <span class="calm__volume-label">Громкость</span>
        <RangeSlider v-model="volume" label="Громкость эмбиента" :disabled="!settings.ambientOn" />
      </div>
    </SettingCard>

    <div class="dock-fade" aria-hidden="true" />
    <div class="dock">
      <button type="button" class="calm__start" @click="begin">Начать</button>
    </div>
  </main>
</template>

<style scoped>
.calm { display: flex; flex-direction: column; gap: 12px; padding-bottom: 96px; }
.calm--enter > :not(.dock, .dock-fade) { animation: calm-enter 0.5s ease-out; }
@keyframes calm-enter { from { opacity: 0; } }
/* при переходе по Tab элемент не должен оставаться под закреплённой кнопкой */
.calm :deep(:is(button, input)) { scroll-margin-bottom: 190px; }

.calm__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.calm__title { margin: 0; font-size: 30px; font-weight: var(--fw-black); color: var(--c-primary); }
.calm__sub { margin: 0; font-size: 14px; color: var(--c-muted); }

.calm__steppers { display: flex; flex-direction: column; gap: 4px; margin-top: 10px; }
.calm__summary { margin: 10px 0 0; font-size: 14px; font-weight: var(--fw-bold); color: var(--c-ink); }

.calm__listen {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 14px;
  font-weight: var(--fw-black);
  color: var(--c-accent);
  cursor: pointer;
}
.calm__listen svg { fill: currentColor; }
.calm__listen:disabled { opacity: 0.5; cursor: default; }
.calm__listen:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; border-radius: 8px; }

.calm__row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.calm__row-title { font-size: 16px; font-weight: var(--fw-black); color: var(--c-ink); }
.calm__row-sub { font-size: 13px; color: var(--c-muted); }

.calm__volume { display: flex; align-items: center; gap: 10px; margin-top: 4px; }
.calm__volume-label { flex: none; font-size: 13px; font-weight: var(--fw-bold); color: var(--c-muted); }

/* «Начать» закреплена над нижней панелью, под ней затухание (как «Старт» на «Таймере») */
.dock-fade {
  position: fixed;
  z-index: 4;
  left: 0;
  right: 0;
  bottom: 0;
  height: calc(200px + env(safe-area-inset-bottom)); /* до самого низа: под панелью карточки не просвечивают */
  background: linear-gradient(180deg, rgba(255, 225, 236, 0), rgba(255, 225, 236, 0.96) 62px);
  pointer-events: none;
}
.dock {
  position: fixed;
  z-index: 5;
  left: max(var(--space-page), calc((100vw - 432px) / 2));
  right: max(var(--space-page), calc((100vw - 432px) / 2));
  bottom: calc(100px + env(safe-area-inset-bottom));
  display: flex;
}
.calm__start {
  flex: 1;
  min-height: 60px;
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
.calm__start:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
</style>
