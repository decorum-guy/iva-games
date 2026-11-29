import { advanceHotel } from '../engine';
import type { HotelState } from '../types';

/** Preserve elapsed foreground time even when rendering or the event loop is slow.
 * Explicit pause/visibility/lifecycle transitions reset the baseline instead of
 * guessing that any long interval means the user left the game.
 */
export class PracticeClock {
  private previous: number | null = null;
  private advancing = false;

  reset(now: number): void {
    this.previous = now;
    this.advancing = false;
  }

  sample(now: number, active: boolean): { simulationMs: number; animationSeconds: number } {
    const delta = this.previous === null ? 0 : Math.max(0, now - this.previous);
    this.previous = now;
    const simulationMs = active && this.advancing ? delta : 0;
    this.advancing = active;
    return { simulationMs, animationSeconds: Math.min(0.1, delta / 1000) };
  }
}

/** Catch up the current phase in bounded physics steps, then let its next screen
 * render. A long foreground stall must not skip the result or consume a briefing.
 */
export function advancePractice(state: HotelState, elapsedMs: number): void {
  if (
    !Number.isFinite(elapsedMs) ||
    elapsedMs <= 0 ||
    state.phase === 'briefing' ||
    state.phase === 'finished'
  )
    return;
  const phaseId = state.phaseId;
  for (let remaining = elapsedMs; remaining > 0 && state.phaseId === phaseId; remaining -= 250)
    advanceHotel(state, Math.min(250, remaining));
}
