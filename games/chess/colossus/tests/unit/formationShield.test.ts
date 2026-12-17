import { describe, expect, it } from 'vitest';
import {
  applyAction, boardForecast, CARDS, createGame, editPractice, legalCardActions,
  publicView, restoreGame, validateState, type Action, type CardId, type GameState,
} from '../../src/core';

const end = { type: 'end' } as const;
const play = (targets: string[], cardId: CardId = 'formation'): Action => ({ type: 'card', cardId, targets });
const unit = (s: GameState, id = 'king') => s.units.find(u => u.id === id)!;

function underFire(cardId: CardId = 'formation') {
  const s = editPractice(createGame({ mode: 'practice', shadowPawns: false, bossCards: false }), {
    hand: [cardId], focus: 4, units: [{ id: 'king', hp: 4 }],
  });
  const label = { ru: 'Удар', en: 'Strike' };
  s.intent.steps = [
    { kind: 'area', damage: 2, label, cells: [4, 3, 0] },
    { kind: 'area', damage: 3, label, cells: [4] },
  ];
  return s;
}

describe('Unbroken Formation', () => {
  it.each([1, 2, 3])('shields the king in a group of %i through one whole reply', count => {
    const s = underFire();
    expect(validateState(s)).toEqual([]);
    expect(CARDS.formation).toMatchObject({ rarity: 'epic', cost: 4, maxTargets: 3 });
    expect(applyAction(s, end).outcome?.reason).toBe('king-dead');
    const ids = ['king', 'queen', 'rook'];
    const targets = ids.slice(0, count);
    expect(legalCardActions(s, 'formation')).toContainEqual(play(targets));
    const protectedState = applyAction(s, play([...targets].reverse()));
    expect(protectedState).toMatchObject({ commands: s.commands, focus: 0, hand: [], cardPlayed: true });
    const preview = boardForecast(publicView(protectedState));
    expect(preview.lethal).toBe(false);
    expect(preview.cells[4]).toMatchObject({ min: 2, max: 2, absorbed: 3, hits: [[0, 2]] });
    const reply = applyAction(restoreGame(JSON.parse(JSON.stringify(protectedState))), end);
    expect(reply.outcome).toBeNull();
    for (const id of ids) {
      const covered = targets.includes(id);
      expect(unit(protectedState, id).shield).toBe(covered ? 3 : 0);
      expect(unit(reply, id).shield).toBe(0);
      const lost = id === 'king' || !covered ? 2 : 0;
      expect(preview.pieces[id]?.max).toBe(lost);
      expect(unit(reply, id).hp).toBe(unit(s, id).hp - lost);
    }
    reply.intent.steps = [s.intent.steps[0]];
    expect(applyAction(reply, end).outcome?.reason).toBe('king-dead');
  });

  it('can save the last living piece even if the king has already acted', () => {
    const s = underFire();
    for (const u of s.units) if (u.type !== 'K') Object.assign(u, { hp: 0, square: null });
    unit(s).activated = true;
    s.commands = 0;
    expect(legalCardActions(s, 'formation')).toEqual([play(['king'])]);
    const covered = applyAction(restoreGame(s), play(['king']));
    const reply = applyAction(covered, end);
    expect(reply.outcome).toBeNull();
    expect(unit(reply)).toMatchObject({ hp: 2, shield: 0, activated: false });
  });

  it('respects living targets, focus, once per round and non-stacking shields', () => {
    const s = underFire();
    Object.assign(unit(s, 'rook'), { hp: 0, square: null });
    for (const ids of [[], ['king', 'king'], ['king', 'rook'], ['king', 'unknown'], ['king', 'queen', 'bishop', 'knight']]) {
      expect(() => applyAction(s, play(ids))).toThrow('illegal-action');
    }
    expect(legalCardActions({ ...s, focus: 3 }, 'formation')).toEqual([]);
    expect(legalCardActions({ ...s, cardPlayed: true }, 'formation')).toEqual([]);
    unit(s).activated = true;
    unit(s).shield = 2;
    expect(unit(applyAction(s, play(['king']))).shield).toBe(3);
    unit(s).shield = 3;
    expect(() => applyAction(s, play(['king']))).toThrow('illegal-action');
    expect(unit(applyAction(s, play(['king', 'queen']))).shield).toBe(3);
  });

  it.each([
    ['stone-skin', 2, 0, 4], ['minor-vow', 0, 1, 4], ['marble-vow', 0, 2, 4],
    ['king-aegis', 3, 0, 4], ['hospital', 0, 0, 6], ['king-renewal', 0, 0, 20],
  ] as const)('also lets %s protect or heal the king', (cardId, shield, invulnerable, hp) => {
    const s = underFire(cardId);
    s.focus = 5;
    expect(unit(applyAction(s, play(['king'], cardId)))).toMatchObject({ hp, invulnerable, shield });
  });

  it('reserves Bandage for burn removal on the king', () => {
    const s = underFire('bandage');
    const a = play(['king'], 'bandage');
    expect(() => applyAction(s, a)).toThrow('illegal-action');
    unit(s).burn = 2;
    const treated = unit(applyAction(s, a));
    expect(treated.hp).toBe(4);
    expect(treated.burn).toBeUndefined();
  });
});
