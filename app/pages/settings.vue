<script setup lang="ts">
import type { TimeFormat } from '~/utils/appSettings'
import { CITY_CATALOG } from '~/utils/cities'

definePageMeta({ hideNav: true })
useHead({ title: 'Настройки · Мой няшный будильник' })

const { timeFormat, setTimeFormat, hour12, clock, cities, addCity, removeCity, sounds, haptics } = useAppSettings()
const now = useNow()
const router = useRouter()

const FORMATS: { value: TimeFormat; label: string }[] = [
  { value: 'system', label: 'Как в системе' },
  { value: '12', label: '12 ч' },
  { value: '24', label: '24 ч' },
]
const preview = computed(() => {
  if (!now.value) return ''
  const source = timeFormat.value === 'system' ? ', как в системе' : ''
  return `Сейчас на экране: ${clock(now.value.getHours(), now.value.getMinutes())} (${hour12.value ? 12 : 24} ч${source})`
})

const adding = ref(false)
const query = ref('')
const found = computed(() => {
  const q = query.value.trim().toLowerCase()
  const taken = new Set(cities.value.map((c) => c.tz))
  return CITY_CATALOG.filter((c) => !taken.has(c.tz) && c.name.toLowerCase().includes(q))
})
function toggleAdding() {
  adding.value = !adding.value
  query.value = ''
}
function pick(city: (typeof CITY_CATALOG)[number]) {
  addCity({ ...city })
  toggleAdding()
}
const offset = (tz: string) => (now.value ? utcOffset(now.value, tz) : '')
</script>

<template>
  <div class="settings">
    <header class="top">
      <button type="button" class="back" aria-label="Назад" @click="router.replace('/')">‹</button>
      <h1>Настройки</h1>
    </header>

    <section class="card">
      <h2 id="format-title">Формат времени</h2>
      <div class="segments" role="group" aria-labelledby="format-title">
        <button
          v-for="f in FORMATS"
          :key="f.value"
          type="button"
          class="segment"
          :aria-pressed="timeFormat === f.value"
          data-feedback="chip"
          @click="setTimeFormat(f.value)"
        >
          {{ f.label }}
        </button>
      </div>
      <p class="hint">{{ preview }}</p>
    </section>

    <section class="card">
      <h2>Отклик</h2>
      <div class="row">
        <span><span class="name">Звуки интерфейса</span><span class="sub">щелчки при нажатии и выборе</span></span>
        <ToggleSwitch v-model="sounds" label="Звуки интерфейса" />
      </div>
      <div class="row">
        <span><span class="name">Вибрация</span><span class="sub">лёгкий отклик на нажатия</span></span>
        <ToggleSwitch v-model="haptics" label="Вибрация" />
      </div>
    </section>

    <section class="card">
      <h2>Города для часов</h2>
      <ul v-if="cities.length" class="list">
        <li v-for="c in cities" :key="c.tz" class="row">
          <span class="name">{{ c.name }} <span class="hint">{{ offset(c.tz) }}</span></span>
          <button type="button" class="remove" :aria-label="`Убрать город ${c.name}`" @click="removeCity(c.tz)">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
          </button>
        </li>
      </ul>
      <p v-else class="hint">Пока ни одного города</p>

      <button type="button" class="add" :aria-expanded="adding" @click="toggleAdding">
        {{ adding ? 'Отмена' : '+ Добавить город' }}
      </button>
      <template v-if="adding">
        <input v-model="query" type="search" class="search" placeholder="Найти город" aria-label="Найти город" >
        <ul v-if="found.length" class="list found">
          <li v-for="c in found" :key="c.tz">
            <button type="button" class="option" @click="pick(c)">
              {{ c.name }} <span class="hint">{{ offset(c.tz) }}</span>
            </button>
          </li>
        </ul>
        <p v-else class="hint">Такого города нет в списке</p>
      </template>
    </section>
  </div>
</template>

<style scoped>
.settings { display: flex; flex-direction: column; gap: 14px; }
.top { display: flex; align-items: center; gap: 12px; }
h1 { margin: 0; font-size: 22px; font-weight: var(--fw-black); color: var(--c-primary); }
h2 { margin: 0; font-size: 13px; color: var(--c-muted); }
.back, .remove {
  flex: none; width: 48px; height: 48px; border: 0; border-radius: 50%;
  background: var(--c-card); color: var(--c-ink); font: inherit; font-size: 24px; cursor: pointer;
}
.remove { display: flex; align-items: center; justify-content: center; color: var(--c-primary); box-shadow: var(--shadow-card); }
.sub { display: block; color: var(--c-muted); font-size: 13px; font-weight: 600; }
.card { display: flex; flex-direction: column; gap: 10px; padding: 16px; border-radius: var(--r-card); background: var(--c-card); box-shadow: var(--shadow-card); }
.segments { display: flex; flex-wrap: wrap; gap: 6px; }
.segment, .add, .option, .search {
  min-height: 48px; border: 2px solid var(--c-pink-pale); border-radius: 999px;
  background: transparent; color: var(--c-ink); font: inherit; font-weight: 700;
}
.segment { flex: 1 1 auto; padding: 0 6px; font-size: 14px; white-space: nowrap; cursor: pointer; }
.segment[aria-pressed='true'] { border-color: var(--c-accent); background: var(--c-pink-pale); color: var(--c-accent); }
.add { cursor: pointer; border-style: dashed; color: var(--c-accent); }
.search { padding: 0 18px; width: 100%; box-sizing: border-box; }
.list { margin: 0; padding: 0; list-style: none; }
.found { max-height: 240px; overflow-y: auto; }
.option { width: 100%; margin-bottom: 6px; padding: 0 18px; text-align: left; cursor: pointer; }
button:focus-visible, .search:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 2px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; }
.name { font-weight: 700; }
.hint { margin: 0; color: var(--c-muted); font-size: 13px; font-weight: 600; }
</style>
