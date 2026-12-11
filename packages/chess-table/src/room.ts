import { useCallback, useEffect, useRef, useState } from 'react'
import type { Side } from '@chess-2/engine-sdk/geometry'

type Seat = { roomId: string; token: string }
type PendingCommand = { commandId: string; expectedRevision: number; command: unknown }
const transient = (error: string) => ['connection', 'serverError', 'rateLimited'].includes(error)
export type Snapshot<View> = {
  roomId: string; side: Side; revision: number; status: 'waiting' | 'playing' | 'finished'
  state: View; players: Record<Side, { name: string } | null>; rematch?: Side[]
}
const roomPattern = /^[A-Za-z0-9_-]{16,80}$/
const credential = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
export function invite(roomId: string) {
  const url = new URL(location.pathname, location.origin)
  url.searchParams.set('room', roomId)
  return url.href
}
export function read<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback }
  catch { return fallback }
}
export function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { return false }
}
function roomQuery() { return new URLSearchParams(location.search).get('room') }
function replaceInvite(id: string | null) {
  const url = new URL(location.href)
  if (id === null) url.searchParams.delete('room')
  else url.searchParams.set('room', id)
  history.replaceState(history.state, '', url.href)
}
function message(error: unknown) {
  if (error instanceof TypeError || (error instanceof DOMException && ['TimeoutError', 'AbortError'].includes(error.name))) return 'connection'
  return error instanceof Error ? error.message : 'connection'
}
export function useRoom<View>(game: string, valid: (value: unknown) => value is View) {
  const prefix = 'iva-table.' + game
  const known = (id: string) => read<Seat | null>(prefix + '.seat.' + id, null)
  const [direct, setDirect] = useState(roomQuery)
  const [seat, setSeat] = useState<Seat | null>(() => {
    const id = roomQuery() ?? read<string>(prefix + '.active', '')
    return roomPattern.test(id) ? read<Seat | null>(prefix + '.seat.' + id, null) : null
  })
  const [snapshot, setSnapshot] = useState<Snapshot<View> | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = useRef(seat)
  const flight = useRef(false)
  const pending = useRef<{ roomId: string; envelope: PendingCommand } | null>(null)
  const pendingFor = useCallback((roomId: string) => pending.current?.roomId === roomId
    ? pending.current.envelope : read<PendingCommand | null>(prefix + '.pending.' + roomId, null), [prefix])
  const request = useCallback(async (path: string, token: string, body?: unknown): Promise<Snapshot<View>> => {
    const response = await fetch('/api/' + game + '/rooms' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(6500),
    })
    const payload = await response.json().catch((failure: unknown) => {
      if (failure instanceof SyntaxError) return undefined
      throw failure
    })
    if (!response.ok) throw new Error(typeof payload?.error === 'string' ? payload.error : 'connection')
    if (payload?.protocol !== game + '-online-v1' || !roomPattern.test(payload.roomId)
      || !Number.isSafeInteger(payload.revision) || payload.revision < 0 || !['white', 'black'].includes(payload.side)
      || !['waiting', 'playing', 'finished'].includes(payload.status) || !valid(payload.state)) throw new Error('protocolMismatch')
    return payload as Snapshot<View>
  }, [game, valid])
  const accept = useCallback((received: Snapshot<View>) => {
    if (current.current?.roomId === received.roomId) setSnapshot(old =>
      old?.roomId === received.roomId && old.revision >= received.revision ? old : received,
    )
  }, [])
  const deliver = useCallback(async (player: Seat, envelope: PendingCommand) => {
    const key = prefix + '.pending.' + player.roomId
    const clear = () => {
      if (pending.current?.envelope.commandId === envelope.commandId) pending.current = null
      if (read<PendingCommand | null>(key, null)?.commandId === envelope.commandId) write(key, null)
    }
    try {
      const result = await request('/' + player.roomId + '/commands', player.token, envelope)
      clear()
      return result
    } catch (failure) {
      if (!transient(message(failure))) clear()
      throw failure
    }
  }, [prefix, request])
  useEffect(() => {
    if (!seat) return
    let disposed = false
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      let terminal = false
      try {
        const unconfirmed = pendingFor(seat.roomId)
        const received = unconfirmed && !flight.current
          ? await deliver(seat, unconfirmed) : await request('/' + seat.roomId, seat.token)
        if (!disposed && current.current?.roomId === seat.roomId) {
          accept(received)
          if (!pendingFor(seat.roomId)) setError(old => transient(old) || old === 'staleRevision' ? '' : old)
        }
      } catch (failure) {
        const status = message(failure)
        terminal = ['roomMissing', 'guestRequired', 'notYourSeat', 'protocolMismatch'].includes(status)
        if (!disposed) setError(status)
      } finally {
        if (!disposed && !terminal) timer = setTimeout(poll, 1200)
      }
    }
    void poll()
    return () => { disposed = true; clearTimeout(timer) }
  }, [request, seat, accept, deliver, pendingFor])

  async function connect(id?: string, label?: string, profile?: string) {
    if (flight.current) return false
    if (id !== undefined && !roomPattern.test(id)) { setError('roomMissing'); return false }
    flight.current = true
    setBusy(true)
    try {
      const storageKey = prefix + '.connect.' + (id ?? (profile ? 'create.' + profile : 'create'))
      const previous = id ? known(id) : null
      const token = previous?.token ?? read<string>(storageKey, '')
      const bearer = token || credential()
      write(storageKey, bearer)
      const result = await request(id ? '/' + id + '/join' : '', bearer, {
        name: label, ...(!id && profile ? { profile } : {}),
      })
      const next = { roomId: result.roomId, token: bearer }
      write(prefix + '.seat.' + result.roomId, next)
      write(prefix + '.active', result.roomId)
      try { localStorage.removeItem(storageKey) } catch { /* The active seat is still usable in memory. */ }
      current.current = next
      setSeat(next)
      setSnapshot(result)
      setDirect(result.roomId)
      replaceInvite(result.roomId)
      setError('')
      return true
    } catch (failure) {
      setError(message(failure))
      return false
    } finally { flight.current = false; setBusy(false) }
  }

  async function submit(action: unknown) {
    if (flight.current || !seat || !snapshot || snapshot.roomId !== seat.roomId) return false
    flight.current = true
    setBusy(true)
    const existing = pendingFor(seat.roomId)
    const attempt = existing ?? { expectedRevision: snapshot.revision, commandId: credential(), command: action }
    if (!existing) {
      pending.current = { roomId: seat.roomId, envelope: attempt }
      write(prefix + '.pending.' + seat.roomId, attempt)
    }
    try {
      accept(await deliver(seat, attempt))
      setError('')
      return true
    } catch (failure) {
      setError(message(failure))
      return false
    } finally { flight.current = false; setBusy(false) }
  }

  function exit() { setDirect(null); replaceInvite(null); setError('') }
  return { direct, seat, snapshot, busy, error, connect, submit, exit }
}
