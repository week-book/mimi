// Ход сессии дыхания: подготовка → сессия → пауза → мягкое завершение.
// Вызывать нужно из setup страницы: внутри ставятся onMounted и onBeforeUnmount.
const PREP_SECONDS = 5 // время устроиться поудобнее перед стартом
export const FINALE_MS = 7000 // финал целиком; последнюю секунду экран переходит в «Покой»
const SMILE_AT_MS = 800 // в этот момент финала Мими улыбается

// prep — готовимся, running — идёт, paused — пауза,
// closing — время вышло или нажали «Закончить», дышим до конца выдоха, done — финал «Хорошо подышали»
type Stage = 'prep' | 'running' | 'paused' | 'closing' | 'done'

export function useSessionFlow() {
  const { settings } = useSettings()
  const { lofi, cue } = useMeditationAudio()

  const timer = useTimer(settings.durationMinutes)
  const breathing = useBreathing()
  const wakeLock = useWakeLock()

  breathing.config.inhale = settings.breath.inhale
  breathing.config.hold = settings.breath.hold
  breathing.config.exhale = settings.breath.exhale
  cue.setStyle(settings.breathCueStyle)
  lofi.setVolume(settings.musicVolume)

  const stage = ref<Stage>('prep')
  const prepCount = ref(PREP_SECONDS)

  /* ---------- Счётчик секунд внутри фазы ---------- */
  // useBreathing знает только название текущей фазы, а не сколько в ней осталось.
  // Поэтому в момент начала каждой фазы запоминаем, когда она закончится,
  // и раз в 200 мс пересчитываем, сколько секунд осталось.
  const phaseSeq = ref(0) // растёт с каждой новой фазой: по нему перезапускается полоска фазы
  const phaseEndsAt = ref(0)
  const tickNow = ref(Date.now())

  function phaseSeconds(label: string): number {
    if (label === 'Вдох') return breathing.config.inhale
    if (label === 'Задержка') return breathing.config.hold
    if (label === 'Выдох') return breathing.config.exhale
    return 0
  }

  function onPhaseStart(label: string) {
    tickNow.value = Date.now()
    phaseEndsAt.value = tickNow.value + phaseSeconds(label) * 1000
    phaseSeq.value++
    // подсказка для тех, кто дышит с закрытыми глазами
    if (label === 'Вдох') cue.playCue('inhale')
    else if (label === 'Задержка') cue.playCue('hold')
    else if (label === 'Выдох') cue.playCue('exhale')
  }

  const phaseLeft = computed(() => Math.max(1, Math.ceil((phaseEndsAt.value - tickNow.value) / 1000)))

  /* ---------- Завершение и очистка ---------- */
  let disposed = false
  let prepId: ReturnType<typeof setInterval> | null = null
  let tickId: ReturnType<typeof setInterval> | null = null
  let returnId: ReturnType<typeof setTimeout> | null = null
  let smileId: ReturnType<typeof setTimeout> | null = null
  let waitingForExhale = false

  /* ---------- Сколько на самом деле дышали (без пауз) ---------- */
  let breathedMs = 0
  let runningSince = 0
  const breathedLabel = ref('')
  const smile = ref(false)
  const softEnter = useState('calm-soft-enter', () => false) // «Покой» после финала проявляется плавно

  // Фаза дыхания сменилась. Реагируем сразу (flush: 'sync'), чтобы отсчёт и сигнал
  // не опаздывали, а заодно ловим момент, когда начался выдох перед концом сессии.
  watch(
    () => breathing.phase.value,
    (label) => {
      if (!breathing.active.value || !label) return
      onPhaseStart(label)
      if (waitingForExhale && label === 'Выдох') {
        waitingForExhale = false
        settleBreathing()
      }
    },
    { flush: 'sync' },
  )

  function cleanup() {
    disposed = true
    if (prepId) clearInterval(prepId)
    if (tickId) clearInterval(tickId)
    if (returnId) clearTimeout(returnId)
    if (smileId) clearTimeout(smileId)
    prepId = tickId = returnId = smileId = null
    waitingForExhale = false
    timer.stop()
    breathing.stopBreathing()
    lofi.stop()
    wakeLock.disable()
  }

  async function leave() {
    if (disposed) return
    confirming.value = false
    cleanup()
    await navigateTo('/calm')
  }

  /* ---------- Ход сессии ---------- */
  function startPreparation() {
    prepId = setInterval(() => {
      prepCount.value--
      if (prepCount.value <= 0) {
        if (prepId) clearInterval(prepId)
        prepId = null
        beginSession()
      }
    }, 1000)
  }

  function beginSession() {
    stage.value = 'running'
    runningSince = Date.now()
    timer.start(endBreathing)
    breathing.start()
  }

  function pause() {
    timer.pause()
    if (stage.value !== 'running') return // время вышло как раз в момент паузы
    breathedMs += Date.now() - runningSince
    breathing.stopBreathing()
    wakeLock.disable()
    stage.value = 'paused'
  }

  function resume() {
    const before = breathing.phase.value
    wakeLock.enable()
    stage.value = 'running'
    runningSince = Date.now()
    timer.start(endBreathing)
    breathing.start()
    // после паузы цикл снова начинается со «Вдох». Если пауза была на вдохе, название
    // фазы не поменялось и watch выше не сработает, поэтому запускаем отсчёт вручную
    if (breathing.phase.value === before) onPhaseStart(breathing.phase.value)
  }

  // Время вышло (колокольчик уже сыграл) или нажали «Закончить».
  // Не обрываем дыхание на вдохе или задержке: дожидаемся выдоха и заканчиваем после него.
  function endBreathing() {
    stage.value = 'closing'
    if (breathing.active.value && breathing.phase.value !== 'Выдох') {
      waitingForExhale = true
    } else {
      settleBreathing()
    }
  }

  function settleBreathing() {
    breathing.requestGracefulStop(showFinale)
  }

  // Единый финал: для конца времени, «Закончить» и «Пропустить»
  function showFinale() {
    if (disposed || stage.value === 'done') return
    if (stage.value !== 'paused') breathedMs += Date.now() - runningSince
    stage.value = 'done' // раньше stopBreathing: он вызывает отложенный showFinale повторно
    confirming.value = false
    waitingForExhale = false
    breathedLabel.value = formatBreathed(breathedMs)
    timer.stop()
    breathing.stopBreathing()
    lofi.stop(2)
    wakeLock.disable()
    smileId = setTimeout(() => (smile.value = true), SMILE_AT_MS)
    returnId = setTimeout(() => {
      softEnter.value = true
      void leave()
    }, FINALE_MS)
  }

  /** «Закончить»: на ходу ждём конца выдоха, на паузе дышать уже нечего */
  function finish() {
    if (disposed) return
    if (stage.value === 'paused') showFinale()
    else if (stage.value === 'running') {
      timer.stop()
      endBreathing()
    }
  }

  function onPrimary() {
    if (stage.value === 'running') pause()
    else if (stage.value === 'paused') resume()
    else if (stage.value === 'closing') showFinale() // «Пропустить» не ждёт конца выдоха
    else if (stage.value === 'prep') leave() // «Отмена»
  }

  /* ---------- «Назад»: пауза и вопрос «Закончить сессию?» (макет «Сессия, подтверждение») ---------- */
  const confirming = ref(false)
  // если вопрос поставил на паузу идущую сессию, то «Назад» на самом вопросе возвращает её в ход;
  // если человек сам стоял на паузе, остаёмся на паузе
  let pausedByBack = false

  function onBack(): boolean {
    if (disposed) return false
    if (confirming.value) {
      closeConfirm(pausedByBack) // «Назад» на вопросе = «Продолжить», но только если паузу поставили мы
      return true
    }
    if (stage.value === 'running') {
      pause()
      pausedByBack = true
      confirming.value = true
    } else if (stage.value === 'paused') {
      pausedByBack = false
      confirming.value = true
    } else {
      void leave() // подготовка (отмена), «время вышло» и финал: сразу на «Покой»
    }
    return true
  }

  function closeConfirm(resumeSession: boolean) {
    confirming.value = false
    if (resumeSession && stage.value === 'paused') resume()
    pausedByBack = false
  }

  /** Кнопка «Продолжить» на вопросе: всегда возобновляет */
  function continueSession() {
    closeConfirm(true)
  }

  useBackHandler(onBack)

  /* ---------- Что показываем ---------- */
  const live = computed(() => stage.value === 'running' || stage.value === 'closing')

  const title = computed(() => {
    if (stage.value === 'prep') return 'Устройтесь поудобнее'
    if (stage.value === 'paused') return 'Пауза'
    if (stage.value === 'done') return 'Хорошо подышали'
    return breathing.phase.value
  })
  const counter = computed(() => {
    if (stage.value === 'prep') return String(prepCount.value)
    if (live.value) return String(phaseLeft.value)
    return ''
  })

  const primaryLabel = computed(
    () =>
      ({ prep: 'Отмена', running: 'Пауза', paused: 'Продолжить', closing: 'Пропустить', done: '' })[
        stage.value
      ],
  )
  const hint = computed(
    () =>
      ({
        prep: 'Через несколько секунд начнём',
        running: 'Сессия мягко дождётся конца выдоха и только потом закончится',
        paused: 'Сессия на паузе, время не идёт',
        closing: 'Дышим до конца выдоха',
        done: '',
      })[stage.value],
  )

  // Круг дышит вместе с фазами: на вдохе растёт за время вдоха, на выдохе так же сжимается,
  // на задержке стоит. Длительность анимации = длительность фазы из настроек.
  const orbStyle = computed(() => {
    const label = breathing.phase.value
    // в финале шар за 2 с успокаивается из того размера, в котором его застали
    if (stage.value === 'done') return { transform: 'scale(1)', transitionDuration: '2s' }
    if (!live.value || !label) return { transform: 'scale(0.92)', transitionDuration: '0.8s' }
    if (label === 'Вдох') return { transform: 'scale(1.08)', transitionDuration: `${breathing.config.inhale}s` }
    if (label === 'Выдох') return { transform: 'scale(0.92)', transitionDuration: `${breathing.config.exhale}s` }
    return { transform: 'scale(1.08)', transitionDuration: '0s' } // задержка: остаёмся как есть
  })

  // полоска фаз: ширина каждой части пропорциональна её длительности
  const segments = computed(() => {
    const c = breathing.config
    const list = [{ key: 'Вдох', label: `вдох ${c.inhale}`, dur: c.inhale }]
    if (c.hold > 0) list.push({ key: 'Задержка', label: `задержка ${c.hold}`, dur: c.hold })
    list.push({ key: 'Выдох', label: `выдох ${c.exhale}`, dur: c.exhale })
    return list
  })
  const activeKey = computed(() => (live.value ? breathing.phase.value : ''))

  const cueNames = { tone: 'тон', interval: 'интервал', pulses: 'пульсы', off: 'тишина' }
  const ambientChip = computed(() => (settings.ambientOn ? 'Эмбиент: лоу-фай' : 'Эмбиент: выкл'))
  const cueChip = computed(() => `Сигнал: ${cueNames[settings.breathCueStyle]}`)

  onMounted(() => {
    // музыка могла уже играть с экрана «Покой»: start() второй раз ничего не ломает
    if (settings.ambientOn) lofi.start()
    wakeLock.enable() // экран не гаснет, пока идёт сессия
    tickId = setInterval(() => (tickNow.value = Date.now()), 200)
    startPreparation()
  })

  // уход с экрана любым способом (в том числе системной кнопкой «Назад»)
  // останавливает таймеры, дыхание, музыку и разрешает экрану гаснуть
  onBeforeUnmount(cleanup)

  return {
    timer,
    stage,
    phaseSeq,
    title,
    counter,
    primaryLabel,
    hint,
    orbStyle,
    segments,
    activeKey,
    ambientChip,
    cueChip,
    onPrimary,
    finish,
    smile,
    breathedLabel,
    confirming,
    continueSession,
  }
}
