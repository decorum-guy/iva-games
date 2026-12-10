import { expect, it } from 'vitest';
import { BOSS_BEHAVIORS, applyAction, bossDifficulties, createGame, planIntent, publicView, pulsarPhase, restoreGame } from '../../src/core';

it('restricts Pulsar hunts to its two supported difficulties, including restored games', () => {
  expect(bossDifficulties('pulsar')).toEqual(['veteran', 'abyss']);
  expect(() => createGame({ boss: 'pulsar', difficulty: 'knight' })).toThrow('invalid-difficulty');
  const state = createGame({ boss: 'pulsar' });
  expect(state.difficulty).toBe('veteran');
  expect(() => restoreGame({ ...state, difficulty: 'initiate' })).toThrow('invalid-difficulty');
});

it('advances at exact armor and HP thresholds and freezes a declared intent across a phase change', () => {
  const state = createGame({ boss: 'pulsar', difficulty: 'abyss' });
  const absolute = (hp: number, armor: number) => ({ ...state.boss, maxHp: 40, hp, armor });
  for (const [hp, armor, phase] of [[40,1,0],[40,0,1],[21,0,1],[20,0,2],[11,0,2],[10,0,3]]) {
    state.boss = absolute(hp, armor);
    expect(pulsarPhase(state.boss)).toBe(phase);
    const plan = BOSS_BEHAVIORS.pulsar.plans(state, 2)[0];
    expect(plan.steps[0].damage).toBe(4 + phase);
    expect(plan.steps.some(s => s.label.en === 'Supernova flash')).toBe(phase === 3);
    expect(planIntent(publicView(state))).toEqual(planIntent(state));
  }
  state.boss = absolute(40,1);
  state.units.find(u => u.id === 'queen')!.square = state.boss.anchor - 8;
  state.intent = planIntent(state);
  const next = applyAction(state, { type: 'attack', unitId: 'queen', target: state.boss.anchor });
  expect(pulsarPhase(next.boss)).toBe(1);
  expect(next.intent).toEqual(state.intent);
  expect(restoreGame(JSON.parse(JSON.stringify(next)))).toEqual(next);
});
