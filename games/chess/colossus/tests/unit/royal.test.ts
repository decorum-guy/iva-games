import { suggestAction } from '../../src/engine/search';
import { readWarden, replayWarden, wardenFrame } from '../../src/ui/warden';
import { describe, expect, it } from 'vitest';
import {
  applyAction, BASE_DECK, boardForecast, CARD_LIST, CARDS, createGame, createTutorialGame, editPractice,
  getLeader, HUNT_BOSSES, legalActions, legalCardActions, previewResponse, publicView, restoreGame,
  ROYAL_DECK, squareFromName, validateDeck, validateState,
  type Action, type CardId, type GameState,
} from '../../src/core';

const at = squareFromName;
const king = (s: GameState) => s.units.find(u => u.id === 'king')!;
const end = { type: 'end' } as const;
const use = (cardId: CardId, targets = ['king']): Action => ({ type: 'card', cardId, targets });
function practice(cardId: CardId, hp = 8) {
  return editPractice(createGame({ mode: 'practice', boss: 'pulsar', shadowPawns: false }),
    { hand: [cardId], focus: 5, units: [{ id: 'king', hp }] });
}

it.each([
  ['queen', 'a4', 'a8', true], ['queen', 'a3', 'a8', false], ['queen', 'a1', 'e5', true],
  ['queen', 'a1', 'f6', false], ['rook', 'a1', 'a8', true], ['rook', 'a1', 'h1', true],
  ['rook', 'a1', 'h8', false], ['bishop', 'a1', 'f6', false],
] as const)('checks the %s line from %s to %s', (id, from, to, reaches) => {
  const s = practice('focus');
  for (const u of s.units) if (u.id !== id && u.id !== 'king') { u.hp = 0; u.square = null; }
  king(s).square = at('h2');
  s.units.find(u => u.id === id)!.square = at(from);
  s.boss.anchor = at(to);
  const hits = () => legalActions(s, id).filter(a => a.type === 'attack');
  expect(hits().length > 0).toBe(reaches);
  if (!reaches) return;
  const before = s.units.find(u => u.id === id)!;
  const after = applyAction(s, hits()[0]);
  expect(after.units.find(u => u.id === id)!.square).toBe(before.square);
  const blocker = before.square! + Math.sign(at(to) % 8 - at(from) % 8) + Math.sign((at(to) >> 3) - (at(from) >> 3)) * 8;
  s.shadowPawns = [blocker];
  expect(hits()).toHaveLength(0);
  s.shadowPawns = [];
  king(s).square = blocker;
  expect(hits()).toHaveLength(0);
});

it.each([['queen', 'd5'], ['rook', 'd8']] as const)('finds the new winning %s strike without moving', (id, square) => {
  const g = editPractice(createGame({ mode: 'practice', boss: 'spire', shadowPawns: false }), {
    units: [{ id: 'queen', square: id === 'queen' ? 3 : 0 }, { id: 'rook', square: id === 'rook' ? 3 : 0 }],
    hand: [], boss: { anchor: at(square), hp: 3, armor: 0 },
  });
  const result = suggestAction(g, { maxDepth: 1, maxNodes: 250, maxTimeMs: 2000, temperature: 0 });
  expect(result.action).toEqual({ type: 'attack', unitId: id, target: at(square) });
  expect(applyAction(g, result.action!).outcome?.winner).toBe('army');
});

it('replays the direct four-square strike and the saved approach in lesson two', () => {
  const opening: Action = { type: 'attack', unitId: 'rook', target: at('d5') };
  const attack: Action = { type: 'attack', unitId: 'queen', target: at('d5') };
  const routes: Action[][] = [[opening, attack], [opening, { type: 'move', unitId: 'queen', to: at('d3') }, end, attack]];
  for (const actions of routes) {
    const frame = wardenFrame(1, false, actions);
    const restored = readWarden(JSON.parse(JSON.stringify(frame)));
    expect(restored).toEqual(frame);
    const { game, done } = replayWarden(restored!, true);
    expect(done).toBe(true);
    expect(game.boss.hp).toBe(9);
  }
});

describe('Royal rescue', () => {
  it('keeps classic draws and validates both decks', () => {
    for (const deck of [BASE_DECK, ROYAL_DECK]) {
      expect(validateDeck(deck)).toEqual([]);
      const game = createGame({ deck, seed: 51 });
      expect(restoreGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
      expect(game.secret!.playerDeck).toHaveLength(9);
    }
    expect(ROYAL_DECK.filter(id => id.startsWith('king-'))).toHaveLength(4);
  });

  it.each([
    ['king-flight', 2, 'veteran', 6, 'king', 'g3'],
    ['king-renewal', 1, 'veteran', 6, 'king', ''],
    ['king-aegis', 1, 'veteran', 6, 'king', ''],
    ['king-relay', 74, 'abyss', 3, 'knight', ''],
  ] as const)('draws %s and survives an otherwise lethal Pulsar reply', (cardId, seed, difficulty, round, target, to) => {
    let g = createGame({ boss: 'pulsar', seed, difficulty, deck: ROYAL_DECK });
    while (g.round < round) {
      g = applyAction(g, end);
      if (g.mustDiscard) g = applyAction(g, { type: 'discard', cardId: g.hand.find(k => !k.startsWith('king-'))! });
    }
    expect(g.commands).toBeGreaterThan(0);
    expect(boardForecast(publicView(g)).lethal).toBe(true);
    expect(applyAction(g, end).outcome?.reason).toBe('king-dead');
    const card = { type: 'card', cardId, targets: [target], ...(to && { to: at(to) }) } as const;
    const action: Action = { ...card, targets: [target] };
    expect(legalCardActions(publicView(g), cardId)).toContainEqual(action);
    const saved = applyAction(g, action);
    expect(saved.focus).toBe(g.focus - CARDS[cardId].cost);
    expect(saved.commandIndex).toBe(g.commandIndex);
    expect(saved.commands).toBe(saved.units.some(u => u.hp && !u.activated) ? g.commands : 0);
    expect(saved.discard).toContain(cardId);
    expect(legalActions(saved).some(a => a.type === 'card')).toBe(false);
    expect(validateState(saved)).toEqual([]);
    expect(applyAction(restoreGame(JSON.parse(JSON.stringify(g))), action)).toEqual(saved);
    const next = applyAction(saved, end);
    expect(next.outcome).toBeNull();
    expect(king(next).hp).toBeGreaterThan(0);
    expect(king(next).hp).toBe(king(saved).hp - boardForecast(publicView(saved)).pieces.king!.hpLost.max);
    if (cardId === 'king-aegis') { expect(king(saved).burn).toBeUndefined(); expect(king(saved).shield).toBe(3); }
    if (cardId === 'king-flight') expect(king(saved)).toMatchObject({ square: at('g3'), activated: true });
    if (cardId === 'king-relay') {
      expect(king(saved)).toMatchObject({ square: at('g1'), activated: true });
      expect(saved.units.find(u => u.id === 'knight')).toMatchObject({ square: at('e1'), activated: true });
    }
    if (cardId === 'king-renewal') expect(king(saved).hp).toBe(20);
  });

  it('cannot dash through a blocker, cross the edge, act twice, steal the lead or overspend', () => {
    const s = practice('king-flight');
    const actions = () => legalCardActions(s, 'king-flight');
    const dash = (sq: string) => ({ ...use('king-flight'), to: at(sq) });
    expect(actions()).toContainEqual(dash('f2'));
    expect(actions()).toContainEqual(dash('g3'));
    for (const sq of ['e3', 'h4', 'g2', 'd1']) expect(actions()).not.toContainEqual(dash(sq));
    s.shadowPawns = [at('f2')];
    expect(actions()).not.toContainEqual(dash('g3'));
    s.shadowPawns = [];
    king(s).activated = true;
    expect(actions()).toEqual([]);
    king(s).activated = false;
    s.focus = 1;
    expect(actions()).toEqual([]);
    s.focus = 3; s.coop = true;
    expect(getLeader(s)).toBe('A');
    expect(legalCardActions(s, 'king-flight', 'B')).toEqual([]);
    expect(legalCardActions(s, 'king-flight', 'A')).toContainEqual(dash('g3'));
  });

  it('does not trade with a pawn, a distant or spent officer', () => {
    const s = practice('king-relay');
    s.units.find(u => u.id === 'knight')!.activated = true;
    for (const id of ['king', 'knight', 'rook', 'pawn-e']) expect(() => applyAction(s, use('king-relay', [id]))).toThrow();
  });

  it('checks every healing card, including burn-only Bandage and individual caps', () => {
    expect(CARD_LIST.filter(c => /heal|restore/i.test(c.description.en)).map(c => c.id).sort()).toEqual(['bandage', 'hospital', 'king-renewal']);
    const s = practice('bandage');
    expect(() => applyAction(s, use('bandage'))).toThrow();
    king(s).burn = 2;
    const extinguished = king(applyAction(s, use('bandage')));
    expect(extinguished.hp).toBe(8);
    expect(extinguished.burn).toBeUndefined();
    const h = practice('hospital', 19);
    h.units.find(u => u.id === 'queen')!.hp = 3;
    const healed = applyAction(h, use('hospital', ['king', 'queen']));
    expect(king(healed).hp).toBe(20);
    expect(healed.units.find(u => u.id === 'queen')!.hp).toBe(5);
    expect(king(applyAction(practice('hospital'), use('hospital'))).hp).toBe(10);
    expect(king(applyAction(practice('king-renewal', 1), use('king-renewal'))).hp).toBe(20);
    expect(() => applyAction(practice('king-renewal', 20), use('king-renewal'))).toThrow();
    expect(() => applyAction(practice('king-renewal'), use('king-renewal', ['queen']))).toThrow();
  });
});

describe('Public damage overlay', () => {
  it.each([...HUNT_BOSSES, 'sentinel'] as const)('matches actual replies for %s and its moves', boss => {
    for (const seed of [1, 5, 37]) {
      let g = boss === 'sentinel' ? createTutorialGame() : createGame({ boss, seed, difficulty: 'abyss' });
      for (let i = 0; i < 8 && g.phase === 'army'; i++) {
        if (g.mustDiscard) g = applyAction(g, { type: 'discard', cardId: g.hand[0] });
        const view = publicView(g);
        const estimate = boardForecast(view);
        expect(boardForecast(g)).toEqual(estimate);
        for (const sq of previewResponse(g).threatenedCells) expect(estimate.cells[sq]).toBeDefined();
        const actions = legalActions(view, 'king').filter(a => a.type === 'move');
        const choices = boardForecast(view, actions);
        for (const a of actions) {
          const moved = applyAction(g, a);
          const loss = king(moved).hp - king(applyAction(moved, end)).hp;
          const projected = choices.cells[king(moved).square!];
          expect([projected?.hpLost.min ?? 0, projected?.hpLost.max ?? 0]).toContain(loss);
        }
        const reply = applyAction(g, end);
        for (const unit of g.units) if (unit.square !== null) {
          const loss = unit.hp - reply.units.find(u => u.id === unit.id)!.hp;
          const projected = estimate.cells[unit.square];
          expect([projected?.hpLost.min ?? 0, projected?.hpLost.max ?? 0]).toContain(loss);
        }
        g = reply;
      }
    }
  });

  it('sums overlapping packets once per step, counts shield, respects cancellation and invulnerability', () => {
    const s = practice('king-aegis', 20);
    const zone = { kind: 'area' as const, label: s.intent.name, damage: 5, cells: [3, 4, 5, 5] };
    s.intent.steps = [zone, { ...zone, cells: [4, 6] }];
    const cells = boardForecast(s).cells;
    expect([cells[4]?.max, cells[5]?.max]).toEqual([10, 5]);
    expect(cells[4]?.hits).toEqual([[5, 5]]);
    expect(boardForecast(applyAction(s, use('king-aegis'))).cells[4]?.max).toBe(7);
    s.intent.cancelledStep = 1;
    expect(boardForecast(s).cells[4]?.max).toBe(5);
    king(s).invulnerable = 1;
    expect(boardForecast(s).cells[4]?.max).toBe(0);
    s.round = 24;
    expect(boardForecast(s).lethal).toBe(false);
  });
});
