// Связь таймера с Android: системный будильник на конечный момент, чтобы таймер звонил при свёрнутом приложении
// и выключенном экране. Вне Android ничего не делает (в браузере таймер звонит, пока открыта вкладка).
import type { CountdownState } from './countdown'
import { hasNativeAlarms, MimiAlarm } from './mimiAlarm'
import { shouldCloseAfterRing } from './ringExit'

/** Приводит расписание Android в соответствие с состоянием: ставит, пока идёт отсчёт, во всех остальных случаях снимает */
export async function syncNativeTimer(s: CountdownState): Promise<void> {
  if (!hasNativeAlarms()) return
  try {
    if (s.status === 'running') await MimiAlarm.setTimer({ endAt: s.endAt, seconds: Math.round(s.totalMs / 1000) })
    else await MimiAlarm.cancelTimer()
  } catch (e) {
    console.error('[mimi] не удалось передать таймер в Android', e)
  }
}

/** Выключает звонок таймера в Android (кнопка «Готово» или «Ещё раз» на экране) */
export async function dismissNativeRing(): Promise<void> {
  if (!hasNativeAlarms()) return
  try {
    await MimiAlarm.dismiss()
  } catch (e) {
    console.error('[mimi] не удалось выключить звонок таймера', e)
  }
}

/** Приложение открыл сам звонок (человека в нём не было)? Спрашиваем Android прямо перед ответом. */
export async function openedByTimerRing(): Promise<boolean> {
  if (!hasNativeAlarms()) return false
  try {
    const fresh = await MimiAlarm.getRinging()
    return shouldCloseAfterRing({ source: 'native', openedByRing: fresh.openedByRing === true })
  } catch {
    return false // не смогли спросить: безопаснее оставить приложение открытым
  }
}

/** Свернуть приложение после ответа на звонок, который его открыл */
export async function leaveAppAfterRing(): Promise<void> {
  try {
    await MimiAlarm.leaveApp()
  } catch (e) {
    console.error('[mimi] не удалось свернуть приложение после звонка таймера', e)
  }
}
