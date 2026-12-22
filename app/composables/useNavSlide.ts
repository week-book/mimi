import { onBeforeUnmount, ref } from 'vue'
import type { Box } from '../utils/navGesture'
import { pillLeft, startsAtSystemEdge, tabAtPoint } from '../utils/navGesture'

/** Сдвиг, после которого касание считается скольжением, а не нажатием */
const SLIDE_PX = 8

export interface Slide {
  /** вкладка под пальцем; null: палец за панелью */
  over: number | null
  /** положение подсветки относительно панели, px */
  left: number
  top: number
  width: number
  height: number
}

interface Options {
  /** вкладка сменилась под пальцем */
  onStep: () => void
  /** палец отпустили над вкладкой */
  onPick: (index: number) => void
}

export function useNavSlide({ onStep, onPick }: Options) {
  const slide = ref<Slide | null>(null)
  let stop: (() => void) | null = null
  let swallowClick = false

  function down(e: PointerEvent) {
    // второй палец и правую кнопку мыши не слушаем
    if (stop || !e.isPrimary || e.button !== 0) return
    swallowClick = false
    if (startsAtSystemEdge(e.clientX, window.innerWidth)) return

    const panel = e.currentTarget as HTMLElement
    const tabs = [...panel.querySelectorAll('a')]
    const boxes: Box[] = tabs.map((t) => t.getBoundingClientRect())
    const bounds: Box = panel.getBoundingClientRect()
    const start = { x: e.clientX, y: e.clientY, id: e.pointerId }
    let last = tabAtPoint(start.x, start.y, bounds, boxes)

    function move(ev: PointerEvent) {
      if (ev.pointerId !== start.id) return
      if (!slide.value && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < SLIDE_PX) return
      const first = boxes[0]
      const end = boxes[boxes.length - 1]
      if (!first || !end) return
      const over = tabAtPoint(ev.clientX, ev.clientY, bounds, boxes)
      const width = first.right - first.left
      slide.value = {
        over,
        left: pillLeft(ev.clientX, width, first, end) - bounds.left,
        top: first.top - bounds.top,
        width,
        height: first.bottom - first.top,
      }
      if (over !== null && over !== last) {
        last = over
        onStep()
      }
    }
    function up(ev: PointerEvent) {
      if (ev.pointerId !== start.id) return
      const slid = slide.value !== null
      finish()
      if (!slid) return // обычное нажатие: его обработает ссылка
      // после скольжения браузер может прислать click по ссылке, с которой начали
      swallowClick = true
      setTimeout(() => (swallowClick = false))
      const over = tabAtPoint(ev.clientX, ev.clientY, bounds, boxes)
      if (over !== null) onPick(over)
    }
    // жест забрала система (в том числе «Назад»): ничего не переключаем
    function cancel(ev: PointerEvent) {
      if (ev.pointerId === start.id) finish()
    }
    function finish() {
      stop?.()
      stop = null
      slide.value = null
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }

  function click(e: MouseEvent) {
    if (!swallowClick) return
    swallowClick = false
    e.preventDefault()
    e.stopPropagation()
  }

  onBeforeUnmount(() => stop?.())

  return { slide, down, click }
}
