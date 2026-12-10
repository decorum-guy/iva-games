/** Independent seeded transition audit. A capped game is censored, never reported as a draw. */
import * as chorus from '../../games/chess/chorus/src/core';
import * as chimera from '../../games/chess/chimera/src/core';
import * as signal from '../../games/chess/signal/src/core';
import * as wildcard from '../../games/chess/wildcard/src/core';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = Math.imul(value, 1664525) + 1013904223 >>> 0;
    return value / 4294967296;
  };
}
interface AuditGame<State, Action> {
  name: string;
  initial(seed: number): State;
  legal(state: State): readonly Action[];
  apply(state: State, action: Action): State;
  valid(state: unknown): boolean;
  turn(state: State): string;
  result(state: State): unknown;
  materialCount(state: State): number;
  allowedCreation?(state: State, action: Action, next: State): boolean;
  safe(state: State, side: string): boolean;
  special(action: Action): boolean;
}
function audit<State, Action>(game: AuditGame<State, Action>, games: number, cap: number) {
  const started = performance.now();
  let transitions = 0, specials = 0, finished = 0;
  const results: unknown[] = [];
  for (let sample = 0; sample < games; sample++) {
    const choose = random(sample * 131 + 709);
    let state = game.initial(sample * 131 + 709);
    assert(game.valid(state), `${game.name}: initial state invalid`);
    for (let ply = 0; ply < cap && !game.result(state); ply++) {
      const previous = JSON.stringify(state);
      const actions = game.legal(state);
      assert(JSON.stringify(state) === previous, `${game.name}: legal generation mutated input`);
      assert(actions.length > 0, `${game.name}: unadjudicated position without actions at ${sample}/${ply}`);
      // Exercise mechanics as well as ordinary play; this is rule fuzzing, not a strength estimate.
      const unique = actions.filter(action => game.special(action));
      const choices = unique.length && choose() < 0.35 ? unique : actions;
      const action = choices[Math.floor(choose() * choices.length)];
      const actor = game.turn(state);
      const next = game.apply(state, action);
      assert(JSON.stringify(state) === previous, `${game.name}: transition mutated input`);
      assert(game.valid(JSON.parse(JSON.stringify(next))), `${game.name}: invalid saved result at ${sample}/${ply}: ${JSON.stringify(action)}`);
      assert(game.materialCount(next) <= game.materialCount(state) || !!game.allowedCreation?.(state, action, next), `${game.name}: unexpected created material`);
      // A draw claim has no board effects; ordinary play must leave its actor safe.
      assert(game.safe(next, actor) || game.result(next), `${game.name}: actor left in check at ${sample}/${ply}`);
      assert(game.turn(next) !== actor || game.result(next), `${game.name}: full action did not advance turn`);
      transitions++;
      if (game.special(action)) specials++;
      state = next;
    }
    if (game.result(state)) finished++;
    results.push(game.result(state) ?? { censored: true, cap });
  }
  return { game: game.name, seeds: games, transitions, specialActions: specials, finished,
    censored: games - finished, elapsedSeconds: +(performance.now() - started).toFixed(0) / 1000, results };
}

const samples = Number(process.env.AUDIT_SAMPLES ?? 8);
const cap = Number(process.env.AUDIT_PLIES ?? 120);
assert(Number.isInteger(samples) && samples > 0 && samples <= 100, 'AUDIT_SAMPLES must be 1–100');
assert(Number.isInteger(cap) && cap > 0 && cap <= 1000, 'AUDIT_PLIES must be 1–1000');
const reports = [
  audit({ name: 'chorus', initial: chorus.createInitialState, legal: chorus.legalActions,
    apply: chorus.applyAction, valid: chorus.validateState, turn: s => s.turn, result: s => s.result,
    materialCount: s => s.pieces.length, safe: (s, side) => !chorus.inCheck(s, side as chorus.Side),
    special: a => a.kind === 'order' }, samples, cap),
  audit({ name: 'chimera', initial: chimera.createGame, legal: chimera.legalActions,
    apply: chimera.applyAction, valid: chimera.validateState, turn: s => s.turn, result: s => s.result,
    materialCount: s => s.board.reduce((n, unit) => n + (unit?.components.length ?? 0), 0),
    safe: (s, side) => !chimera.inCheck(s, side as chimera.Color), special: a => a.kind === 'fuse' || a.kind === 'split' }, samples, cap),
  audit({ name: 'signal', initial: signal.createGame, legal: signal.legalMoves,
    apply: signal.applyMove, valid: signal.validateState, turn: s => s.turn, result: s => s.result,
    materialCount: s => s.pieces.length, safe: (s, side) => !signal.inCheck(s, side as signal.Side),
    special: a => !!a.castle || !!a.promotion }, samples, cap),
  audit({ name: 'wildcard', initial: wildcard.createInitialState, legal: s => wildcard.legalActions(s),
    apply: (s, a) => wildcard.applyCommand(s, a).state, valid: wildcard.validateState, turn: s => s.side, result: s => s.outcome,
    materialCount: s => s.pieces.length, safe: (s, side) => !wildcard.inCheck(s, side as wildcard.Side),
    allowedCreation: (s, action, next) => {
      if (action.type !== 'play' || !s.hands[s.side].some(card => card.id === action.cardId && card.type === 'duplicate')) return false;
      const source = s.pieces.find(piece => piece.id === action.targetId);
      const created = next.pieces.find(piece => piece.id === `${action.cardId}-copy`);
      return next.pieces.length === s.pieces.length + 1 && !!source && !!created &&
        created.side === source.side && created.type === source.type && created.square === action.target &&
        next.pieces.length <= 38;
    },
    special: a => a.type === 'play' }, samples, cap),
];
console.log(JSON.stringify({ kind: 'transition-invariants', samples, cap, reports }, null, 2));
