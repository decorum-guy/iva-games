import { useCallback, useEffect, useRef, useState } from 'react'
import { credential, readSeat, room, roomPattern, roomTimeoutMs } from './network'
import type { Seat, Snapshot } from './network'
export default function useRoom() {
  const [seat, setSeat] = useState<Seat | null>(readSeat),
    [snap, setSnap] = useState<Snapshot | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const current = useRef(seat),
    flight = useRef(false),
    retry = useRef<{ roomId: string; revision: number; id: string; key: string } | null>(null)
  current.current = seat
  const accept = useCallback((v: Snapshot) => {
    if (current.current?.roomId === v.roomId)
      setSnap((old) => (old?.roomId === v.roomId && old.revision >= v.revision ? old : v))
  }, [])
  useEffect(() => {
    if (!seat) return
    const { roomId, token } = seat
    let timer: ReturnType<typeof setTimeout>
    let active: AbortController | undefined
    async function poll() {
      clearTimeout(timer)
      active?.abort()
      const read = new AbortController()
      active = read
      const deadline = setTimeout(() => read.abort(), roomTimeoutMs)
      let finished = false
      try {
        const view = await room('/' + roomId, token, undefined, read.signal)
        if (active === read) {
          accept(view)
          finished = view.status === 'finished'
          setError('')
        }
      } catch (failure) {
        if (active === read) setError(failure instanceof Error && !read.signal.aborted ? failure.message : 'connection')
      } finally {
        clearTimeout(deadline)
        if (active === read) {
          active = undefined
          if (!finished) timer = setTimeout(poll, 1000)
        }
      }
    }
    function resume() {
      if (!document.hidden) void poll()
    }
    void poll()
    window.addEventListener('online', resume)
    window.addEventListener('pageshow', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', resume)
      document.removeEventListener('visibilitychange', resume)
      clearTimeout(timer)
      active?.abort()
      active = undefined
    }
  }, [seat, accept])
  async function connect(id?: string) {
    if (flight.current || (id && !roomPattern.test(id))) {
      if (id && !roomPattern.test(id)) setError('roomMissing')
      return false
    }
    flight.current = true
    setBusy(true)
    try {
      const key = 'echo.connect.' + (id ?? 'create'),
        remembered = id ? localStorage.getItem('echo.seat.' + id) : null,
        token = remembered ?? sessionStorage.getItem(key) ?? credential()
      sessionStorage.setItem(key, token)
      const result = id && remembered ? await room('/' + encodeURIComponent(id), token) : await room(id ? '/' + encodeURIComponent(id) + '/join' : '', token, {
        name: id ? 'Black' : 'White',
      })
      const next = { roomId: result.roomId, token }
      if (current.current) localStorage.setItem('echo.seat.' + current.current.roomId, current.current.token)
      localStorage.setItem('echo.seat.' + next.roomId, token)
      localStorage.setItem('echo.seat', JSON.stringify(next))
      sessionStorage.removeItem(key)
      current.current = next
      setSeat(next)
      setSnap(result)
      retry.current = null
      setError('')
      return result
    } catch (e) {
      setError(e instanceof Error ? e.message : 'connection')
      return false
    } finally {
      flight.current = false
      setBusy(false)
    }
  }
  async function command(action: unknown) {
    if (!seat || !snap || flight.current) return false
    flight.current = true
    setBusy(true)
    const key = JSON.stringify(action),
      prev = retry.current
    const attempt =
      prev?.roomId === seat.roomId && prev.key === key && prev.revision === snap.revision
        ? prev
        : { roomId: seat.roomId, revision: snap.revision, id: crypto.randomUUID(), key }
    retry.current = attempt
    try {
      const v = await room('/' + seat.roomId + '/commands', seat.token, {
        expectedRevision: attempt.revision,
        commandId: attempt.id,
        command: action,
      })
      accept(v)
      retry.current = null
      setError('')
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'connection')
      return false
    } finally {
      flight.current = false
      setBusy(false)
    }
  }
  return { seat, snap, error, busy, connect, command }
}
