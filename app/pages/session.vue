<script setup lang="ts">
// Экран сессии дыхания. Ход сессии (этапы, таймеры, пауза, завершение) живёт в useSessionFlow.
definePageMeta({ bg: 'session', hideNav: true })

const { timer, stage, phaseSeq, title, counter, primaryLabel, hint, orbStyle, segments, activeKey, ambientChip, cueChip, onPrimary, finish, smile, breathedLabel, confirming, continueSession } =
  useSessionFlow()

// вопрос «Закончить сессию?» открылся: фокус на безопасную кнопку, чтобы клавиатура и читалка экрана начинали с неё
const continueBtn = ref<HTMLButtonElement | null>(null)
watch(confirming, async (open) => {
  if (!open) return
  await nextTick()
  continueBtn.value?.focus()
})
</script>

<template>
  <div class="session" :class="{ 'session--done': stage === 'done' }">
    <FallingPetals :settling="stage === 'done'" />

    <main class="session__body" :inert="confirming">
      <header class="session__top">
        <span class="session__top-label">Осталось</span>
        <span class="session__pill" role="timer">{{ timer.display.value }}</span>
      </header>

      <div class="session__phase">
        <h1 v-if="stage !== 'done'" class="session__title" :class="{ 'session__title--long': title.length > 9 }">
          {{ title }}
        </h1>
        <p class="session__count">{{ counter }}&nbsp;</p>
      </div>

      <div class="session__orbwrap">
        <div class="session__halo">
          <div class="session__orb" :style="orbStyle">
            <Mimi eyes="closed" :smile="smile" size="min(130px, 43cqmin)" />
          </div>
        </div>
      </div>

      <div class="session__strip" aria-hidden="true">
        <div v-for="s in segments" :key="s.key" class="seg" :style="{ flex: `${s.dur} 1 0` }">
          <div class="seg__bar">
            <span
              v-if="activeKey === s.key"
              :key="phaseSeq"
              class="seg__fill"
              :style="{ animationDuration: `${s.dur}s` }"
            />
          </div>
          <span class="seg__label">{{ s.label }}</span>
        </div>
      </div>

      <div class="session__chips">
        <span class="session__chip">{{ ambientChip }}</span>
        <span class="session__chip">{{ cueChip }}</span>
      </div>

      <div class="session__actions">
        <button type="button" class="btn btn--primary" @click="onPrimary">{{ primaryLabel }}</button>
        <button v-if="stage === 'running' || stage === 'paused'" type="button" class="btn btn--light" @click="finish">
          Закончить
        </button>
      </div>

      <p class="session__hint" aria-live="polite">{{ hint }}</p>

      <div v-if="stage === 'done'" class="finale" role="status">
        <div class="finale__result">
          <h1 class="finale__title">Хорошо подышали</h1>
          <p class="finale__time">{{ breathedLabel }}</p>
        </div>
        <p class="finale__back">Возвращаемся на «Покой»</p>
      </div>
    </main>

    <div v-if="confirming" class="confirm">
      <div class="confirm__scrim" aria-hidden="true" />
      <div class="confirm__card" role="dialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text">
        <h2 id="confirm-title" class="confirm__title">Закончить сессию?</h2>
        <p id="confirm-text" class="confirm__text">Дыхание на паузе. Можно продолжить с того же места.</p>
        <div class="confirm__actions">
          <button ref="continueBtn" type="button" class="confirm__btn confirm__btn--primary" @click="continueSession">Продолжить</button>
          <button type="button" class="confirm__btn confirm__btn--light" @click="finish">Закончить</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.session { position: relative; }

/* лепестки лежат под содержимым */
.session__body {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
  /* высота экрана без отступов оболочки (28 сверху и снизу + вырезы) */
  height: calc(100dvh - 56px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  min-height: 600px;
}

.session__top { display: flex; align-items: center; justify-content: space-between; color: var(--c-primary); }
.session__top-label { font-size: 15px; font-weight: var(--fw-bold); }
.session__pill {
  padding: 6px 14px;
  border-radius: var(--r-chip);
  background: rgba(255, 255, 255, 0.7);
  font-size: 15px;
  font-weight: var(--fw-black);
  font-variant-numeric: tabular-nums;
}

.session__phase { margin-top: 18px; text-align: center; }
.session__title {
  margin: 0;
  font-size: 44px;
  font-weight: var(--fw-black);
  line-height: 1;
  color: var(--c-primary);
}
/* Длинные надписи («Устройтесь поудобнее», «Сессия завершена») остаются в одну строку той же высоты,
   что и «Вдох», поэтому круг не подпрыгивает при смене этапов. */
.session__title--long { font-size: clamp(22px, 7vw, 28px); line-height: 44px; white-space: nowrap; }
.session__count {
  min-height: 28px;
  margin: 8px 0 0;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--c-muted);
  font-variant-numeric: tabular-nums;
}

/* Круг занимает всё свободное место по высоте, но не больше 300px. Единицы cqmin
   считаются от этого контейнера: так круг и Мими сами уменьшаются на низких экранах. */
.session__orbwrap { flex: 1; min-height: 200px; display: grid; place-items: center; container-type: size; }
.session__halo {
  width: min(300px, 100cqmin);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.55);
}
.session__orb {
  width: 80%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 0 14px var(--c-pink-pale), 0 12px 34px rgba(138, 48, 85, 0.14);
  transition-property: transform;
  transition-timing-function: ease-in-out;
  will-change: transform;
}

.session__strip { display: flex; gap: 6px; padding: 0 20px; }
.seg { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.seg__bar { height: 8px; overflow: hidden; border-radius: 4px; background: var(--c-pink-seg); }
.seg__fill {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: var(--c-accent);
  transform-origin: left;
  animation: seg-fill linear forwards;
}
.seg__label { font-size: 13px; font-weight: var(--fw-bold); color: var(--c-hint); white-space: nowrap; }
@keyframes seg-fill {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.session__chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.session__chip {
  padding: 8px 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.75);
  font-size: 13px;
  font-weight: var(--fw-bold);
  color: var(--c-primary);
}

.session__actions { display: flex; gap: 12px; }
.btn {
  min-height: 60px;
  border: 0;
  border-radius: 30px;
  font-size: 18px;
  font-weight: var(--fw-black);
  cursor: pointer;
  transition: transform 0.1s;
}
.btn:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
.btn--primary { flex: 1; background: var(--c-accent); color: #fff; box-shadow: var(--shadow-button); }
.btn--light { flex: none; padding: 0 26px; background: var(--c-card); color: var(--c-primary); }

/* место под две строки: подсказки разной длины не двигают круг */
.session__hint { min-height: 32px; margin: 0; text-align: center; font-size: 12px; font-weight: var(--fw-bold); color: var(--c-hint); }

@media (prefers-reduced-motion: reduce) {
  .seg__fill { animation-duration: 0.01s !important; }
}
/* финал (макет «Сессия, финал»): всё, кроме шара, тает, шар остаётся на месте */
.session__top, .session__phase, .session__strip, .session__chips, .session__actions, .session__hint {
  transition: opacity 0.6s, visibility 0.6s;
}
.session--done :is(.session__top, .session__phase, .session__strip, .session__chips, .session__actions, .session__hint) {
  opacity: 0;
  visibility: hidden;
}
.finale { position: absolute; left: 0; right: 0; bottom: 0; height: 210px; display: flex; flex-direction: column; justify-content: space-between; text-align: center; }
.finale__result { animation: finale-up 0.6s ease-out 2s both; }
.finale__title { margin: 0; font-size: 36px; line-height: 1.15; font-weight: var(--fw-black); color: var(--c-primary); }
.finale__time { margin: 10px 0 0; font-size: 20px; font-weight: var(--fw-bold); color: var(--c-ink); }
.finale__back { margin: 0 0 16px; font-size: 14px; font-weight: var(--fw-bold); color: var(--c-muted); animation: finale-up 0.6s ease-out 2.4s both; }
/* 6-7 с: переход на «Покой» — поверх проступает его фон */
.session--done::after {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 15;
  background: var(--bg-calm);
  animation: finale-fade 1s ease-in 6s both;
}
@keyframes finale-up {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
@keyframes finale-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
/* «Уменьшить движение»: без масштаба и сдвига, только прозрачность */
@media (prefers-reduced-motion: reduce) {
  .session--done .session__orb { transition: none !important; }
  .finale__result, .finale__back { animation-name: finale-fade; }
}

/* вопрос «Закончить сессию?» (макет «Сессия, подтверждение») */
.confirm { position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; padding: 24px; }
.confirm__scrim { position: absolute; inset: 0; background: rgba(90, 42, 68, 0.5); }
.confirm__card {
  position: relative;
  width: 100%;
  max-width: 400px;
  padding: 28px 24px 24px;
  background: var(--c-card);
  border-radius: 30px;
  box-shadow: 0 16px 40px rgba(90, 42, 68, 0.25);
}
.confirm__title { margin: 0; font-size: 26px; font-weight: var(--fw-black); color: var(--c-ink); }
.confirm__text { margin: 8px 0 20px; font-size: 16px; font-weight: var(--fw-bold); line-height: 1.35; color: var(--c-hint); }
.confirm__actions { display: flex; flex-direction: column; gap: 12px; }
.confirm__btn {
  min-height: 56px;
  border: 0;
  border-radius: 28px;
  font-size: 18px;
  font-weight: var(--fw-black);
  cursor: pointer;
  transition: transform 0.1s;
}
.confirm__btn:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 3px; }
.confirm__btn--primary { background: var(--c-accent); color: #fff; box-shadow: var(--shadow-button); }
.confirm__btn--light { background: var(--c-card-tint); color: var(--c-primary); }
</style>
