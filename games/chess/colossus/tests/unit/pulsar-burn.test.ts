import { describe, expect, it } from 'vitest';
import { applyAction, BOSS_BEHAVIORS, createGame, legalCardActions, previewResponse, restoreGame } from '../../src/core';
import type { GameState } from '../../src/core';
import { resolveResponse } from '../../src/core/combat';

function rift() {
  const state = createGame({ boss: 'pulsar', bossCards: false });
  state.intent = {
    ...state.intent, rest: false, pattern: 3, cancelledStep: null,
    steps: [{ kind: 'rays', rays: [[3, 4]], cells: [3, 4], damage: 2, ignites: true, label: { ru: 'Разлом', en: 'Rift' } }],
  };
  return state;
}
const queen = (state: GameState) => state.units.find(unit => unit.id === 'queen')!;
const king = (state: GameState) => state.units.find(unit => unit.id === 'king')!;
function rest(state: GameState) {
  resolveResponse(state, { ...state.intent, rest: true, steps: [] });
}

describe('Pulsar rift burn', () => {
  it('marks only the adaptive attack in each declared rift', () => {
    const state = rift();
    for (const pattern of [1, 2, 3]) for (const plan of BOSS_BEHAVIORS.pulsar.plans(state, pattern)) {
      expect(plan.steps.filter(s => s.ignites)).toHaveLength(Number(pattern === 3));
    }
  });

  it('follows the first hit piece, consumes shield on a rest and expires after exactly two responses', () => {
    const state = rift(), forecast = previewResponse(state);
    resolveResponse(state);
    expect(queen(state)).toMatchObject({ hp: 4, burn: 2 });
    expect(king(state).burn).toBeUndefined();
    expect(forecast.state.units).toEqual(state.units);
    const saved = restoreGame(JSON.parse(JSON.stringify(state)));
    const moved = applyAction(saved, { type: 'move', unitId: 'queen', to: 11 });
    queen(moved).shield = 1;
    rest(moved);
    expect(queen(moved)).toMatchObject({ square: 11, hp: 4, shield: 0, burn: 1 });
    rest(moved);
    expect(queen(moved).hp).toBe(3);
    expect(queen(moved).burn).toBeUndefined();
    rest(moved);
    expect(queen(moved).hp).toBe(3);
  });

  it('an intact Stone Skin prevents ignition, and skipping a dependent rift cannot ignite', () => {
    const state = applyAction(rift(), { type: 'card', cardId: 'stone-skin', targets: ['queen'] });
    resolveResponse(state);
    expect(queen(state).burn).toBeUndefined();
    expect(queen(state).hp).toBe(6);

    const blocked = rift();
    const ray = blocked.intent.steps[0];
    blocked.intent.steps = [
      { kind: 'move', moveMode: 'jump', from: blocked.boss.anchor, path: [4], cells: [4], damage: 1, label: blocked.intent.name },
      { ...ray, requires: 0 },
    ];
    resolveResponse(blocked);
    expect(king(blocked).hp).toBe(19);
    expect(queen(blocked).burn).toBeUndefined();
    expect(queen(blocked).hp).toBe(6);
  });

  it('Bandage can clear burn at full HP, or extinguish a king while preserving its HP', () => {
    for (const target of ['queen', 'king']) {
      const state = rift(), unit = state.units.find(u => u.id === target)!;
      if (target === 'king') unit.hp = 5;
      unit.burn = 2;
      const action = { type: 'card', cardId: 'bandage', targets: [target] } as const;
      expect(legalCardActions(state, 'bandage')).toContainEqual(action);
      const next = applyAction(state, { ...action, targets: [target] });
      expect(next.units.find(u => u.id === target)).toEqual({ ...unit, burn: undefined });
    }
  });
});
