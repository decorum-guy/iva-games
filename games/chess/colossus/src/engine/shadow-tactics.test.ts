import { expect, it } from 'vitest';
import { applyAction, createGame, previewResponse, publicView } from '../core';
import { suggestAction } from './search';

const budget = { maxDepth: 2, maxNodes: 0, maxTimeMs: Infinity, temperature: 0 };

function shadowPosition() {
  const state = createGame({ mode: 'practice', seed: 1, bossCards: false });
  state.boss.anchor = 54; // g7, off the rescue route
  state.intent = { name: { ru: 'Пауза', en: 'Pause' }, rest: true, steps: [], pattern: 0, cancelledStep: null, bossCard: null };
  state.hand = [];
  for (const unit of state.units) if (unit.id !== 'king') { unit.square = null; unit.hp = 0; }
  state.shadowPawns = [13]; // f2 attacks e1 and g1
  return state;
}

it('rescues a king facing lethal public shadow damage even with no search nodes', () => {
  const s = shadowPosition();
  s.units.find(u => u.id === 'king')!.hp = 1;
  expect(previewResponse(s).kingDies).toBe(true);
  const a = suggestAction(publicView(s), budget).action!;
  expect(a).toMatchObject({type:'move',unitId:'king'});
  expect(previewResponse(applyAction(s, a)).kingDies).toBe(false);
});

it('moves a threatened queen even though a shield would fully absorb ordinary damage', () => {
  const s = shadowPosition();
  s.units.find(u => u.type === 'K')!.square = 0;
  const queen = s.units.find(u => u.type === 'Q')!;
  queen.square = 4; queen.hp = queen.maxHp; queen.shield = 2;
  expect(previewResponse(s).deaths).toContain(queen.id);
  const a = suggestAction(publicView(s), budget).action!;
  expect(a).toMatchObject({ type:'move', unitId:queen.id });
  expect(previewResponse(applyAction(s, a)).deaths).not.toContain(queen.id);
});
