import { useEffect, useState } from 'react'
import { GRACE } from '../engine'

// A phone's local wall clock can be minutes ahead. Only the server can
// accept a cover request. The HTTP date is rounded down to whole seconds.
export const coverSeconds = (opened: number, now: number, difference: number) =>
  Math.max(0, Math.min(GRACE / 1000, Math.ceil((opened + GRACE - now - difference) / 1000)))

export function useRoomClock(online: boolean) {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    if (!online) return
    let current: AbortController | undefined
    const sync = async () => {
      if (document.hidden) return
      current?.abort()
      const controller = (current = new AbortController())
      try {
        const r = await fetch('/games/nightline', {
          method: 'HEAD',
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        })
        const at = Date.parse(r.headers.get('Date') ?? '')
        if (r.ok && Number.isFinite(at) && !controller.signal.aborted) setOffset(at - Date.now())
      } catch {
        /* The room can still use the local clock offline. */
      }
    }
    void sync()
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      current?.abort()
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [online])
  return online ? offset : 0
}
