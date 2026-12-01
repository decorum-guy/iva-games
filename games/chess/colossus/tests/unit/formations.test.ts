import { describe, expect, it } from 'vitest';
import { CLASSIC, HUNT_BOSSES, applyAction, bossDifficulties, createGame, createTutorialGame, getActiveActor,
  huntFormation, knightSquares, legalActions, planIntent, publicView, restoreGame, validDraft } from '../../src/core';

describe('hunt formations', () => {
  it('deploys smaller, boss-specific armies at successive difficulties', () => {
    for (const boss of HUNT_BOSSES) {
      let previousSize = Infinity;
      for (const difficulty of bossDifficulties(boss)) {
        const state = createGame({ boss, difficulty });
        const ids = state.units.map(u => u.id);
        expect(new Set(ids)).toEqual(new Set(huntFormation(boss, difficulty)));
        expect(ids.length).toBeLessThan(previousSize);
        previousSize = ids.length;
        expect(state.units.filter(u => u.type === 'N').length).toBeLessThanOrEqual(2);
        expect(restoreGame(JSON.parse(JSON.stringify(state)))).toEqual(state);
      }
    }
    const oracle = createGame({ boss: 'oracle', difficulty: 'abyss' });
    expect(oracle.units.filter(u => u.type === 'B')).toHaveLength(2);
    expect(oracle.units.some(u => u.type === 'R')).toBe(false);
    expect(createGame({boss: 'spire'}).units.filter(u => u.type === 'N')).toHaveLength(2);
  });

  it('keeps ongoing classic hunts and the campaign, practice and teaching armies intact', () => {
    const standardIds = CLASSIC.map(home => home[0]);
    const old = createGame({ boss: 'oracle', mode: 'practice' });
    old.mode = 'hunt'; old.assisted = false;
    const restored = restoreGame(JSON.parse(JSON.stringify(old)));
    expect(restored.units.map(u => u.id)).toEqual(standardIds);
    expect(restoreGame(applyAction(restored, { type: 'end' })).round).toBe(2);
    for (const state of [createTutorialGame(), createGame({ mode: 'campaign' }), createGame({ mode: 'practice' })]) {
      expect(state.units.map(u => u.id)).toEqual(standardIds);
      expect(state.formation).toBeUndefined();
    }
  });

  it('validates the draft and keeps the royal piece and pawn limits on creation and restore', () => {
    const minimal = ['king', 'knight', 'knight-b', 'pawn-c'];
    for (const invalid of [[], minimal.slice(1), minimal.slice(0,-1), minimal.concat('knight-b'), minimal.concat('knight-x')]) {
      expect(() => createGame({ boss: 'pulsar', formation: invalid })).toThrow('invalid-formation');
    }
    expect(validDraft([...minimal,'queen','rook','pawn-e'], 'veteran')).toBe(true);
    expect(validDraft([...minimal,'pawn-e'], 'abyss')).toBe(false);
    expect(validDraft([...minimal,'queen','rook'], 'abyss')).toBe(false);
    expect(() => createGame({ boss: 'oracle', formation: minimal })).toThrow('invalid-formation');
    expect(() => createGame({ boss: 'pulsar', mode: 'campaign', formation: minimal })).toThrow('invalid-formation');
    const custom = createGame({ boss: 'pulsar', formation: minimal });
    const copied = publicView(custom);
    copied.formation!.pop();
    expect(custom.formation).toHaveLength(4);
    expect(() => restoreGame({ ...custom, units: custom.units.slice(1) })).toThrow('invalid-units');
  });

  it('assigns a usable army to both commanders even for a draft of originally A-only slots', () => {
    const state = createGame({ boss: 'pulsar', coop: true, formation: ['king','knight','rook','pawn-e'] });
    expect(state.units.filter(u => u.owner === 'A')).toHaveLength(2);
    const action = legalActions(state, undefined, 'A').find(a => a.type === 'guard')!;
    const next = applyAction(state, action, 'A');
    expect(getActiveActor(next)).toBe('B');
    expect(legalActions(next, undefined, 'B').some(a => a.type === 'move')).toBe(true);
    expect(restoreGame(next)).toEqual(next);
  });

  it.each([
    { pair: ['knight','knight-b'], geometry: 'knight' },
    { pair: ['rook','rook-h'], geometry: 'file' },
    { pair: ['bishop','bishop-f'], geometry: 'diagonal' },
  ])('declares $geometry geometry on the second combat response for the matching draft', ({pair, geometry}) => {
    const state = createGame({ boss: 'pulsar', formation: ['king', ...pair, 'pawn-e'], bossCards: false });
    const next = applyAction(state, { type: 'end' });
    const plan = next.intent;
    expect(plan.pattern).toBe(3);
    const [leap, strike] = plan.steps;
    const landing = leap.path!.at(-1)!;
    if (geometry === 'knight') expect(new Set(strike.cells)).toEqual(new Set(knightSquares(landing)));
    else {
      expect(strike.kind).toBe('rays');
      expect(strike.cells.length).toBeGreaterThan(0);
      for (const cell of strike.cells) {
        const dx = Math.abs(cell % 8 - landing % 8);
        const dy = Math.abs(Math.floor(cell / 8) - Math.floor(landing / 8));
        expect(geometry === 'diagonal' ? dx === dy : dx === 0 || dy === 0).toBe(true);
      }
    }
    expect(planIntent(publicView(next))).toEqual(plan);
  });
});
