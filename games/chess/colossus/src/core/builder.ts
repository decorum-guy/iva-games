import { BOSSES, DIFFICULTIES } from './data';
import { bossCells, isSquare, rank } from './geometry';
import type { BossId, DeploymentPiece, Difficulty, HuntBossId, Seat, UnitType } from './types';

export const BUILDER_PRICES: Record<UnitType, number> = { K: 0, Q: 6, R: 4, B: 3, N: 3, P: 1 };
export const BUILDER_CAPS: Record<UnitType, number> = { K: 1, Q: 1, R: 2, B: 4, N: 2, P: 4 };
export const BUILDER_BUDGET: Record<Difficulty, number> = { initiate: 20, knight: 17, veteran: 15, abyss: 14 };
// The Spire and Oracle already deal more damage to a depleted army through multiple lines.
const mobileDuelists = (boss: BossId) => boss === 'spire' || boss === 'oracle';
export function builderBudget(boss: BossId, difficulty: Difficulty): number {
  if (boss === 'pulsar' || difficulty === 'initiate' || difficulty === 'knight') return BUILDER_BUDGET[difficulty];
  if (difficulty === 'veteran') return mobileDuelists(boss) ? 13 : 12;
  return mobileDuelists(boss) ? 10 : 9;
}

export function builderPressure(boss: BossId, difficulty: Difficulty) {
  if (boss === 'pulsar' || difficulty === 'initiate' || difficulty === 'knight') return { healthPercent: 100, extraDamage: 0 };
  if (difficulty === 'veteran') return { healthPercent: mobileDuelists(boss) ? 150 : 165, extraDamage: 3 };
  return { healthPercent: mobileDuelists(boss) ? 150 : 190, extraDamage: 3 };
}

export function bossMaxHealth(boss: BossId, difficulty: Difficulty, builder: boolean): number {
  const scale = DIFFICULTIES[difficulty];
  const percent = builder ? builderPressure(boss, difficulty).healthPercent : 100;
  return Math.ceil(BOSSES[boss].hp * scale.numerator * percent / (scale.denominator * 100));
}

// Every bought unit can eventually promote, even if a boss pushes the final pawn to rank eight.
export const BUILDER_MAX_PURCHASES = BUILDER_CAPS.Q + BUILDER_CAPS.R + BUILDER_CAPS.B + BUILDER_CAPS.N;

export function defaultBuilderDeployment(): DeploymentPiece[] {
  return [{ type: 'K', square: 4 }];
}
export function builderCost(deployment: readonly DeploymentPiece[]): number {
  return deployment.reduce((total, piece) => total + BUILDER_PRICES[piece.type], 0);
}
function inZone(type: UnitType, square: number): boolean {
  return rank(square) <= 2 && (type !== 'P' || rank(square) >= 1);
}
export function builderCanPlace(type: UnitType, square: number, boss: HuntBossId): boolean {
  return isSquare(square) && inZone(type, square) && !bossCells({ id: boss, anchor: BOSSES[boss].anchor }).includes(square);
}
type BuilderError = 'army' | 'king' | 'empty' | 'square' | 'occupied' | 'zone' | 'cap' | 'budget';

export function builderErrors(value: unknown, boss: HuntBossId, difficulty: Difficulty): BuilderError[] {
  if (!Array.isArray(value) || value.length > 64) return ['army'];
  const errors = new Set<BuilderError>();
  const counts: Record<UnitType, number> = { K: 0, Q: 0, R: 0, B: 0, N: 0, P: 0 };
  const occupied = new Set(bossCells({ id: boss, anchor: BOSSES[boss].anchor }));
  let spent = 0;
  for (const piece of value) {
    if (!piece || typeof piece !== 'object' || typeof piece.type !== 'string' || !Object.hasOwn(BUILDER_PRICES, piece.type) || Object.keys(piece).some(key => key !== 'type' && key !== 'square')) return ['army'];
    const { type, square } = piece as DeploymentPiece;
    counts[type]++;
    spent += BUILDER_PRICES[type];
    if (!isSquare(square)) errors.add('square');
    else {
      if (!inZone(type, square)) errors.add('zone');
      if (occupied.has(square)) errors.add('occupied');
      occupied.add(square);
    }
    if (counts[type] > BUILDER_CAPS[type]) errors.add('cap');
  }
  if (counts.K !== 1) errors.add('king');
  if (value.length - counts.K > BUILDER_MAX_PURCHASES) errors.add('cap');
  if (spent > builderBudget(boss, difficulty)) errors.add('budget');
  return [...errors];
}

export function builderHomes(deployment: readonly DeploymentPiece[]) {
  // IDs and seats are stable even if a player places the same army in a different order.
  const sorted = [...deployment].sort((a, b) => Number(b.type === 'K') - Number(a.type === 'K') || a.square - b.square);
  return sorted.map(({ type, square }, index): readonly [string, UnitType, number, Seat] => [
    type === 'K' ? 'king' : 'built-' + square, type, square, index % 2 === 0 ? 'A' : 'B',
  ]);
}

export function builderPulsarStyle(deployment: readonly DeploymentPiece[]) {
  if (deployment.filter(p => p.type === 'N').length >= 2) return 'knight';
  if (deployment.filter(p => p.type === 'B').length >= 2) return 'diagonal';
  if (deployment.filter(p => p.type === 'R').length >= 2) return 'file';
  return 'mixed';
}
