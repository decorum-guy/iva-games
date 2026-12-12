import type { Id } from './meta'

const themes: Record<Id, number[]> = {
  'hungry-house': [50, 57, 65, 69, 67, 65, 61, 57, 46, 53, 62, 65, 64, 61, 57, 53],
  'carry-on': [52, 59, 64, 71, 68, 66, 59, 56, 49, 56, 64, 68, 71, 73, 71, 68],
  'first-line': [55, 62, 66, 69, 71, 74, 71, 67, 52, 59, 64, 67, 69, 71, 66, 62],
  'on-air': [48, 55, 60, 67, 65, 64, 67, 60, 50, 57, 62, 65, 69, 67, 64, 62],
  'fine-print': [45, 52, 60, 59, 64, 60, 56, 52, 41, 48, 57, 60, 59, 56, 52, 50],
}
const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
export type Cue = 'click' | 'deal' | 'win' | 'lose' | 'finish' | 'return'
const bell = (
  c: BaseAudioContext,
  out: AudioNode,
  m: number,
  wait: number,
  level: number,
  duration: number,
  type: OscillatorType = 'sine',
  drop = 1,
) => {
  const osc = c.createOscillator(),
    gain = c.createGain(),
    t = c.currentTime + wait
  osc.type = type
  osc.frequency.setValueAtTime(freq(m), t)
  osc.frequency.exponentialRampToValueAtTime(freq(m) * drop, t + duration)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  osc.connect(gain)
  gain.connect(out)
  osc.start(t)
  osc.stop(t + duration + 0.01)
}
function hit(c: BaseAudioContext, out: AudioNode, duration: number, pitch: number, delay: number) {
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * duration), c.sampleRate),
    data = buffer.getChannelData(0)
  let seed = 39483
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647
    data[i] = (seed / 1073741824 - 1) * Math.pow(1 - i / data.length, 4) * 0.26
  }
  const sh = c.createBufferSource(),
    f = c.createBiquadFilter()
  sh.buffer = buffer
  f.type = 'bandpass'
  f.frequency.value = pitch
  f.Q.value = 1.1
  sh.connect(f)
  f.connect(out)
  sh.start(c.currentTime + delay)
}
export function playCue(c: BaseAudioContext, out: AudioNode, id: Id, kind: Cue) {
  const root = themes[id][0]
  if (kind === 'click' || kind === 'deal') {
    hit(c, out, id === 'fine-print' ? 0.26 : 0.09, id === 'on-air' ? 4400 : 1900, 0)
    bell(c, out, root + 24, 0, 0.065, 0.11, 'sine', 0.87)
    if (kind === 'deal') bell(c, out, root + 31, 0.055, 0.05, 0.27)
    return
  }
  const lost = kind === 'lose',
    end = kind === 'finish',
    act = id === 'on-air' || id === 'carry-on'
  const notes = lost ? [7, 3, 0, -12] : end ? [0, 7, 12, 16, 19, 24] : [0, 7, 12]
  notes.forEach((v, i) => {
    const t = i * (act ? 0.083 : 0.138)
    bell(c, out, root + v, t, 0.09, 0.65, act ? 'triangle' : 'sine')
    bell(c, out, root + v + 12, t + 0.009, 0.032, 0.87)
    bell(c, out, root + v + 19, t, 0.016, 0.28)
  })
  if (id === 'hungry-house') {
    hit(c, out, 0.58, 310, 0.08)
    bell(c, out, 47, 0.09, 0.11, 0.44, 'triangle', 0.38)
  }
  if (id === 'first-line') {
    hit(c, out, 0.95, 2500, 0.04)
    bell(c, out, 90, 0.33, 0.045, 0.53, 'sine', 1.125)
  }
  if (id === 'carry-on') {
    hit(c, out, 0.62, 1150, 0.1)
    bell(c, out, lost ? 77 : 71, 0.25, 0.055, 0.56, 'sine', lost ? 0.42 : 1)
  }
  if (id === 'on-air') {
    hit(c, out, 0.12, 4800, 0.04)
    hit(c, out, 0.09, 3300, 0.16)
  }
  if (id === 'fine-print') {
    hit(c, out, 0.23, 420, 0.14)
    bell(c, out, 43, 0.13, 0.14, 0.18, 'triangle', 0.42)
  }
}
export class Player {
  private c?: AudioContext
  private out?: GainNode
  private timer?: number
  private beat = 0
  constructor(private id: Id) {}
  start(music: boolean) {
    if (!window.AudioContext) return
    if (!this.c) {
      const c = (this.c = new AudioContext()),
        master = (this.out = c.createGain()),
        delay = c.createDelay(0.6),
        tail = c.createGain()
      master.gain.value = 0.78
      master.connect(c.destination)
      delay.delayTime.value = 0.19
      tail.gain.value = 0.16
      master.connect(delay)
      delay.connect(tail)
      tail.connect(c.destination)
    }
    void this.c.resume().catch(() => {})
    window.clearInterval(this.timer)
    if (music)
      this.timer = window.setInterval(
        () => {
          if (!this.c || !this.out || document.hidden) return
          const a = themes[this.id],
            i = this.beat++ % 16
          if (i === 7 || i === 15) return
          if (i % 4 === 0) bell(this.c, this.out, a[i] - 12, 0, 0.039, 2.1, 'triangle')
          bell(this.c, this.out, a[i], 0, i % 4 ? 0.025 : 0.043, 1.9)
          bell(this.c, this.out, a[i] + 12, 0.015, 0.008, 1.1)
        },
        this.id === 'first-line' ? 360 : this.id === 'on-air' ? 315 : 560,
      )
  }
  cue(k: Cue) {
    if (this.c && this.out && this.c.state === 'running') playCue(this.c, this.out, this.id, k)
  }
  close() {
    window.clearInterval(this.timer)
    void this.c?.close().catch(() => {})
    this.c = undefined
    this.out = undefined
  }
}
