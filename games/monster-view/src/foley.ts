import { resumeGameAudio } from '@iva-games/session-kit/audio';
// Original miniature band. The unit of the score is a millisecond of the
// authoritative film. Neither sound nor RAF completion advances a walk.
import { contacts } from './art/motion'
import { forecast, random, type City, type Offer } from './core/city'

export const sampleRate = 32000
const tau = Math.PI * 2
const sin = Math.sin, exp = Math.exp
const bass = ['step1', 'step2', 'step3'] as const
const length = {
  step1: 0.94, step2: 0.97, step3: 1.12, breath: 0.38, camera: 0.21, shutter: 0.265,
  accordion: 0.8, coin: 0.492, coins: 0.615, hover: 0.126, cancel: 0.188, confirm: 0.404,
  cabin: 0.65, morning: 1.19, fair: 0.827, tada: 1.944, shore: 9,
}
export type Note = keyof typeof length
export type Cue = { kind: Note; ms: number; step: number; pan: number }

export function soundtrack(city: City, path: number[], offers: Offer[]) {
  const events: Cue[] = []
  const place = (kind: Note, step: number, offset = 0, pan = 0) =>
    events.push({ kind, step, ms: contacts[step] + offset, pan })
  const { items } = forecast(city, path, offers)
  path.forEach((tile, step) => {
    const pan = ((tile % 5) - 2) * 0.21
    place('breath', step, -362, pan)
    place(bass[step], step, 0, pan)
    if (items.some((a) => a.reason === 'view' && a.step === step)) place('camera', step, 284, -pan)
    if (items.some((a) => a.reason === 'fold' && a.step === step)) place('accordion', step, 18, pan)
    if (items.some((a) => a.source === 'festival' && a.step === step)) place('fair', step, 110, pan)
    if (offers.some((o) => o.tile === tile)) {
      place('shutter', step, 0, pan)
      place('coins', step, 113, pan)
    }
  })
  place('shutter', 2, 1460, 0.22)
  if (items.some((a) => a.amount > 0)) place('coin', 2, 2095)
  return events.sort((a, b) => a.ms - b.ms)
}

// Each buffer is deterministic and licensed with the game. A very short
// reflection and a filtered tail give the clicks a wooden room to live in.
export function makeNote(kind: Note) {
  const roll = random(57912 + Object.keys(length).indexOf(kind) * 251)
  const hz = sampleRate
  const samples = new Float32Array(Math.ceil(hz * length[kind]))
  function write(start: number, duration: number, generate: (t: number, i: number) => number) {
    const first = Math.round(start * hz), last = Math.min(samples.length - first, Math.round(hz * duration))
    for (let i = 0; i < last; i++) samples[first + i] += generate(i / hz, i)
  }
  function click(start: number, tone: number, span: number, strength: number, texture: number) {
    let a = 0, b = 0
    write(start, span * 6, (t) => {
      const noise = roll() * 2 - 1
      a += (noise - a) * texture
      b += (a - b) * 0.28
      return (0.46 * sin(tau * (tone * t + 0.455 * (1 - exp(-t * 561)))) + (a - b) * 2.46) *
        exp(-t / span) * strength * Math.min(1, t * 2800)
    })
  }
  function bell(start: number, note: number, span: number, strength: number) {
    write(start, span * 6, (t) => {
      const p = tau * note * t
      return strength * (1 - exp(-t * 920)) *
        (sin(p) * exp(-t / span) + 0.24 * sin(2.013 * p) * exp(-2.87 * t / span) + 0.124 * sin(p * 4.1) * exp(-4.83 * t / span))
    })
  }
  function reed(start: number, low: number, high: number, span: number, strength: number) {
    let phase = 0
    write(start, span, (t) => {
      const u = t / span
      const attack = 1 - exp(-t * 51), release = Math.max(0, Math.min(1, (span - t) * 14))
      const vel = low + (high - low) * (1 - (1 - u) ** 2.2)
      const vibrato = 1 + 0.0059 * sin(tau * 6.35 * t)
      phase += tau * vel * vibrato / hz
      const tone = (p: number) => sin(p) + 0.52 * sin(2*p) + 0.298 * sin(p * 3) + 0.127 * sin(5*p)
      return strength * (tone(phase) + 0.69 * tone(phase * 1.007)) * attack * release * (1 - u * 0.39)
    })
  }
  function pizzicato(f: number) {
    // A plucked string with a short sympathetic body resonance.
    const n = Math.round(hz / f - 0.5)
    const ring = new Float32Array(n)
    let pick = 0, energy = 0
    for (let i = 0; i < n; i++) {
      const x = i / n
      pick = 0.919 * pick + 0.081 * (roll() * 2 - 1)
      ring[i] = 0.5 * sin(tau * x) + 0.34 * sin(2 * tau * x) + 0.161 * sin(tau * 3 * x) + 0.55 * pick
      energy += ring[i]
    }
    for (let i = 0; i < n; i++) ring[i] -= energy / n
    write(0.001, 1.08, (t, i) => {
      const j = i % n, a = ring[j]
      ring[j] = 0.494 * (a + ring[(j + 1) % n])
      return 0.43 * (a + 0.274 * sin(tau * (f * 0.502 * t + 0.61 * (1 - exp(-t * 56)))) * exp(-t * 12))
        * (1 - exp(-t * 790)) * exp(-t * 3.998)
    })
    click(0, 152, 0.029, 0.195, 0.206)
    click(0.026, 87, 0.046, 0.186, 0.112)
    click(0.112, 235, 0.016, 0.117, 0.376)
  }
  switch (kind) {
    case 'step1': pizzicato(97.999); break
    case 'step2': pizzicato(73.416); break
    case 'step3': pizzicato(65.406); break
    case 'breath': {
      let a = 0, b = 0
      write(0, 0.378, (t) => {
        a += (roll() * 2 - 1 - a) * (0.083 + 0.039 * sin(t * 11))
        b += (a - b) * 0.052
        return (a - b) * 0.133 * sin(Math.PI * t / 0.378) ** 2
      })
      break
    }
    case 'shutter':
    case 'camera': {
      const level = kind === 'shutter' ? 1 : 0.55
      click(0, 1771, 0.007, 0.232 * level, 0.944)
      click(0.011, 874, 0.02, 0.185 * level, 0.711)
      click(0.061, 551, 0.011, 0.211 * level, 0.913)
      for (let i = 1; i < 6; i++) click(0.087 + i * 0.012, 1298 + i * 37, 0.0045, 0.05 * level, 0.688)
      break
    }
    case 'accordion':
      reed(0, 523.26, 329.63, 0.233, 0.043)
      reed(0.006, 329.63, 261.63, 0.458, 0.064)
      reed(0.155, 349.23, 195.99, 0.352, 0.072)
      reed(0.422, 493.88, 523.26, 0.197, 0.039)
      click(0.21, 107, 0.028, 0.117, 0.37)
      break
    case 'coins':
      bell(0.011, 1318.51, 0.073, 0.092)
      bell(0.115, 1567.98, 0.086, 0.072)
      break
    case 'coin': bell(0, 1046.5, 0.092, 0.085); bell(0.064, 1318.51, 0.081, 0.067); break
    case 'hover': click(0, 404, 0.016, 0.151, 0.363); bell(0.007, 659.25, 0.025, 0.038); break
    case 'cancel': click(0, 239, 0.013, 0.139, 0.372); click(0.058, 191, 0.018, 0.137, 0.317); break
    case 'confirm': click(0, 352, 0.016, 0.163, 0.4); bell(0.03, 523.26, 0.049, 0.093); bell(0.093, 783.99, 0.054, 0.093); break
    case 'cabin': [187,263,404].forEach((v, i) => click(0.09*i, v, 0.039, 0.171, 0.409)); bell(0.287, 523, 0.061, 0.082); break
    case 'fair': [523.26,659.26,783.99].forEach((f,i)=>reed(i*0.095,f,f,0.303,0.036)); break
    case 'morning': [392,523.26,783.99,659.26].forEach((f,i)=>bell(i*0.133, f,0.134,0.124)); break
    case 'tada': {
      pizzicato(65.406)
      ;[392,523.26,659.26,783.99,880,783.99,1046.5].forEach((f,i) => {
        const pos = i * 0.155
        reed(pos, f * 0.48, f * 0.5, i === 6 ? 0.66 : 0.18, 0.051)
        bell(pos + 0.012, f, 0.114, 0.092)
      })
      break
    }
    case 'shore': {
      let surge = 0, wind = 0
      write(0, length.shore, (t) => {
        const phase = tau * t / length.shore
        const level = 0.53 + 0.26 * sin(phase * 3) + 0.2 * sin(phase * 5 + 0.471)
        surge += (roll() * 2 - 1 - surge) * (0.062 + level * 0.114)
        wind += (surge - wind) * 0.028
        return (surge - wind) * 0.027 * level
      })
      break
    }
  }
  for (let i = 0; i < samples.length; i++) {
    const room = 0.104 * (samples[i - 1129] || 0) + 0.049 * (samples[i - 1841] || 0)
    const fade = Math.min(1, i / 39, (samples.length - i - 1) / 574)
    samples[i] = Math.tanh((samples[i] + room) * 1.13) * fade
  }
  return samples
}

/** One mix per mounted game. Unlocked only by a real gesture. */
export class Band {
  private ctx?: AudioContext
  private master?: GainNode
  private clips = new Map<Note, AudioBuffer>()
  private muted = false
  private ended = false
  private token = ''
  private last = -Infinity
  private playing = new Set<AudioBufferSourceNode>()

  private sample(note: Note) {
    let b = this.clips.get(note)
    if (!b) {
      const samples = makeNote(note)
      b = this.ctx!.createBuffer(1, samples.length, sampleRate)
      b.getChannelData(0).set(samples)
      this.clips.set(note, b)
    }
    return b
  }

  unlock() {
    if (this.ended || this.muted || typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext()
        this.master = this.ctx.createGain()
        this.master.gain.value = 0.81
        this.master.connect(this.ctx.destination)
        // Prepare the longer ambient loop off the input event.
        setTimeout(() => {
          if (!this.ctx || !this.master || this.ended) return
          const surf = this.ctx.createBufferSource()
          surf.buffer = this.sample('shore')
          surf.loop = true
          surf.connect(this.master)
          surf.start()
        }, 210)
      } catch {
        // A device can be changing audio outputs while a room is restored.
        return
      }
    }
    void resumeGameAudio(this.ctx).catch(() => undefined)
  }

  prepare(events: Cue[]) {
    const queue = [...new Set(events.map((e) => e.kind))]
    const one = () => {
      if (!this.ctx || this.ended || this.muted) return
      const kind = queue.shift()
      if (!kind) return
      this.sample(kind)
      if (queue.length) setTimeout(one, 54)
    }
    setTimeout(one, 40)
  }

  silence(mute: boolean) {
    this.muted = mute
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(mute ? 0 : 0.81, this.ctx.currentTime, 0.009)
      if (mute) this.stop()
    }
  }

  play(kind: Note, pan = 0, speed = 1) {
    const ctx = this.ctx
    if (!ctx || !this.master || ctx.state !== 'running' || this.muted || this.ended) return
    const shot = ctx.createBufferSource()
    shot.buffer = this.sample(kind)
    shot.playbackRate.value = speed
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    shot.connect(stereo)
    stereo.connect(this.master)
    this.playing.add(shot)
    shot.onended = () => {
      shot.disconnect()
      stereo.disconnect()
      this.playing.delete(shot)
    }
    shot.start()
  }

  sync(id: string, time: number, events: Cue[], speed = 1, afterSeek = -Infinity) {
    if (this.token !== id) {
      this.token = id
      this.last = afterSeek
    }
    const after = Math.max(this.last, time - 136)
    if (time <= after) return
    for (const e of events) if (e.ms > after && e.ms <= time) this.play(e.kind, e.pan, speed)
    this.last = time
  }

  stop() {
    for (const shot of this.playing) shot.stop()
    this.playing.clear()
  }

  destroy() {
    this.ended = true
    this.stop()
    this.clips.clear()
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => undefined)
    this.ctx = undefined
  }
}
