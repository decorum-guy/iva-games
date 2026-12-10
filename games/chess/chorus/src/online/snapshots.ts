import { validateState } from "../core";
import type { Session, Snapshot } from "./protocol";
export function sameSession(a: Session | null, b: Session | null): boolean {
  return (
    !!a &&
    !!b &&
    a.roomId === b.roomId &&
    a.token === b.token &&
    a.side === b.side
  );
}
/** A late GET may finish after a command response or after switching rooms.
 * Every response goes through this gate; revision alone cannot identify a seat. */
export function adoptSnapshot(
  current: Snapshot | null,
  next: Snapshot,
  request: Session,
  active: Session | null,
): Snapshot | null {
  if (
    !sameSession(request, active) ||
    next.roomId !== request.roomId ||
    next.side !== request.side ||
    !Number.isSafeInteger(next.revision) ||
    next.revision < 0 ||
    !validateState(next.state)
  )
    return current;
  if (
    current?.roomId === next.roomId &&
    current.side === next.side &&
    next.revision <= current.revision
  )
    return current;
  return next;
}
