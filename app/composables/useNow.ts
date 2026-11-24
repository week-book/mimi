// Общий «тикающий» момент времени для всех компонентов.
// До монтирования это null: так серверный HTML и клиент совпадают.
const now = shallowRef<Date | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
let users = 0

function tick() {
  now.value = new Date()
  // следующий тик точно на границе секунды, чтобы часы не «плавали»
  timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5)
}

export function useNow() {
  onMounted(() => {
    if (users++ === 0) tick()
    else now.value ??= new Date()
  })
  onBeforeUnmount(() => {
    if (--users === 0) clearTimeout(timer)
  })
  return now
}
