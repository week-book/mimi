import type { SleepLeadMinutes } from '~/types'

// Напоминание о сне на экране «Сон»: выключатель, «за сколько минут», разрешение на уведомления и пробное уведомление.
// Сами настройки хранит useSleep, а Android-часть живёт в utils/sleepNative.ts. Вызывать из setup страницы.
export function useSleepReminder() {
  const { sleep, update } = useSleep()

  const native = ref(false)
  const permission = ref<SleepPermission>('n/a')
  const testSent = ref(false)
  let testTimer: ReturnType<typeof setTimeout> | undefined

  onMounted(async () => {
    native.value = hasSleepReminders()
    permission.value = await readSleepPermission()
  })
  onBeforeUnmount(() => clearTimeout(testTimer))

  const needsPermission = computed(() => native.value && sleep.reminderOn && permission.value !== 'granted')

  async function allowNotifications() {
    permission.value = await requestSleepPermission()
    await syncSleepReminder({ ...sleep })
  }

  async function setReminder(on: boolean) {
    update({ reminderOn: on })
    if (on && native.value && permission.value !== 'granted') {
      // расписание уже ушло без разрешения, поэтому после ответа ставим его ещё раз
      await allowNotifications()
    }
  }
  const reminderModel = computed({ get: () => sleep.reminderOn, set: (v: boolean) => void setReminder(v) })

  const lead = computed({
    get: () => sleep.leadMinutes,
    set: (v: string | number) => update({ leadMinutes: Number(v) as SleepLeadMinutes }),
  })
  const leadOptions = LEAD_OPTIONS.map((m) => ({ value: m, label: `${m} мин` }))

  async function sendTest() {
    const ok = await scheduleSleepTest({ ...sleep }, 10)
    permission.value = await readSleepPermission()
    if (!ok) return
    testSent.value = true
    clearTimeout(testTimer)
    testTimer = setTimeout(() => (testSent.value = false), 10_000)
  }

  return { native, testSent, needsPermission, allowNotifications, reminderModel, lead, leadOptions, sendTest }
}
