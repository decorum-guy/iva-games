import { describe, expect, it } from 'vitest';
import { BOSS_BEHAVIORS, BOSS_CARD_LIST, BOSSES, CAMPAIGN_BOSSES, HUNT_BOSSES, applyAction, bossCells, createGame, planIntent, previewResponse, publicView, restoreGame, squareFromName as sq, validateState } from '../../src/core';
import type { GameState, HuntBossId } from '../../src/core';

const additions = ['leviathan', 'oracle', 'furnace'] as const;
function position(id: HuntBossId, placements: Array<[string, string, number]>) {
  const state = createGame({ boss: id, mode: 'practice', bossCards: false, seed: 'expansion' });
  for (const unit of state.units) {
    const placement = placements.find(([name]) => name === unit.id);
    unit.square = placement ? sq(placement[1]) : null;
    unit.hp = placement ? placement[2] : 0;
  }
  return state;
}
function planned(state: GameState, pattern: number) {
  return BOSS_BEHAVIORS[state.boss.id].plans(state, pattern);
}

describe('new boss roster compatibility', () => {
  it('adds hunts without lengthening an in-progress original campaign', () => {
    expect(additions.every(id => HUNT_BOSSES.includes(id))).toBe(true);
    expect(CAMPAIGN_BOSSES).toEqual(['regent', 'spire', 'archivist']);
    for (const id of additions) {
      const state = createGame({ boss: id, seed: 17 });
      expect(validateState(state)).toEqual([]);
      expect(restoreGame(JSON.parse(JSON.stringify(state)))).toEqual(state);
      expect(BOSS_CARD_LIST.filter(card => card.boss === id)).toHaveLength(3);
      expect(bossCells(state.boss)).toHaveLength(BOSSES[id].width * BOSSES[id].height);
    }
  });
  it.each(additions)('%s plans do not read player cards or future draws', id => {
    const state = createGame({ boss: id, difficulty: 'abyss' });
    const other = structuredClone(state);
    other.hand = ['shell-break', 'formation'];
    other.secret!.playerDeck.reverse(); other.secret!.bossDeck.reverse(); other.secret!.runSeed++;
    expect(planIntent(state)).toEqual(planIntent(other));
    expect(planIntent(state)).toEqual(planIntent(publicView(state)));
    const frozen = structuredClone(state.intent);
    const result = applyAction(state, { type: 'guard', unitId: 'king' });
    expect(result.intent).toEqual(frozen);
  });
  it.each(additions)('%s keeps three responses then recovery, including card rounds', id => {
    let state = createGame({ boss: id, mode: 'practice', bossCards: true, seed: 4 });
    for (const unit of state.units) if (unit.type !== 'K') { unit.hp = 0; unit.square = null; }
    for (let round = 1; round < 13; round++) {
      state.units.find(unit => unit.type === 'K')!.hp = 20;
      state = applyAction(state, { type: 'end' });
      if (state.mustDiscard) state = applyAction(state, { type: 'discard', cardId: state.hand[0] });
      expect(state.intent.rest).toBe(state.round % 4 === 0);
      if (state.round % 4 === 0) expect(state.intent.bossCard).toBeNull();
      expect(validateState(state)).toEqual([]);
    }
    expect(state.bossDeckRemaining).toBe(0);
  });
});

describe('telegraphed expansion geometry', () => {
  it('the outer tide leaves the close ring safe, even after armour breaks', () => {
    const state = position('leviathan', [['king', 'h1', 20], ['rook', 'd5', 4], ['queen', 'd4', 6]]);
    for (const armor of [9, 0]) {
      state.boss.armor = armor; state.intent = planned(state, 2)[0];
      const preview = previewResponse(state);
      expect(preview.damage.rook).toBe(0);
      expect(preview.damage.queen).toBe(armor ? 1 : 2);
    }
  });
  it('a surviving oracle landing blocker cancels every dependent reflected ray', () => {
    const state = position('oracle', [['king', 'h1', 20], ['rook', 'f4', 4], ['queen', 'g5', 6]]);
    state.intent = planned(state, 3).find(plan => plan.steps[0].path?.[0] === sq('f4'))!;
    expect(state.intent).toBeDefined();
    const preview = previewResponse(state);
    expect(preview.damage.rook).toBe(1);
    expect(preview.damage.queen).toBe(0);
    expect(preview.state.boss.anchor).toBe(sq('e6'));
    expect(preview.blockedSteps).toEqual([0, 1]);
  });
  it('cinder fire is only the four corner cells and persists for exactly one later response', () => {
    const state = position('furnace', [['king', 'h1', 20], ['rook', 'c5', 4], ['queen', 'd5', 6]]);
    const behavior = BOSS_BEHAVIORS.furnace;
    state.intent = behavior.cardPlans!(state, planned(state, 1), 'furnace_cinders', 1)[0];
    expect(state.intent.steps[0].cells).toEqual(['c5', 'f5', 'c8', 'f8'].map(sq).sort((a,b) => a-b));
    const preview = previewResponse(state);
    expect(preview.damage.rook).toBe(1); expect(preview.damage.queen).toBe(0);
    const next = preview.state; next.intent = { ...state.intent, steps: [], rest: true };
    const tick = previewResponse(next);
    expect(tick.damage.rook).toBe(1); expect(tick.state.fire).toEqual([]);
  });
  it.each(additions)('%s produces legal, immutable previews for every card and pattern at board edges', id => {
    const state = position(id, [['king', 'h1', 20], ['queen', 'g2', 6]]);
    for (const anchor of [0, 6, 24, 43, 54]) {
      state.boss.anchor = anchor;
      if (!bossCells(state.boss).length || bossCells(state.boss).some(cell => state.units.some(unit => unit.square === cell))) continue;
      for (const pattern of [1, 2, 3]) {
        const base = planned(state, pattern);
        const cards = BOSS_CARD_LIST.filter(card => card.boss === id).flatMap(card => BOSS_BEHAVIORS[id].cardPlans!(state, base, card.id, pattern));
        for (const candidate of [...base, ...cards]) {
          state.intent = candidate;
          const snapshot = JSON.stringify(state);
          const response = previewResponse(state);
          expect(JSON.stringify(state)).toBe(snapshot);
          expect(validateState(response.state)).toEqual([]);
          expect(candidate.steps.flatMap(step => step.cells).every(cell => Number.isInteger(cell) && cell >= 0 && cell < 64)).toBe(true);
        }
      }
    }
  });
});
