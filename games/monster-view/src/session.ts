import { act, advance, createMatch, view, type Intent, type Match, type Proposal, type View } from './core/play'
import type { Difficulty } from './core/bots'
import { version } from './core/city'

export type Connection = {
  path: string
  match: string
  request: <T>(path: string, body?: unknown) => Promise<T>
  exit: () => void
  vote: () => Promise<unknown>
}
export type Signal = 'offline' | 'stale' | 'closed' | 'limited' | 'storage' | null
export type Screen = {
  view: View | null
  signal: Signal
  sending: boolean
}

export interface Session {
  read: () => Screen
  subscribe: (fn: () => void) => () => void
  now: () => number
  send: (action: Intent) => boolean
  start: () => () => void
  pause: (value: boolean) => void
  retry: () => void
}
export class Feed {
  protected screen: Screen = { view: null, signal: null, sending: false }
  private listeners = new Set<() => void>()
  read = () => this.screen
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }
  protected publish(patch: Partial<Screen>) {
    this.screen = { ...this.screen, ...patch }
    for (const fn of this.listeners) fn()
  }
}

const slot = 'iva.monster-view.practice.1'
type Saved = { version: string; match: Match; elapsed: number }
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

export function loadPractice(): Saved | null {
  try {
    const data: Saved = JSON.parse(localStorage.getItem(slot) || 'null')
    if (!data || data.version !== version) return null
    const { match: m, elapsed } = data
    if (!Number.isSafeInteger(elapsed) || elapsed < 0 || !Number.isSafeInteger(m.seed) ||
        m.people.length < 2 || m.people.length > 4 || m.people[0].bot || m.people.slice(1).some((p) => !p.bot) ||
        m.city.hotels.length !== m.people.length * 3 || m.city.guides.length !== 24 ||
        m.trips.length !== m.city.turn + Number(m.phase === 'show') || elapsed < m.since ||
        (m.phase !== 'end' && elapsed >= m.until)) return null
    view(m, 0, elapsed)
    return data
  } catch {
    return null
  }
}

export function newPractice(count: number, bot: Difficulty, seed = randomSeed()) {
  const people = Array.from({ length: count }, (_, i) =>
    i ? { name: 'Bot ' + i, bot } : { name: 'You' })
  return new Practice(createMatch(people, seed, 0))
}

/** The local clock is elapsed time at the table. Menus and hidden tabs
 * suspend practice. Only practice may be saved or resumed on this device. */
export class Practice extends Feed implements Session {
  private timer = 0
  private running = false
  private base = 0
  private hidden = false
  private paused = false
  private started = false
  private nextSave = 0

  constructor(private m: Match, private elapsed = 0) {
    super()
    this.screen.view = view(m, 0, elapsed)
  }

  again(choice: Proposal) {
    const seed = randomSeed(), same = choice === 'same'
    return new Practice(createMatch(this.m.people, seed, 0, same ? this.m.map : seed, same ? this.m.city.guides[0] : undefined))
  }

  now = () => this.running ? this.elapsed + Math.max(0, Math.floor(performance.now() - this.base)) : this.elapsed

  private update(command?: Intent) {
    const time = this.now(), m = this.m
    m.lastSeen[0] = time
    const was = m.stage
    const changed = advance(m, time)
    const carry = command?.kind === 'route' && !command.lock && was + 1 === m.stage && m.phase === 'route'
    const accepted = !!command && (was === m.stage || carry) && act(m, 0, command, time)
    if (changed || accepted) this.publish({ view: view(m, 0, time) })
    if (changed || accepted || time >= this.nextSave || !this.running) {
      this.nextSave = time + 2500
      try {
        localStorage.setItem(slot, JSON.stringify({ version, match: m, elapsed: time } satisfies Saved))
        if (this.screen.signal === 'storage') this.publish({ signal: null })
      } catch {
        if (this.screen.signal !== 'storage') this.publish({ signal: 'storage' })
      }
    }
    return accepted
  }
  send = (move: Intent) => this.running && this.update(move)
  private run = () => {
    const active = this.started && !this.hidden && !this.paused
    if (active === this.running) return
    if (active) {
      this.base = performance.now()
      this.timer = window.setInterval(() => {
        if (this.m.phase !== 'end') this.update()
      }, 80)
    } else {
      this.elapsed = this.now()
      window.clearInterval(this.timer)
    }
    this.running = active
    this.update()
  }
  pause = (value: boolean) => { this.paused = value; this.run() }
  retry = () => { this.nextSave = 0; this.update() }
  start = () => {
    const visibility = () => { this.hidden = document.hidden; this.run() }
    const hide = () => { this.hidden = true; this.run() }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', visibility)
    this.started = true
    visibility()
    return () => {
      this.started = false
      this.run()
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', visibility)
    }
  }
}
