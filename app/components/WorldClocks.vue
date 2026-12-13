<script setup lang="ts">
// Города списком с прокруткой внутри карточки: название, смещение UTC, время.
// Сколько бы городов ни добавили в «Настройках», остальной экран не сдвигается.
const { cities, hour12 } = useAppSettings()
const now = useNow()
// метка AM/PM набирается мельче цифр, поэтому делим строку
const split = (text: string) => text.split(' ')
</script>

<template>
  <section v-if="cities.length" class="world" aria-label="Время в других городах">
    <h2 class="world__title">Города</h2>
    <!-- tabindex: прокручиваемый список должен быть доступен с клавиатуры -->
    <ul class="world__list" tabindex="0" aria-label="Список городов">
      <li v-for="c in cities" :key="c.tz" class="world__item">
        <div>
          <div class="world__city">{{ c.name }}</div>
          <div class="world__offset">{{ now ? utcOffset(now, c.tz) : '\u00a0' }}</div>
        </div>
        <time class="world__time"><template v-for="(part, i) in split(now ? timeIn(now, c.tz, hour12) : '--:--')" :key="i"><span :class="{ world__period: i }">{{ i ? ` ${part}` : part }}</span></template></time>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.world {
  display: flex;
  flex-direction: column;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.world__title {
  margin: 0;
  padding: 12px 20px 0;
  font-size: 12px;
  font-weight: var(--fw-black);
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: var(--c-muted);
}
/* flex-basis 0: высоту карточки задаёт экран, а не длина списка */
.world__list { flex: 1 1 0; min-height: 0; margin: 0; padding: 0 16px; overflow-y: auto; list-style: none; }
.world__list:focus-visible { outline: 3px solid var(--c-pink); outline-offset: -3px; }
.world__item { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 56px; padding: 0 4px; }
.world__item + .world__item { border-top: 1px solid #f1e4ec; }
.world__city { font-size: 16px; font-weight: var(--fw-black); color: var(--c-ink); }
.world__offset { font-size: 12px; font-weight: var(--fw-bold); color: var(--c-muted); }
.world__time { font-size: 22px; font-weight: var(--fw-black); color: var(--c-primary); font-variant-numeric: tabular-nums; }
.world__period { font-size: 0.6em; }
</style>
