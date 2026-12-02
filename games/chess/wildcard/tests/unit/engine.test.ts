import { expect, it } from "vitest";
import {
  createInitialState,
  createPosition,
  projectState,
  actionKey,
  applyCommand,
  legalActions,
} from "../../src/core";
import { chooseAction, sampleBelief } from "../../src/engine/search";
it("bot receives only observable information and cannot distinguish hidden swaps", () => {
  const s = createInitialState(21),
    t = structuredClone(s);
  [t.hands.black[0], t.decks.black[0]] = [t.decks.black[0], t.hands.black[0]];
  t.decks.white.reverse();
  const a = projectState(s, "white"),
    b = projectState(t, "white");
  expect(a).toEqual(b);
  expect(sampleBelief(a, 91)).toEqual(sampleBelief(b, 91));
  const one = chooseAction(a, 3, 17, { timeLimitMs: Infinity, nodeLimit: 80 }),
    two = chooseAction(b, 3, 17, { timeLimitMs: Infinity, nodeLimit: 80 });
  expect(one).toEqual(two);
  expect(a.legalActions.map(actionKey)).toContain(actionKey(one.action!));
  expect(() => applyCommand(s, one.action!)).not.toThrow();
});
it("search works through moves and actual cards without mutating the observation", () => {
  let s = createInitialState(17);
  for (let i = 0; i < 8 && !s.outcome; i++) {
    const v = projectState(s, s.side),
      before = JSON.stringify(v),
      answer = chooseAction(v, 1, 13 + i, {
        timeLimitMs: Infinity,
        nodeLimit: 35,
      });
    expect(JSON.stringify(v)).toBe(before);
    expect(legalActions(s).map(actionKey)).toContain(actionKey(answer.action!));
    s = applyCommand(s, answer.action!).state;
  }
  expect(s.turnSerial).toBe(8);
});

it('takes a loose pawn without trading its queen for a defended pawn at the deadline', () => {
  const state = createPosition([
    { id: 'wk', side: 'white', type: 'king', square: 'g1' },
    { id: 'queen', side: 'white', type: 'queen', square: 'd4' },
    { id: 'bk', side: 'black', type: 'king', square: 'g8' },
    { id: 'guard', side: 'black', type: 'knight', square: 'c6' },
    { id: 'bait', side: 'black', type: 'pawn', square: 'e5' },
    { id: 'loose', side: 'black', type: 'pawn', square: 'c4' },
  ], { hands: { white: [], black: [] }, decks: { white: [], black: [] } });
  for (const budget of [{ timeLimitMs: 0 }, { nodeLimit: 60, timeLimitMs: Infinity }]) {
    const result = chooseAction(projectState(state, 'white'), 10, 4, budget);
    expect(result.action).toEqual({ type: 'move', pieceId: 'queen', to: 'c4' });
  }
});

it('keeps quiet queen escapes available among hundreds of swap choices', () => {
  const state = createInitialState(42);
  state.pieces.find(p => p.id === 'white-d1')!.square = 'h4';
  state.pieces.find(p => p.id === 'black-g7')!.square = 'g5';
  state.pieces.find(p => p.id === 'black-g8')!.square = 'c6';
  state.pieces.find(p => p.id === 'black-a8')!.square = 'g8';
  state.hands.white = [{ id: 'fate', type: 'fate' }];
  state.hands.black = [];
  const view = projectState(state, 'white');
  expect(view.legalActions.length).toBeGreaterThan(300);
  for (const limit of [0, 100]) {
    const result = chooseAction(view, 10, 77, { nodeLimit: limit, timeLimitMs: Infinity });
    const after = applyCommand(state, result.action!).state;
    const queen = after.pieces.find(p => p.id === 'white-d1')!;
    const replies = projectState(after, 'black').legalActions;
    expect(replies.some(a => a.type === 'move' && a.to === queen.square)).toBe(false);
  }
});

it('places quarantine on the promotion square to prevent the knight recapturing', () => {
  const state = createPosition([
    { side: 'white', type: 'king', square: 'a1' },
    { id: 'runner', side: 'white', type: 'pawn', square: 'g7' },
    { side: 'black', type: 'king', square: 'a8' },
    { side: 'black', type: 'knight', square: 'f6' },
  ], { hands: { white: [{ id: 'seal', type: 'quarantine' }], black: [] }, decks: { white: [], black: [] } });
  for (const limit of [0, 100]) {
    const result = chooseAction(projectState(state, 'white'), 10, 5, { nodeLimit: limit, timeLimitMs: Infinity });
    expect(result.action).toEqual({ type: 'play', cardId: 'seal', target: 'g8', move: { pieceId: 'runner', to: 'g8', promotion: 'queen' } });
    const after = applyCommand(state, result.action!).state;
    expect(legalActions(after).some(a => a.type === 'move' && a.to === 'g8')).toBe(false);
  }
});

it('does not spend cryostasis on a back-rank piece boxed in by its own army', () => {
  const state = createInitialState(1);
  state.hands.white = [{ id: 'ice', type: 'cryo' }];
  const view = projectState(state, 'white');
  const blackMoves = legalActions({ ...state, side: 'black', hands: { white: [], black: [] } });
  for (const limit of [0, 100]) {
    const result = chooseAction(view, 10, 4, { nodeLimit: limit, timeLimitMs: Infinity });
    const action = result.action!;
    if (action.type === 'play') {
      expect(blackMoves.some(m => m.type === 'move' && m.pieceId === action.targetId)).toBe(true);
    }
  }
});
