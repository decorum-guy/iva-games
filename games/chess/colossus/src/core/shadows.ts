import { bossCells, hashSeed, isSquare, rank, shift, shuffled, unitAt } from './geometry';
import type { Difficulty, GameState } from './types';

export const SHADOW_KING_DAMAGE = 3;
export const SHADOW_WAVE_CHANCE: Record<Difficulty, number> = { initiate: .10, knight: .18, veteran: .25, abyss: .32 };
export const SHADOW_CAP: Record<Difficulty, number> = { initiate: 1, knight: 1, veteran: 2, abyss: 3 };

/** A black pawn attacks toward rank 1, checking the a-file side first. */
export function shadowThreats(square: number): number[] {
  return [shift(square, -1, -1), shift(square, 1, -1)].filter((cell): cell is number => cell !== null);
}

/** Only an authoritative, newly started non-Pulsar encounter draws a wave.
 * Channels are independent from decks, boss targeting and all prior rounds. */
export function declareShadows(state: GameState): void {
  if (state.shadowPawns === undefined || !state.secret) return;
  state.shadowPawns = [];
  const key = `${state.secret.runSeed}/${state.campaignIndex}/${state.boss.id}/${state.round}/shadows`;
  // Mix the hashed channel before scaling to [0,1). Nearby seeds should not yield clusters.
  const roll = (channel: string) => {
    let n = hashSeed(key + '/' + channel);
    n = Math.imul(n ^ n >>> 16, 0x85ebca6b);
    n = Math.imul(n ^ n >>> 13, 0xc2b2ae35);
    return ((n ^ n >>> 16) >>> 0) / 0x100000000;
  };
  if (roll('wave') >= SHADOW_WAVE_CHANCE[state.difficulty]) return;
  const cap = SHADOW_CAP[state.difficulty];
  let count = 1;
  while (count < cap && roll('extra' + count) < .5) count++;
  const body = bossCells(state.boss);
  const candidates = Array.from({ length: 56 }, (_, n) => n + 8).filter(cell =>
    !body.includes(cell) && !unitAt(state, cell) && shadowThreats(cell).some(target => unitAt(state, target)));
  const covered = new Set<number>();
  for (const cell of shuffled(candidates, hashSeed(key + '/squares'))) {
    const targets = shadowThreats(cell);
    if (targets.some(target => covered.has(target))) continue;
    state.shadowPawns.push(cell);
    for (const target of targets) covered.add(target);
    if (state.shadowPawns.length === count) break;
  }
}

export function validShadows(state: GameState): boolean {
  const pawns = state.shadowPawns;
  if (pawns === undefined) return true;
  if (state.mode === 'tutorial' || state.boss.id === 'pulsar' || !Array.isArray(pawns)
    || pawns.length > SHADOW_CAP[state.difficulty] || new Set(pawns).size !== pawns.length) return false;
  const covered = new Set<number>(), body = bossCells(state.boss);
  for (const cell of pawns) {
    if (!isSquare(cell) || rank(cell) === 0 || body.includes(cell) || unitAt(state, cell)) return false;
    for (const target of shadowThreats(cell)) {
      if (covered.has(target)) return false;
      covered.add(target);
    }
  }
  return true;
}
