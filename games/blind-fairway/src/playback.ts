import type { Beat, View } from './rules'

// A single end-turn can emit more than five events. Drop stale *turns* on
// reconnect, never part of the last clash. The full log remains available.
export function pendingBeats(pending: Beat[], previous: View, next: View) {
  return pending
    .concat(next.log.slice(previous.log.length))
    .filter((b) => b.fight === next.fight && b.turn >= next.turn - 1)
}
