import { vi } from 'vitest'

/**
 * Поддельный Web Audio: ничего не звучит, но считает, сколько узлов создали и что запустили.
 * Звук мы не проверяем (это на слух), нам важно число контекстов, start/stop и вызовы resume.
 *
 * Ставится через vi.stubGlobal и снимается vi.unstubAllGlobals() в afterEach.
 */

export class FakeParam {
  value = 0
  setValueAtTime = vi.fn()
  linearRampToValueAtTime = vi.fn()
  exponentialRampToValueAtTime = vi.fn()
  setTargetAtTime = vi.fn()
  cancelScheduledValues = vi.fn()
}

export class FakeNode {
  connect = vi.fn()
  disconnect = vi.fn()
}

export class FakeOscillator extends FakeNode {
  type = 'sine'
  frequency = new FakeParam()
  detune = new FakeParam()
  start = vi.fn()
  stop = vi.fn()
}

export class FakeGain extends FakeNode {
  gain = new FakeParam()
}

export class FakeFilter extends FakeNode {
  type = 'lowpass'
  frequency = new FakeParam()
  Q = new FakeParam()
}

export class FakePanner extends FakeNode {
  pan = new FakeParam()
}

export class FakeBufferSource extends FakeNode {
  buffer: unknown = null
  loop = false
  start = vi.fn()
  stop = vi.fn()
}

export class FakeAudioContext {
  static instances: FakeAudioContext[] = []

  state: 'running' | 'suspended' = 'running'
  currentTime = 0
  sampleRate = 8000
  destination = new FakeNode()
  oscillators: FakeOscillator[] = []
  gains: FakeGain[] = []
  resume = vi.fn(async () => {
    this.state = 'running'
  })

  constructor() {
    FakeAudioContext.instances.push(this)
  }

  createOscillator() {
    const o = new FakeOscillator()
    this.oscillators.push(o)
    return o
  }
  createGain() {
    const g = new FakeGain()
    this.gains.push(g)
    return g
  }
  createBiquadFilter() {
    return new FakeFilter()
  }
  createStereoPanner() {
    return new FakePanner()
  }
  createBufferSource() {
    return new FakeBufferSource()
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) }
  }
}

/** Ставит поддельный AudioContext вместо настоящего и обнуляет счётчик созданных контекстов */
export function installFakeAudio() {
  FakeAudioContext.instances = []
  vi.stubGlobal('AudioContext', FakeAudioContext)
  // старый WebView отдаёт аудио под префиксом: он не должен подменять основной конструктор
  vi.stubGlobal('webkitAudioContext', undefined)
  return FakeAudioContext
}
