<script setup lang="ts">
// Звонок таймера (макет «Звонок таймера, «Время вышло»»). Звук и вибрацию ведёт нативный сервис (Android)
// или сама страница через useCountdown (браузер); этот экран только показывает и отвечает на кнопки.
definePageMeta({ hideNav: true, bg: 'ring' })

const router = useRouter()
const countdown = useCountdown()
const { clock } = useAppSettings()

const finished = computed(() => {
  const st = countdown.state.value
  return st.status === 'finished' ? st : null
})
const lengthText = computed(() => (finished.value ? formatDuration(Math.round(finished.value.totalMs / 1000)) : ''))
const endedText = computed(() => {
  if (!finished.value) return '\u00a0'
  const at = new Date(finished.value.endAt)
  return `Закончилось в ${clock(at.getHours(), at.getMinutes())}`
})

// сюда попали, но таймер не закончился (перезагрузили страницу, звонок уже закрыт)
onMounted(() => {
  if (!finished.value) void router.replace('/timer')
})

// Если приложение открыл сам звонок, после ответа оно сворачивается; если человек был в приложении, остаётся
async function answer(again: boolean) {
  const leave = await countdown.answerRing(again)
  await router.replace('/timer')
  if (leave) await leaveAppAfterRing()
}
</script>

<template>
  <main class="ring">
    <span class="glow" aria-hidden="true" />
    <svg class="spark spark--a anim-twinkle" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z" fill="#E8749A" /></svg>
    <svg class="spark spark--b anim-twinkle" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11 6-1 10-5 11-11z" fill="#C9A8F0" /></svg>

    <header class="ring__head">
      <p class="ring__kind">Таймер · {{ lengthText }}</p>
      <h1 class="ring__title">Время вышло</h1>
      <p class="ring__ended">{{ endedText }}</p>
    </header>

    <div class="ring__mimi">
      <Mimi :size="220" :bob="false" class="ring__bob" />
    </div>

    <p class="ring__phrase">Можно отсчитать ещё раз</p>

    <div class="ring__actions">
      <button type="button" class="ring__done" @click="answer(false)">Готово</button>
      <button type="button" class="ring__again" @click="answer(true)">Ещё раз на {{ lengthText }}</button>
    </div>
  </main>
</template>

<style scoped>
.ring {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0 4px; /* звонок на весь экран, поля чуть шире: 28px */
  min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 56px);
  text-align: center;
  color: var(--c-ink);
}

.glow {
  position: absolute;
  left: 50%;
  top: 80px;
  width: 300px;
  height: 300px;
  margin-left: -150px;
  border-radius: 50%;
  background: #fff3d6;
  filter: blur(30px);
  animation: glow 5s ease-in-out infinite;
}
@keyframes glow {
  0%, 100% { transform: scale(0.94); opacity: 0.75; }
  50% { transform: scale(1.08); opacity: 1; }
}

.spark { position: absolute; }
.spark--a { left: 6%; top: 150px; width: 18px; height: 18px; }
.spark--b { right: 8%; top: 200px; width: 16px; height: 16px; animation-delay: 1s; }

.ring__head { position: relative; margin-top: 16px; }
.ring__kind { margin: 0; font-size: 16px; font-weight: var(--fw-bold); }
.ring__title { margin: 10px 0 0; font-size: min(52px, 13vw); font-weight: var(--fw-black); line-height: 1.1; color: var(--c-primary); }
.ring__ended { margin: 10px 0 0; font-size: 20px; font-weight: var(--fw-bold); }

.ring__mimi { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; }
.ring__bob { animation: ring-bob 2.4s ease-in-out infinite; transform-origin: 50% 90%; }
@keyframes ring-bob {
  0%, 100% { transform: translateY(0) rotate(-3deg); }
  50% { transform: translateY(-12px) rotate(3deg); }
}

.ring__phrase { position: relative; margin: 0 0 22px; font-size: 17px; font-weight: var(--fw-bold); }

.ring__actions { position: relative; width: 100%; display: flex; flex-direction: column; gap: 14px; padding-bottom: 28px; }
.ring__done {
  min-height: 76px;
  border: 0;
  border-radius: 38px;
  background: var(--c-accent);
  color: #fff;
  font-size: 26px;
  font-weight: var(--fw-black);
  box-shadow: 0 10px 24px rgba(194, 59, 110, 0.4);
  cursor: pointer;
}
.ring__again {
  min-height: 60px;
  border: 0;
  border-radius: 30px;
  background: #fff;
  color: var(--c-primary);
  font-size: 19px;
  font-weight: var(--fw-black);
  box-shadow: 0 6px 18px rgba(138, 48, 85, 0.12);
  cursor: pointer;
}
.ring__done:focus-visible, .ring__again:focus-visible { outline: 3px solid var(--c-primary); outline-offset: 3px; }

@media (prefers-reduced-motion: reduce) {
  .glow, .ring__bob { animation: none; }
}
</style>
