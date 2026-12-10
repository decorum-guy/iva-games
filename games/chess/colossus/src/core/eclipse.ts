import { hitUnits } from './combat';
import { DIAGONAL, ORTHOGONAL, hashSeed, ray } from './geometry';
import type { GameState } from './types';

export function eclipseAnnounced(state: GameState): boolean {
  return (state.mode === 'builder' || state.mode === 'hunt' && !!state.formation) && state.boss.id === 'pulsar' && state.round === 7
    && state.phase === 'army' && !state.mustDiscard;
}

/** Called only when the army commits its turn, before resolving the announced jump. */
export function resolveEclipse(state: GameState): void {
  if (!eclipseAnnounced(state) || !state.secret) return;
  const diagonal = (hashSeed(state.secret.runSeed + ':eclipse') >>> 8) % 2 === 1;
  const axes = diagonal ? DIAGONAL : ORTHOGONAL;
  const cells = axes.flatMap(axis => ray(state.boss.anchor, axis, 3));
  state.events.push({ type: 'eclipse', key: diagonal ? 'diagonal' : 'cross', from: state.boss.anchor, cells });
  for (const unit of state.units) {
    if (unit.square === null || !cells.includes(unit.square)) continue;
    // The pulse can break shields, but always leaves at least one HP by itself.
    hitUnits(state, [unit], Math.min(2, unit.shield + unit.hp - 1));
  }
}
