import { resumeGameAudio } from '@iva-games/session-kit/audio';
export type Locale = 'ru' | 'en'
export type Snapshot={match:string;seat:number;board:{revision:number};remaining:number|null;events:unknown[]}
export type Options = {
  locale?: Locale; onExit?: () => void
  host?:(lang:Locale)=>Promise<void>
  network?:{initial:Snapshot;fetchBoard:(command?:unknown,revision?:number)=>Promise<Snapshot>;vote:()=>void;ballot:()=>string}
}
export type Line = readonly [string, string]
export const line = (ru: string, en: string): Line => [ru, en]
export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t) }

export type Transition<S, E> = { state: S; events: E[]; status: 'applied' | 'illegal' | 'stale' }
export type Core<S, V, E> = {
  init: (seed: number, mode: string) => S
  clean: (input: unknown, state: S) => unknown
  step: (state: S, input: unknown) => Transition<S, E>
  view: (state: S) => V
}
export type Shot<V, E> = { before: V; after: V; events: readonly E[] }
export type Room<V, C, E> = {
  send(command: C): void
  subscribe(receive: (snapshot: Shot<V, E>) => void): () => void
}

export class Journal<S, V, E> {
  private commands: unknown[] = []
  readonly core: Core<S, V, E>
  readonly seed: number
  readonly mode: string
  state: S
  constructor(core: Core<S, V, E>, seed: number, mode: string) {
    this.core = core
    this.seed = seed
    this.mode = mode
    this.state = core.init(seed, mode)
  }
  apply(raw: unknown): Shot<V, E> | null {
    const command = this.core.clean(raw, this.state)
    if (command == null) return null
    const result = this.core.step(this.state, command)
    if (result.status !== 'applied') return null
    const before = this.core.view(this.state)
    this.state = result.state
    this.commands.push(command)
    return { before, after: this.core.view(this.state), events: result.events }
  }
  encode(remaining: number | null): string {
    return JSON.stringify({ version: 1, seed: this.seed, mode: this.mode, remaining, commands: this.commands })
  }
  static restore<S, V, E>(core: Core<S, V, E>, modes: readonly string[], raw: string | null) {
    if (!raw || raw.length > 1_500_000) return null
    try {
      const data = JSON.parse(raw)
      if (data?.version !== 1 || !Number.isSafeInteger(data.seed) || !modes.includes(data.mode) ||
          !Array.isArray(data.commands) || data.commands.length > 12000 ||
          (data.remaining !== null && (!Number.isFinite(data.remaining) || data.remaining < 0 || data.remaining > 45000))) return null
      const journal = new Journal(core, data.seed, data.mode)
      for (const command of data.commands) if (!journal.apply(command)) return null
      return { journal, remaining: data.remaining as number | null }
    } catch {
      return null
    }
  }
}

export class Deadline {
  private end: number | null = null
  left: number | null = null
  key: string | null = null
  sync(key: string | null, duration: number, now: number, saved: number | null = null): void {
    if (key === this.key) return
    this.key = key
    this.end = null
    this.left = key === null ? null : clamp(saved ?? duration, 0, duration)
    if (key !== null) this.resume(now)
  }
  resume(now: number): void {
    if (this.end === null && this.left !== null) this.end = now + this.left
  }
  remaining(now: number): number | null {
    return this.end === null ? this.left : Math.max(0, this.end - now)
  }
  pause(now: number): void {
    this.left = this.remaining(now)
    this.end = null
  }
  expired(now: number): boolean { return this.end !== null && now >= this.end }
}

export function listen<K extends keyof WindowEventMap>(signal: AbortSignal, type: K, fn: (event: WindowEventMap[K]) => void) {
  window.addEventListener(type, fn, { signal })
}
export function press(button: HTMLButtonElement, signal: AbortSignal, action: () => void, registerCancel?: (cancel: () => void) => void) {
  // Don't cancel touchstart. Safari may only grant user activation on
  // the following click. Disabling a control on pointerup would drop it.
  let pending: ReturnType<typeof setTimeout> | undefined
  function confirm() {
    clearTimeout(pending)
    pending = undefined
    if (!signal.aborted && !button.disabled) action()
  }
  const pointers = new Map<number, {clientX: number; clientY: number}>()
  function cancel() {
    pointers.clear()
    clearTimeout(pending)
    pending = undefined
  }
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || button.disabled) return
    pointers.set(event.pointerId, {clientX: event.clientX, clientY: event.clientY})
    button.setPointerCapture(event.pointerId)
    button.focus({ preventScroll: true })
  }, { signal })
  button.addEventListener('pointermove', event => {
    const last = pointers.get(event.pointerId)
    if (last) {
      last.clientX = event.clientX
      last.clientY = event.clientY
    }
  }, { signal })
  button.addEventListener('pointerup', event => {
    const last = pointers.get(event.pointerId)
    pointers.delete(event.pointerId)
    if (!last || button.disabled) return
    // iOS Safari can report (0, 0) at touch release. A drag still ends at its last move.
    const point = event.pointerType === 'touch' && event.clientX === 0 && event.clientY === 0 ? last : event
    const rect = button.getBoundingClientRect()
    if (point.clientX < rect.left || point.clientX > rect.right ||
        point.clientY < rect.top || point.clientY > rect.bottom) return
    if (event.pointerType === 'touch' && globalThis.navigator?.userActivation?.isActive === false) {
      // The native click normally arrives in the same frame. Preserve
      // multi-finger releases, for which the browser may omit the click.
      clearTimeout(pending)
      pending = setTimeout(confirm, 120)
    } else action()
  }, { signal })
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    button.addEventListener(name, event => { pointers.delete(event.pointerId) }, { signal })
  }
  button.addEventListener('click', event => {
    if (pending !== undefined || event.detail === 0) confirm()
  }, { signal })
  if (registerCancel) registerCancel(cancel)
  else {
    listen(signal, 'blur', cancel)
    document.addEventListener('visibilitychange', cancel, { signal })
  }
}

export class Sound {
  private context: AudioContext | null = null
  private bus: GainNode | null = null
  enabled: boolean
  constructor(enabled: boolean) { this.enabled = enabled }
  unlock(): void {
    if (!this.enabled) return
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.bus = this.context.createGain()
        this.bus.gain.value = 0.48
        this.bus.connect(this.context.destination)
      }
      void resumeGameAudio(this.context).catch(() => {})
    } catch { /* Audio is optional. */ }
  }
  mute(enabled: boolean): void {
    this.enabled = enabled
    if (this.bus) this.bus.gain.value = enabled ? 0.48 : 0
  }
  suspend(): void { if (this.context?.state === 'running') void this.context.suspend().catch(() => {}) }
  play(type: OscillatorType, from: number, to: number, length: number, strength = 0.18): void {
    const c = this.context
    if (!this.enabled || !c || !this.bus || c.state !== 'running') return
    const at = c.currentTime
    const oscillator = c.createOscillator()
    const gain = c.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, at)
    oscillator.frequency.exponentialRampToValueAtTime(to, at + length)
    gain.gain.setValueAtTime(0.001, at)
    gain.gain.exponentialRampToValueAtTime(strength, at + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.001, at + length)
    oscillator.connect(gain)
    gain.connect(this.bus)
    oscillator.start()
    oscillator.stop(at + length)
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
  }
  dispose(): void {
    if (this.context) void this.context.close().catch(() => {})
    this.context = null
    this.bus = null
  }
}
