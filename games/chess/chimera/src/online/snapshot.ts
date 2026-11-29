import type { RoomSnapshot } from "./protocol";

/** A delayed poll must never undo an accepted command or restore a departed room. */
export function adoptSnapshot(
  current: RoomSnapshot | null,
  incoming: RoomSnapshot,
  activeRoomId: string | null,
): RoomSnapshot | null {
  if (incoming.roomId !== activeRoomId) return current;
  if (
    current?.roomId === incoming.roomId &&
    incoming.revision <= current.revision
  )
    return current;
  return incoming;
}
