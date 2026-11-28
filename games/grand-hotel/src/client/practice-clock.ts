/** Local simulation must not slow down merely because rendering drops below
 * ten frames per second. Foreground stalls up to one second are consumed in
 * bounded engine steps. A hidden/paused tab or a suspended process discards
 * its gap instead of fast-forwarding the match when the guest returns.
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
    const simulationMs = active && this.advancing && delta <= 1000 ? delta : 0;
    this.advancing = active;
    return { simulationMs, animationSeconds: Math.min(0.1, delta / 1000) };
  }
}
