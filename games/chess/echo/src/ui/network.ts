import { valid } from '../core/echo.ts'
import type { State } from '../core/echo.ts'
import type { Side } from '../core/position.ts'
export interface Seat {
  roomId: string
  token: string
}
export interface Snapshot {
  roomId: string
  revision: number
  side: Side
  status: 'waiting' | 'playing' | 'finished'
  state: State
  players: { white: { name: string }; black: { name: string } | null }
}
export const roomPattern = /^[A-Za-z0-9_-]{16,80}$/
export function credential() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
export const roomTimeoutMs = 6500
export async function room(path: string, token: string, body?: unknown, signal?: AbortSignal): Promise<Snapshot> {
  const response = await fetch('/api/echo/rooms' + path, {
    method: body === undefined ? 'GET' : 'POST',
    signal: signal ?? AbortSignal.timeout(roomTimeoutMs),
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const value = await response.json()
  if (!response.ok) throw Error(typeof value.error === 'string' ? value.error : 'connection')
  if (value.protocol !== 'echo-online-v1' || !valid(value.state) || !roomPattern.test(value.roomId))
    throw Error('protocol')
  return value as Snapshot
}
export function readSeat(): Seat | null {
  try {
    const s = JSON.parse(localStorage.getItem('echo.seat') ?? 'null')
    return s && roomPattern.test(s.roomId) && /^[A-Za-z0-9_-]{43}$/.test(s.token) ? s : null
  } catch {
    return null
  }
}
