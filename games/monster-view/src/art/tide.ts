// Wall time animates the shore while waiting. During a walk we consume
// film time instead. Never add that same interval again in the idle loop.
export function harbourClock() {
  let wall = 0, film = -1, anchor = 0, elapsed = 0
  return (now: number, time: number, reduced: boolean) => {
    if (!reduced) {
      if (time >= 0) {
        if (film < 0 || time < film) anchor = elapsed - time
        elapsed = anchor + time
      } else if (wall && film < 0) elapsed += Math.min(80, Math.max(0, now - wall))
    }
    wall = now
    film = reduced ? -1 : time
    return elapsed
  }
}
