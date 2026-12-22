import type { SnoozeMinutes } from '~/types'

// Экран создания и правки будильника: /alarm/new — создание, /alarm/<id> — редактирование.
// Здесь черновик, сохранение, удаление в два нажатия и выход с экрана. Вызывать из setup страницы.
export function useAlarmEditor() {
  const feedback = useFeedback()
  const router = useRouter()
  const { get, add, update, remove } = useAlarms()
  const melody = useAlarmMelody()
  const toast = useSavedToast()

  const idParam = String(useRoute().params.id)
  const editingId = idParam === 'new' ? null : Number(idParam)
  const existing = editingId === null ? undefined : get(editingId)
  if (editingId !== null && !existing) void navigateTo('/alarm', { replace: true })

  const draft = reactive<AlarmDraft>(
    existing
      ? { hour: existing.hour, minute: existing.minute, label: existing.label, days: [...existing.days], enabled: existing.enabled, melody: existing.melody, gentleWake: existing.gentleWake, snoozeMinutes: existing.snoozeMinutes }
      : newAlarmDraft(),
  )

  const snooze = computed({
    get: () => draft.snoozeMinutes,
    set: (v: string | number) => (draft.snoozeMinutes = Number(v) as SnoozeMinutes),
  })
  const snoozeOptions = SNOOZE_OPTIONS.map((m) => ({ value: m, label: `${m} мин` }))

  function goBack() {
    if (window.history.length > 1) router.back()
    else void router.replace('/alarm')
  }

  async function save() {
    melody.stop()
    draft.label = draft.label.trim()
    draft.enabled = true // сохранённый будильник всегда включён
    if (editingId === null) add(draft)
    else update(editingId, draft)
    feedback.success()
    // без разрешения будильник не прозвенит, поэтому и обещать нечего: в списке будет подсказка
    if (await ensureAlarmPermissions()) {
      const now = new Date()
      toast.show(ringsIn(nextOccurrence(draft, now)!, now))
    }
    goBack()
  }

  // удаление в два нажатия, чтобы не стереть случайно
  const confirmDelete = ref(false)
  let confirmTimer: ReturnType<typeof setTimeout> | undefined
  function askDelete() {
    if (!confirmDelete.value) {
      confirmDelete.value = true
      confirmTimer = setTimeout(() => (confirmDelete.value = false), 3000)
      return
    }
    clearTimeout(confirmTimer)
    melody.stop()
    if (editingId !== null) remove(editingId)
    goBack()
  }

  onBeforeUnmount(() => {
    clearTimeout(confirmTimer)
    melody.stop()
  })

  return { editingId, draft, snooze, snoozeOptions, melody, goBack, save, confirmDelete, askDelete }
}
