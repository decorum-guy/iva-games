import { previewResponse } from './bosses';
import { cloneGame, hitUnits, resolveResponse } from './combat';
import { UNIT_HP } from './data';
import { eclipseAnnounced, pulse, pulseCells } from './eclipse';
import { applyAction } from './game';
import { unitAt } from './geometry';
import type { Action, Actor, GameState, Unit } from './types';

interface Range { min: number; max: number }
export interface Loss extends Range {
  // min/max and hits describe potential damage after protection, not the HP bar.
  hpLost: Range;
  captured: boolean;
  hits: number[][];
  absorbed: number;
  protected: boolean;
}

export type LossMap = Partial<Record<number, Loss>>;

// Only the measured piece stays on the board through a lethal hit. Reserve this
// packet's damage so the normal resolver logs its full amount after protection.
// Remove the reserve immediately: the nonlethal eclipse must see real HP.
function measureHits(piece: Unit): typeof hitUnits {
  return (state, targets, damage, ...args) => {
    const measuring = targets.includes(piece) && piece.hp > 0;
    if (measuring) piece.hp += damage;
    hitUnits(state, targets, damage, ...args);
    if (measuring) piece.hp = Math.max(1, piece.hp - damage);
  };
}

// Never resolve a secret here. Evaluate each public eclipse direction separately.
function simulate(state: GameState, diagonal?: boolean, targetId?: string) {
  const next = cloneGame(state);
  next.secret = null;
  next.events = [];
  const target = targetId === undefined ? undefined : next.units.find(u => u.id === targetId);
  resolveResponse(next, next.intent, diagonal === undefined ? undefined : s => pulse(s, diagonal),
    target && measureHits(target));
  return next;
}

function outcomes(state: GameState) {
  return eclipseAnnounced(state) ? [simulate(state, false), simulate(state, true)] : [simulate(state)];
}

function range(values: number[]): Range {
  return { min: Math.min(...values), max: Math.max(...values) };
}

function loss(state: GameState, unit: Unit, results: GameState[]): Loss {
  const hpLost = results.map(next => unit.hp - next.units.find(u => u.id === unit.id)!.hp);
  const captured = results.some(next => next.events.some(e => e.key === 'shadow-capture' && e.unitId === unit.id));
  const packets = results.map((next, index) => {
    // Replaying all victims as survivors together would keep dead blockers in
    // other pieces' paths. A shadow capture is removal, not a damage packet.
    const measured = !captured && hpLost[index] === unit.hp
      ? simulate(state, results.length === 2 ? index === 1 : undefined, unit.id)
      : next;
    return measured.events.filter(e => e.unitId === unit.id && e.type === 'damage');
  });
  const hits = packets.map(list => list.map(e => e.amount ?? 0));
  return {
    ...range(hits.map(list => list.reduce((sum, damage) => sum + damage, 0))),
    hpLost: range(hpLost), hits, captured,
    absorbed: Math.max(...packets.map(list => list.reduce((sum, e) => sum + (e.absorbed ?? 0), 0))),
    protected: !!unit.invulnerable,
  };
}

/** For unoccupied squares, price a fresh unshielded king standing there. The real
 * resolver tests ray interception, movement dependencies, pushes and simultaneous
 * packets. A legal destination instead prices the actual piece with its effects. */
export function boardForecast(state: GameState, moves: Action[] = [], actor: Actor = 'solo') {
  const cells: LossMap = {};
  const pieces: Partial<Record<string, Loss>> = {};
  if (state.phase !== 'army' || state.mustDiscard) return { cells, pieces, lethal: false };
  const predicted = previewResponse(state);
  const results = eclipseAnnounced(state) ? outcomes(state) : [predicted.state];
  const king = state.units.find(u => u.type === 'K')!;
  const threats = new Set(predicted.threatenedCells);
  if (eclipseAnnounced(state)) for (const axis of [false, true]) {
    for (const cell of pulseCells(state, axis)) threats.add(cell);
  }
  for (const unit of state.units) if (unit.square !== null) {
    const entry = loss(state, unit, results);
    pieces[unit.id] = entry;
    if (threats.has(unit.square) || entry.hits.some(h => h.length) || entry.captured) cells[unit.square] = entry;
  }
  for (const square of threats) {
    if (cells[square]) continue;
    const visitor: Unit = { ...king, id: 'forecast', hp: UNIT_HP.K, square, burn: undefined, invulnerable: 0, shield: 0 };
    const occupied = { ...state, units: [...state.units, visitor] };
    cells[square] = loss(occupied, visitor, outcomes(occupied));
  }
  const priced = new Set<number>();
  for (const move of moves) {
    const to = move.type === 'move' || move.type === 'card' ? move.to : move.type === 'attack' ? move.retreat : undefined;
    if (to === undefined || priced.has(to)) continue;
    priced.add(to);
    const after = applyAction(state, move, actor);
    const arriving = unitAt(after, to);
    if (!arriving) continue;
    const entry = loss(after, arriving, outcomes(after));
    if (cells[to] || entry.captured || entry.max || entry.hits.some(h => h.length)) cells[to] = entry;
  }
  // Suppress a redundant prompt for either possible lethal reply without
  // using the server's choice of axis or pre-empting the actual result.
  const lethal = results.some(next => next.outcome?.winner === 'boss');
  return { cells, pieces, lethal };
}
