// Таблица отклика из макета («Система отклика») в одном месте: элемент → звук и вибрация.
// Вид нажатия задан стилями (assets/css/tokens.css).

// вибрация шага барабана не чаще тика, иначе при быстрой прокрутке телефон гудит без остановки
let lastWheelBuzz = -Infinity

export function useFeedback() {
  const sounds = useUiSounds()
  const both = (sound: () => void, pattern: number | number[]) => {
    sound()
    vibrate(pattern)
  }

  return {
    button: () => both(sounds.tap, 10),
    chip: () => both(sounds.select, 10),
    day: () => both(sounds.select, 10),
    toggle: (on: boolean) => both(() => sounds.toggle(on), 15),
    wheel: () => {
      sounds.tick()
      const now = Date.now()
      const since = now - lastWheelBuzz
      if (since >= 0 && since < 60) return
      lastWheelBuzz = now
      vibrate(5)
    },
    tabPress: () => both(sounds.tap, 10),
    tabSlide: () => both(sounds.tick, 5),
    stepper: () => both(sounds.tap, 8),
    success: () => both(sounds.success, [10, 30, 10]),
    /** без звука; в приложении пока нет экранов с ошибками ввода */
    error: () => vibrate(40),
  }
}
