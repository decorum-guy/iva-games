import type { OnlineSession, OnlineSnapshot } from './protocol'

export function sameSession(a: OnlineSession | null, b: OnlineSession): boolean {
  return a?.roomId === b.roomId && a.token === b.token && a.side === b.side
}
/** Every asynchronous source passes through this gate, including command retries. */
export function adoptSnapshot(
  current: OnlineSnapshot | null,
  next: OnlineSnapshot,
  requested: OnlineSession,
  active: OnlineSession | null,
): OnlineSnapshot | null {
  if (
    !sameSession(active, requested) ||
    next.roomId !== requested.roomId ||
    next.side !== requested.side ||
    !Number.isSafeInteger(next.revision) ||
    next.revision < 0
  )
    return current
  if (current?.roomId === next.roomId && current.revision > next.revision) return current
  return next
}
