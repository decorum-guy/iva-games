import { valid } from '../core/echo.ts'
import type { State } from '../core/echo.ts'
import type { Side } from '../core/position.ts'
export type Mode = 'practice' | 'rated' | 'local'
export interface Match {
  id: string
  updatedAt?: number
  mode: Mode
  level: number
  human: Side
  revision: number
  state: State
}
export interface Rating {
  value: number
  best: number
  w: number
  d: number
  l: number
}
export const emptyRating: Rating = { value: 1000, best: 1000, w: 0, d: 0, l: 0 }
let opening: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const r = indexedDB.open('iva-echo-v1', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('records')
      r.onsuccess = () => {
        r.result.onversionchange = () => {
          r.result.close()
          opening = null
        }
        resolve(r.result)
      }
      r.onerror = () => {
        opening = null
        reject(r.error)
      }
    })
  return opening
}
function get<T>(s: IDBObjectStore, key: string): Promise<T | undefined> {
  return new Promise((ok, bad) => {
    const r = s.get(key)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => bad(r.error)
  })
}
function done(tx: IDBTransaction) {
  return new Promise<void>((ok, bad) => {
    tx.oncomplete = () => ok()
    tx.onabort = tx.onerror = () => bad(tx.error ?? Error('conflict'))
  })
}
export async function restore(): Promise<{ match: Match | null; rating: Rating }> {
  const db = await open(),
    s = db.transaction('records').objectStore('records'),
    [id, rating] = await Promise.all([get<string>(s, 'active'), get<Rating>(s, 'rating')])
  const m = id ? await get<Match>(s, 'match/' + id) : undefined
  return { match: m && valid(m.state) ? m : null, rating: rating ?? emptyRating }
}
export async function archive(): Promise<Match[]> {
  const db = await open(),
    s = db.transaction('records').objectStore('records')
  const list = await new Promise<Match[]>((resolve, reject) => {
    const request = s.getAll(IDBKeyRange.bound('match/', 'match/\uffff'))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return list.filter((m) => m && valid(m.state)).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
}
export async function activate(id: string): Promise<Match> {
  const db = await open(),
    tx = db.transaction('records', 'readwrite'),
    finished = done(tx),
    s = tx.objectStore('records')
  const match = await get<Match>(s, 'match/' + id)
  if (!match || !valid(match.state)) {
    await finished
    throw Error('missingMatch')
  }
  s.put(id, 'active')
  await finished
  return match
}
export async function persist(m: Match, expected: number | null): Promise<Rating> {
  const db = await open(),
    tx = db.transaction('records', 'readwrite'),
    finished = done(tx),
    s = tx.objectStore('records')
  const [previous, storedRating, receipt, active] = await Promise.all([
    get<Match>(s, 'match/' + m.id),
    get<Rating>(s, 'rating'),
    get<number>(s, 'settled/' + m.id),
    get<string>(s, 'active'),
  ])
  if ((previous?.revision ?? null) !== expected || (expected !== null && active !== m.id)) {
    tx.abort()
    await finished
    throw Error('conflict')
  }
  let rating = storedRating ?? emptyRating
  if (m.mode === 'rated' && m.state.result && receipt === undefined) {
    const winner = m.state.result.winner,
      score = winner === null ? 0.5 : winner === m.human ? 1 : 0,
      expectedScore = 1 / (1 + 10 ** ((200 + m.level * 200 - rating.value) / 400)),
      value = Math.max(100, rating.value + 32 * (score - expectedScore))
    rating = {
      value,
      best: Math.max(value, rating.best),
      w: rating.w + Number(score === 1),
      d: rating.d + Number(score === 0.5),
      l: rating.l + Number(score === 0),
    }
    s.put(rating, 'rating')
    s.put(value, 'settled/' + m.id)
  }
  s.put({ ...m, updatedAt: Date.now() }, 'match/' + m.id)
  s.put(m.id, 'active')
  await finished
  return rating
}
