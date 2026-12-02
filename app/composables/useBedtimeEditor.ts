// Нажатие на время отбоя или подъёма открывает барабаны (те же, что в редакторе будильника).
// Здесь только то, какое время сейчас правим и как барабаны читают и пишут настройки сна.
export type BedtimeEditing = 'bed' | 'wake'

export function useBedtimeEditor() {
  const { sleep, update } = useSleep()

  const editing = ref<BedtimeEditing | null>(null)
  const editor = ref<HTMLElement | null>(null)

  function toggleEditing(which: BedtimeEditing) {
    editing.value = editing.value === which ? null : which
    if (editing.value) {
      void nextTick(() => editor.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    }
  }

  const hourModel = computed({
    get: () => (editing.value === 'bed' ? sleep.bedHour : sleep.wakeHour),
    set: (v: number) => update(editing.value === 'bed' ? { bedHour: v } : { wakeHour: v }),
  })
  const minuteModel = computed({
    get: () => (editing.value === 'bed' ? sleep.bedMinute : sleep.wakeMinute),
    set: (v: number) => update(editing.value === 'bed' ? { bedMinute: v } : { wakeMinute: v }),
  })

  return { editing, editor, toggleEditing, hourModel, minuteModel }
}
