import { previewResponse } from './bosses';
import { cloneGame, resolveResponse } from './combat';
import { UNIT_HP } from './data';
import { eclipseAnnounced, pulse, pulseCells } from './eclipse';
import { applyAction } from './game';
import { unitAt } from './geometry';
import type { Action, Actor, GameState, Unit } from './types';

export interface Loss {
  min: number;
  max: number;
  captured: boolean;
  // Actual HP hit packets, in response order. An eclipse has two public possibilities.
  hits: number[][];
  absorbed: number;
  protected: boolean;
}

export type LossMap = Partial<Record<number, Loss>>;

// Never resolve a secret here. Knowing the chosen axis would disclose the private draw.
// In particular, the pulse may consume a shield before a later hit ignites its target.
function outcomes(state: GameState) {
  const run = (diagonal?: boolean) => {
    const next = cloneGame(state);
    next.secret = null;
    next.events = [];
    resolveResponse(next, next.intent, diagonal === undefined ? undefined : s => pulse(s, diagonal));
    return next;
  };
  return eclipseAnnounced(state) ? [run(false), run(true)] : [run()];
}

function loss(unit: Unit, results: GameState[]): Loss {
  const damage = results.map(next => unit.hp - next.units.find(u => u.id === unit.id)!.hp);
  const hits = results.map(next => next.events.filter(e => e.unitId === unit.id && e.type === 'damage'));
  return {
    min: Math.min(...damage), max: Math.max(...damage),
    hits: hits.map(list => list.map(e => e.amount ?? 0)),
    absorbed: Math.max(...hits.map(list => list.reduce((sum, e) => sum + (e.absorbed ?? 0), 0))),
    protected: !!unit.invulnerable,
    captured: results.some(next => next.events.some(e => e.key === 'shadow-capture' && e.unitId === unit.id)),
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
    const entry = loss(unit, results);
    pieces[unit.id] = entry;
    if (threats.has(unit.square) || entry.hits.some(h => h.length) || entry.captured) cells[unit.square] = entry;
  }
  for (const square of threats) {
    if (cells[square]) continue;
    const visitor: Unit = { ...king, id: 'forecast', hp: UNIT_HP.K, square, burn: undefined, invulnerable: 0, shield: 0 };
    cells[square] = loss(visitor, outcomes({ ...state, units: [...state.units, visitor] }));
  }
  const priced = new Set<number>();
  for (const move of moves) {
    const to = move.type === 'move' || move.type === 'card' ? move.to : move.type === 'attack' ? move.retreat : undefined;
    if (to === undefined || priced.has(to)) continue;
    priced.add(to);
    const after = applyAction(state, move, actor);
    const arriving = unitAt(after, to);
    if (!arriving) continue;
    const entry = loss(arriving, outcomes(after));
    if (cells[to] || entry.max || entry.hits.some(h => h.length)) cells[to] = entry;
  }
  // Suppress a redundant prompt for either possible lethal reply without
  // using the server's choice of axis or pre-empting the actual result.
  const lethal = results.some(next => next.outcome?.winner === 'boss') ||
    (state.roundLimit !== null && state.round >= state.roundLimit);
  return { cells, pieces, lethal };
}
