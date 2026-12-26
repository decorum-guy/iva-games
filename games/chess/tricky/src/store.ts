import { valid, type State, type Side, type Command } from './core.ts'
import type { Plan } from './player.ts'
import { fresh, observe, type Memory } from './habits.ts'
import type { Trap } from './tactics.ts'
import type { Assessment } from './review.ts'

export type Mode = 'bot' | 'pair' | 'room' | 'pgn'
export type Match = {
  id: string
  time: number
  mode: Mode
  s: State
  me: Side
  elo?: number
  pending?: Trap
  plan?: Plan
  room?: string
}
export type User = { en: boolean; sound: boolean; animated: boolean; elo: number; seat: Side | 'random' }
export type Resume = { match: Match; profile?: Memory }
export type Room = {
  roomId: string
  side: Side
  revision: number
  status: 'waiting' | 'playing' | 'finished'
  rematch: Side[]
  state: State
  token?: string
}
export const uuid = () => crypto.randomUUID()
const ns = 'iva.tricky.v1.'
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(ns + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function write(key: string, data: unknown) {
  try {
    localStorage.setItem(ns + key, JSON.stringify(data))
    return true
  } catch {
    window.dispatchEvent(new Event('tricky:full'))
    return false
  }
}
export const past = () => read<Match[]>('history', []).filter((m) => m.s.end && valid(m.s))
export function file(m: Match) {
  if (m.s.end) write('history', [m, ...past().filter((x) => x.id !== m.id)].slice(0, 60))
}
export const local = (mode: 'bot' | 'pair') => {
  const v = read<Match | null>(mode, null)
  return v && valid(v.s) && !v.s.end ? v : null
}
// Only explicit board input contributes a style observation. Entering a save,
// restoring a turn in progress and an engine retry must not replay it.
export function recordChoice(s: State, uci: string, elo: number) {
  const profile = read<Memory>('profile', fresh())
  return { ...profile, style: observe(profile.style, s.position.fen, s.moves.at(-1) || '', uci, elo) }
}
export function persist(m: Match, profile?: Memory) {
  if (m.mode === 'bot' || m.mode === 'pair') {
    if (m.mode === 'bot' && profile) write('profile', profile)
    write(m.mode, m.s.end ? null : m)
  }
  if (m.s.end) file(m)
}
export function roomMatch(r: Room): Match {
  return {
    id: r.roomId + '-' + (r.revision - r.rematch.length),
    time: Date.now(),
    mode: 'room',
    s: r.state,
    me: r.side,
    room: r.roomId,
  }
}
function inviteToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}
async function api(url: string, token: string, body?: object, signal?: AbortSignal): Promise<Room> {
  const r = await fetch('/api/tricky/rooms' + url, {
    signal: signal || AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    cache: 'no-store',
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  })
  if (!r.ok) throw Error(String(r.status))
  const v = await r.json()
  if (!valid(v.state)) throw Error('state')
  return v
}
const seatKey = (id: string) => 'seat.' + id
export const ticket = (id: string) => read(seatKey(id), '')
export const resumeRoom = (id: string) => api('/' + id, ticket(id))
export async function connect(id = '') {
  const key = 'opening.' + id,
    token = read(key, '') || inviteToken()
  if (!write(key, token)) throw Error('storage')
  const r = await api(id ? '/' + id + '/join' : '', token, {})
  if (!write(seatKey(r.roomId), r.token || token)) throw Error('storage')
  write(key, null)
  write('recent', [r.roomId, ...read<string[]>('recent', []).filter((x) => x !== r.roomId)].slice(0, 12))
  return r
}
export function command(r: Room, move: Command | { kind: 'rematch' }) {
  return api('/' + r.roomId + '/commands', ticket(r.roomId), {
    commandId: uuid(),
    expectedRevision: r.revision,
    command: move,
  })
}
export const link = (id: string) => location.origin + location.pathname + '#room=' + id
export function hashRoom() {
  const m = location.hash.match(/^#room=([a-z0-9_-]{3,80})$/i)
  return m?.[1] || ''
}
export function cache(id: string) {
  const key = 'v3.' + id
  let db: IDBDatabase | undefined
  const open = new Promise<boolean>((resolve) => {
    try {
      const req = indexedDB.open('iva-tricky-reviews', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('matches')
      req.onerror = () => resolve(false)
      req.onsuccess = () => {
        db = req.result
        resolve(true)
      }
    } catch {
      resolve(false)
    }
  })
  return {
    async load(): Promise<Assessment[]> {
      if (!(await open) || !db) return []
      return new Promise((resolve) => {
        try {
          const r = db!.transaction('matches').objectStore('matches').get(key)
          r.onerror = () => resolve([])
          r.onsuccess = () => resolve(r.result || [])
        } catch {
          resolve([])
        }
      })
    },
    async save(v: Assessment[]) {
      if (!(await open) || !db) return
      try {
        const tx = db.transaction('matches', 'readwrite')
        const store = tx.objectStore('matches')
        const get = store.get(key)
        get.onsuccess = () => {
          const old: Assessment[] = get.result || []
          const merged = v.map((a, i) => (old[i]?.deep ? old[i] : a))
          store.put(merged.concat(old.slice(merged.length)), key)
        }
        tx.onabort = () => window.dispatchEvent(new Event('tricky:full'))
      } catch {
        window.dispatchEvent(new Event('tricky:full'))
      }
    },
    close() {
      void open.then(() => {
        db?.close()
        db = undefined
      })
    },
  }
}
