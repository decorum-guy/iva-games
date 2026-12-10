/** Only values read together from the visible Ballet controls and HUD. */
export interface BalletSnapshot {
  slots: string[];
  remainingSeconds: number;
  stage: 'plan' | 'execute';
  gameName: string;
  roundLabel: string;
}

/** The public rules give each cycle 8 seconds to plan and 7 to execute.
 * The HUD displays ceil(duration - elapsed), so its integer countdown identifies
 * the cycle without reading engine state. Reject ambiguous boundary snapshots.
 */
export function balletCycle(snapshot: BalletSnapshot | null, duration: number): number | null {
  if (!snapshot || !Number.isInteger(duration / 15) || duration <= 0 ||
      !Number.isInteger(snapshot.remainingSeconds) || snapshot.remainingSeconds <= 0 ||
      snapshot.remainingSeconds > duration || !snapshot.gameName.trim() || !snapshot.roundLabel.trim() ||
      snapshot.slots.length !== 4 || snapshot.slots.some(value => !value.trim())) return null;
  const empty = snapshot.slots.indexOf('·');
  if (empty >= 0 && snapshot.slots.slice(empty).some(value => value !== '·')) return null;
  const elapsedWholeSeconds = duration - snapshot.remainingSeconds;
  const stage = elapsedWholeSeconds % 15 < 8 ? 'plan' : 'execute';
  if (snapshot.stage !== stage) return null;
  return Math.floor(elapsedWholeSeconds / 15);
}

/** One ordinary click either appends to this cycle, or is delivered after the
 * next planning window opens and fills its first slot. No other change is an ACK.
 */
export function balletCommandAcknowledged(
  before: BalletSnapshot | null, after: BalletSnapshot | null, chosen: string, duration: number,
): boolean {
  const previousCycle = balletCycle(before, duration), currentCycle = balletCycle(after, duration);
  if (!before || !after || previousCycle === null || currentCycle === null ||
      before.stage !== 'plan' || !chosen.trim() || chosen === '·' ||
      after.gameName !== before.gameName || after.roundLabel !== before.roundLabel ||
      after.remainingSeconds > before.remainingSeconds) return false;
  const next = before.slots.indexOf('·');
  if (next < 0) return false;
  const expected = currentCycle === previousCycle
    ? before.slots.map((value, index) => index === next ? chosen : value)
    : currentCycle === previousCycle + 1 ? [chosen, '·', '·', '·'] : null;
  return !!expected && after.slots.every((value, index) => value === expected[index]);
}
