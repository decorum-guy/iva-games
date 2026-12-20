import { resumeGameAudio } from '@iva-games/session-kit/audio';
import type { Id } from './meta'

const themes: Record<Id, number[]> = {
  'hungry-house': [50, 57, 65, 69, 67, 65, 61, 57, 46, 53, 62, 65, 64, 61, 57, 53],
  'carry-on': [52, 59, 64, 71, 68, 66, 59, 56, 49, 56, 64, 68, 71, 73, 71, 68],
  'first-line': [55, 62, 66, 69, 71, 74, 71, 67, 52, 59, 64, 67, 69, 71, 66, 62],
  'on-air': [48, 55, 60, 67, 65, 64, 67, 60, 50, 57, 62, 65, 69, 67, 64, 62],
  nightline: [50, 57, 62, 64, 65, 69, 67, 62, 48, 55, 60, 64, 65, 64, 57, 55],
  'fine-print': [45, 52, 60, 59, 64, 60, 56, 52, 41, 48, 57, 60, 59, 56, 52, 50],
}
const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
export type Cue = 'arrival' | 'click' | 'deal' | 'win' | 'lose' | 'finish' | 'return'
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
function hit(
  c: BaseAudioContext,
  out: AudioNode,
  duration: number,
  pitch: number,
  delay: number,
  level = 0.11,
  attack = 0.002,
  sweep = 1,
) {
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * duration), c.sampleRate),
    data = buffer.getChannelData(0)
  let seed = 39483
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647
    data[i] =
      (seed / 1073741824 - 1) *
      Math.min(1, i / (c.sampleRate * attack)) *
      Math.pow(1 - i / data.length, 2.4) *
      level
  }
  const sh = c.createBufferSource(),
    f = c.createBiquadFilter()
  sh.buffer = buffer
  f.type = 'bandpass'
  f.frequency.setValueAtTime(pitch, c.currentTime + delay)
  f.frequency.exponentialRampToValueAtTime(pitch * sweep, c.currentTime + delay + duration)
  f.Q.value = 1.1
  sh.connect(f)
  f.connect(out)
  sh.start(c.currentTime + delay)
}
export function playCue(c: BaseAudioContext, out: AudioNode, id: Id, kind: Cue) {
  const root = themes[id][0]
  if (kind === 'arrival' && id === 'nightline') {
    // Steam brake, followed by two short platform chimes.
    hit(c, out, 0.57, 3100, 0, 0.057, 0.025, 0.24)
    bell(c, out, 81, 0.06, 0.044, 0.48, 'sine', 0.99)
    bell(c, out, 76, 0.22, 0.036, 0.68, 'sine', 0.99)
    return
  }
  if (kind === 'click' || kind === 'deal') {
    if (kind === 'click') {
      hit(c, out, 0.07, 1950, 0, 0.076)
      bell(c, out, root + 16, 0, 0.047, 0.13, 'sine', 0.66)
      return
    }
    if (id === 'nightline') {
      for (const dt of [0, 0.064, 0.28, 0.342]) hit(c, out, 0.108, 1200, dt, 0.054, 0.1, 0.4)
      bell(c, out, 71, 0.34, 0.038, 0.63, 'sine', 1.06)
      bell(c, out, 64, 0.35, 0.027, 0.61, 'sine', 1.06)
    } else if (id === 'hungry-house') {
      hit(c, out, 0.35, 2100, 0, 0.105, 0.034, 0.42)
      bell(c, out, 81, 0.08, 0.048, 0.8)
      bell(c, out, 88, 0.081, 0.013, 0.51)
    } else if (id === 'carry-on') {
      for (const t of [0, 0.075]) {
        hit(c, out, 0.09, 1740, t)
        bell(c, out, 70, t, 0.07, 0.17, 'triangle', 0.38)
      }
    } else if (id === 'first-line') {
      for (const [j, n] of [68, 74, 79].entries()) bell(c, out, n, 0.067 * j, 0.067, 0.25, 'sine', 1.18)
    } else if (id === 'fine-print') {
      hit(c, out, 0.4, 3400, 0, 0.129, 0.054, 0.21)
      hit(c, out, 0.25, 1600, 0.1, 0.115, 0.014, 2.1)
    } else {
      bell(c, out, 67, 0, 0.043, 0.185, 'triangle')
      bell(c, out, 79, 0.116, 0.048, 0.31, 'triangle')
    }
    return
  }
  const lost = kind === 'lose',
    end = kind === 'finish',
    act = id === 'on-air' || id === 'carry-on'
  const notes = lost
    ? [12, 7, 3, 0]
    : end
      ? [0, 7, 12, 16, 19, 24]
      : {
          'first-line': [12, 16, 19, 21],
          'on-air': [12, 12, 19, 24],
          nightline: [7, 14, 19, 21, 24],
          'fine-print': [12, 11, 7, 0],
          'hungry-house': [7, 15, 19, 24],
          'carry-on': [12, 19, 24],
        }[id]
  notes.forEach((v, i) => {
    const t = i * (act ? 0.111 : 0.153)
    bell(c, out, root + v, t, 0.09, 0.65, act ? 'triangle' : 'sine')
    bell(c, out, root + v + 12, t + 0.009, 0.032, 0.87)
    bell(c, out, root + v + 19, t, 0.016, 0.28)
  })
  if (id === 'hungry-house') {
    hit(c, out, 0.58, 310, 0.08, 0.16)
    bell(c, out, 47, 0.09, 0.11, 0.44, 'triangle', 0.38)
  }
  if (id === 'nightline') {
    hit(c, out, 1.3, 2100, 0.04, 0.063, 0.17, 0.34)
    for (const n of [55, 62, 66]) bell(c, out, n, 0.3, 0.035, 0.86, 'triangle', 0.97)
  }
  if (id === 'first-line') {
    hit(c, out, 1.32, 1900, 0.04, 0.09, 0.23, 0.33)
    for (const t of [0.6, 0.77]) bell(c, out, 90, t, 0.017, 0.39, 'sine', 1.125)
  }
  if (id === 'carry-on') {
    hit(c, out, 1.37, 420, 0.27, 0.24, 0.23, 5.3)
    bell(c, out, lost ? 77 : 71, 0.29, 0.055, 1.02, 'sine', lost ? 0.32 : 1.49)
  }
  if (id === 'on-air') {
    hit(c, out, 0.12, 4800, 0.04, 0.063)
    hit(c, out, 0.09, 3300, 0.16, 0.077)
    bell(c, out, 42, 0.333, 0.12, 0.43, 'sine', 0.59)
  }
  if (id === 'fine-print') {
    hit(c, out, 0.31, 880, 0.596, 0.24)
    bell(c, out, 53, 0.596, 0.21, 0.36, 'triangle', 0.42)
    bell(c, out, 68, 0.601, 0.09, 0.19, 'triangle', 0.38)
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
    void resumeGameAudio(this.c).catch(() => {})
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
