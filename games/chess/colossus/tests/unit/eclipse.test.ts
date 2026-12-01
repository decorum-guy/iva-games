import { expect, it } from 'vitest';
import { applyAction, createGame, eclipseAnnounced, previewResponse, publicView, restoreGame } from '../../src/core';
import { resolveEclipse } from '../../src/core/eclipse';

it('reveals only on the seventh committed response and reproduces the private draw', () => {
  const state = createGame({ boss: 'pulsar', bossCards: false, seed: 1 });
  expect(eclipseAnnounced(state)).toBe(false);
  state.round = 7;
  const publicState = publicView(state);
  expect(eclipseAnnounced(publicState)).toBe(true);
  resolveEclipse(publicState);
  expect(publicState.events.some(e => e.type === 'eclipse')).toBe(false);
  expect(previewResponse(state).damage).toEqual(previewResponse(publicState).damage);
  const end = { type: 'end' } as const;
  const next = applyAction(state, end);
  expect(next.events.filter(e => e.type === 'eclipse')).toHaveLength(1);
  expect(next).toEqual(applyAction(restoreGame(JSON.parse(JSON.stringify(state))), end));
  expect(eclipseAnnounced(next)).toBe(false);
  expect(eclipseAnnounced({ ...state, formation: undefined })).toBe(false);
});

it('splits the two outcomes across seeds and respects shields and the nonlethal floor', () => {
  const keys = new Set<string>();
  for (let seed = 0; seed < 24; seed++) {
    const s = createGame({ boss: 'pulsar', seed });
    s.round = 7;
    const trial = structuredClone(s);
    resolveEclipse(trial);
    const event = trial.events.find(e => e.type === 'eclipse')!;
    keys.add(event.key!);
    const queen = s.units.find(u => u.id === 'queen')!;
    queen.square = event.cells![0]; queen.hp = 2; queen.shield = 0;
    const king = s.units.find(u => u.id === 'king')!;
    king.square = event.cells![1]; king.shield = 2;
    resolveEclipse(s);
    expect(queen.hp).toBe(1);
    expect(king.hp).toBe(king.maxHp);
    expect(king.shield).toBe(0);
  }
  expect([...keys].sort()).toEqual(['cross', 'diagonal']);
});
