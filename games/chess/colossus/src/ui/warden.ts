import {
  applyAction, builderBudget, builderCost, createGame, editPractice, planIntent,
} from '../core';
import type { Action, CardId, CreateOptions, DeploymentPiece } from '../core';
import { isLessonActionAllowed, lessonComplete, lessonGuidance, lessonState, LESSONS } from './tutorial';

export const routes = ['hunt', 'campaign', 'practice', 'builder', 'coop'] as const;
export type Route = typeof routes[number];
type Comparison = 'strike' | 'wait' | 'camp' | 'revive' | 'heal' | 'edit' | 'rook' | 'queen' | 'guard' | 'transfer';
type Retreat = Extract<Action, {type: 'attack'}>;

export interface WardenFrame {
  index: number;
  fire: boolean;
  moves: Action[];
  compare?: boolean;
  hint?: boolean;
  miss?: boolean;
  route?: Route | 'list';
  example?: Comparison;
  selected: string | null;
  actionMode: 'move' | 'attack';
  pendingAttack: Retreat[];
  choice: Action[];
  selectedCard: CardId | null;
  cardTargets: string[];
  intentOpen: boolean;
}

export function wardenFrame(index = 0, fire = false, moves: Action[] = []): WardenFrame {
  return { index, fire, moves, selected: null, actionMode: 'move', pendingAttack: [],
    choice: [], selectedCard: null, cardTargets: [], intentOpen: false };
}

const comparisons: Record<Route, Comparison[]> = {
  hunt: ['strike', 'wait'], practice: ['strike', 'edit'], campaign: ['camp', 'revive', 'heal'],
  builder: ['rook', 'queen'], coop: ['guard', 'transfer'],
};

export function routeOptions(route: Route): CreateOptions {
  return { mode: route === 'coop' ? 'hunt' : route, coop: route === 'coop',
    difficulty: 'knight', boss: 'regent', bossCards: false, shadowPawns: false };
}

// The study is a deterministic engine position. It never enters a save slot,
// result record, editor, network client or ordinary game history.
export function routeStudy(route: Route, example?: Comparison) {
  const options = { ...routeOptions(route), seed: 'warden-routes' };
  const attack: Action = { type: 'attack', unitId: 'rook', target: 43 };
  if (route === 'builder') {
    const deployment: DeploymentPiece[] = [{ type: 'K', square: 4 }];
    if (example === 'queen') deployment.push({ type: 'Q', square: 3 });
    else deployment.push({ type: 'R', square: 0 });
    return { game: createGame({ ...options, deployment }),
      budget: builderBudget('regent', 'knight') - builderCost(deployment) };
  }
  const state = createGame(options);
  if (route === 'coop') {
    if (example === 'guard') return { game: applyAction(state, { type: 'guard', unitId: 'king' }, 'A') };
    if (example === 'transfer') return { game: applyAction(state, { type: 'transfer' }, 'A') };
    return { game: state };
  }
  state.round = 24;
  state.boss.hp = 3;
  state.boss.armor = route === 'practice' ? 4 : 0;
  for (const piece of state.units) {
    if (piece.id === 'rook') piece.square = 40;
    if (route === 'campaign') {
      if (piece.id === 'queen') piece.hp = 1;
      if (piece.id === 'knight') { piece.square = null; piece.hp = 0; }
    }
  }
  state.intent = planIntent(state);
  if (!example) return { game: state };
  if (example === 'wait') return { game: applyAction(state, { type: 'end' }) };
  const result = applyAction(example === 'edit' ? editPractice(state, { boss: { armor: 0 } }) : state, attack);
  if (example === 'heal') return { game: applyAction(result, { type: 'camp', healId: 'queen' }) };
  if (example === 'revive') return { game: applyAction(result, { type: 'camp', reviveId: 'knight' }) };
  return { game: result };
}

export function replayWarden(frame: WardenFrame, validate = false) {
  const { index, fire, moves, compare, route, example } = frame;
  let game = lessonState(index, fire);
  let done = false;
  for (const action of moves) {
    if (validate && (done || !isLessonActionAllowed(index, game, action, fire))) throw Error('Invalid lesson action');
    const before = game;
    game = applyAction(before, action);
    done = lessonComplete(index, before, game, action, fire);
  }
  if (compare) game = applyAction(game, { type: 'end' });
  const practice = route && route !== 'list' ? routeStudy(route, example) : null;
  const stuck = index === 6 && game.intent.rest && !done &&
    !lessonGuidance(index, game).actions.length;
  return { game: practice?.game ?? game, done, budget: practice?.budget,
    blocked: Boolean(stuck || done || route || compare), stuck };
}

export function readWarden(value: unknown): WardenFrame | null {
  if (!value || typeof value !== 'object') return null;
  const f = value as WardenFrame;
  if (!Number.isInteger(f.index) || f.index < 0 || f.index >= LESSONS.length ||
      !Array.isArray(f.moves) || f.moves.length > 4 || (f.fire && f.index !== 3) ||
      [f.fire, f.intentOpen].some(b => typeof b !== 'boolean') ||
      [f.hint, f.miss, f.compare].some(b => b !== undefined && typeof b !== 'boolean') ||
      (f.compare && (f.moves.length || ![0, 4, 5].includes(f.index))) ||
      (f.route !== undefined && f.route !== 'list' && !routes.includes(f.route)) ||
      (f.example !== undefined && (!f.route || f.route === 'list' || !comparisons[f.route].includes(f.example))) ||
      (f.actionMode !== 'move' && f.actionMode !== 'attack') ||
      !Array.isArray(f.choice) || !Array.isArray(f.pendingAttack) || !Array.isArray(f.cardTargets)) return null;
  try {
    const { game, blocked } = replayWarden(f, true);
    const actions = blocked ? [] : lessonGuidance(f.index, game, f.fire).actions;
    if (f.selected !== null && !actions.some(a => 'unitId' in a && a.unitId === f.selected)) return null;
    if (f.selectedCard !== null && !actions.some(a => a.type === 'card' && a.cardId === f.selectedCard)) return null;
    if (f.cardTargets.length && (!f.selectedCard || f.cardTargets.length !== 1 || f.cardTargets[0] !== 'king')) return null;
    if (f.choice.length && (f.index !== 6 || !f.selected || f.choice.length !== 4 ||
      !f.choice.every(a => a.type === 'move' && a.promotion && isLessonActionAllowed(f.index, game, a)))) return null;
    if (f.pendingAttack.length && (!f.selected || f.pendingAttack.length > 8 ||
      !f.pendingAttack.every(a => a.type === 'attack' && a.retreat !== undefined && isLessonActionAllowed(f.index, game, a)))) return null;
    return f;
  } catch { return null; }
}
