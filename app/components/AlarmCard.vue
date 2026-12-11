<script setup lang="ts">
import type { Alarm } from '~/types'

// Карточка будильника в списке. Левая часть ведёт в редактор, переключатель живёт отдельно:
// две кнопки рядом, а не одна внутри другой.
const props = defineProps<{ alarm: Alarm }>()
const emit = defineEmits<{ toggle: [enabled: boolean] }>()

const { clock, parts } = useAppSettings()
const time = computed(() => clock(props.alarm.hour, props.alarm.minute))
const shown = computed(() => parts(props.alarm.hour, props.alarm.minute))
const title = computed(() => props.alarm.label || DEFAULT_ALARM_LABEL)
const sub = computed(() => (props.alarm.enabled ? describeDays(props.alarm.days) : 'Выключен'))
</script>

<template>
  <article class="alarm" :class="{ 'alarm--off': !alarm.enabled }">
    <NuxtLink :to="`/alarm/${alarm.id}`" class="alarm__main" :aria-label="`Изменить будильник ${time} ${title}`">
      <span class="alarm__time">{{ shown.time }}<span v-if="shown.period" class="period"> {{ shown.period }}</span></span>
      <span class="alarm__title">{{ title }}</span>
      <span class="alarm__sub">{{ sub }}</span>
    </NuxtLink>
    <ToggleSwitch
      :model-value="alarm.enabled"
      :label="`Будильник ${time} ${title}`"
      @update:model-value="emit('toggle', $event)"
    />
  </article>
</template>

<style scoped>
.alarm {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  background: var(--c-card);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-card);
}
.alarm__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  color: inherit;
  text-decoration: none;
  border-radius: 12px;
}
.alarm__main:focus-visible { outline: 3px solid var(--c-pink); outline-offset: 4px; }
.alarm__time {
  font-size: 38px;
  font-weight: var(--fw-black);
  line-height: 1;
  color: var(--c-primary);
  font-variant-numeric: tabular-nums;
}
.period { font-size: 0.45em; }
.alarm__title {
  margin-top: 6px;
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--c-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.alarm__sub { font-size: 13px; color: var(--c-muted); }
.alarm--off .alarm__time { color: #9a8aa8; }
</style>
