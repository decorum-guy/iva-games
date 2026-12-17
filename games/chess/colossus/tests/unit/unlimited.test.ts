import { describe, expect, it } from 'vitest';
import {
  applyAction, boardForecast, bossDifficulties, CAMPAIGN_BOSSES, createGame, editPractice,
  getActiveActor, getLeader, HUNT_BOSSES, legalActions,
  planIntent, publicView, replayGame, restoreGame, validateState,
  type Action, type CreateOptions, type GameState,
} from '../../src/core';
import { replayBalanceGame } from '../../src/engine/balance';
import { colossusPhaseAdapter } from '../../src/engine/search';

const end = { type: 'end' } as const;
const king = (s: GameState) => s.units.find(u => u.type === 'K')!;
const roundTrip = (s: GameState) => restoreGame(JSON.parse(JSON.stringify(s)));

function cooldown(options: CreateOptions) {
  return emptyDeckAt24(createGame({ ...options, shadowPawns: false }));
}

function emptyDeckAt24(s: GameState) {
  s.round = 24;
  s.boss.combatCount = 3;
  s.intent = planIntent(s);
  s.discard.push(...s.hand, ...s.secret!.playerDeck);
  s.hand = [];
  s.secret!.playerDeck = [];
  s.deckRemaining = 0;
  s.bossDiscard.push(...s.bossHand, ...s.secret!.bossDeck);
  s.bossHand = [];
  s.secret!.bossDeck = [];
  s.bossDeckRemaining = 0;
  return s;
}

describe('No forced deadline', () => {
  it('lets a king on 4 HP survive Core cooldown with no cards on Veteran', () => {
    const s = cooldown({ boss: 'pulsar', difficulty: 'veteran' });
    Object.assign(s.boss, { hp: 23, armor: 0 });
    king(s).hp = 4;
    expect(s.boss.maxHp).toBe(37);
    expect(s.intent.name.ru).toBe('Остывание ядра');
    const old = { ...s, roundLimit: 24 };
    expect(roundTrip(old)).toEqual(s);
    expect(publicView(old).roundLimit).toBeNull();
    expect(boardForecast(old)).toMatchObject({ lethal: false, pieces: { king: { max: 0 } } });
    const advice = colossusPhaseAdapter.apply({ game: publicView(old), responseResolved: false }, end, undefined);
    expect(advice.game.outcome).toBeNull();
    const next = applyAction(old, end);
    expect(next).toMatchObject({ round: 25, roundLimit: null, phase: 'army', outcome: null,
      deckRemaining: 0, hand: [], boss: { hp: 23, combatCount: 0 } });
    expect(king(next).hp).toBe(4);
    expect(roundTrip(next)).toEqual(next);
    expect(old.roundLimit).toBe(24);
  });

  for (const boss of HUNT_BOSSES) for (const difficulty of bossDifficulties(boss)) {
    it(`continues ${boss} on ${difficulty} in solo and shared fights`, () => {
      const modes: CreateOptions[] = [
        { mode: 'hunt' },
        { mode: 'builder', deployment: [{ type: 'K', square: 4 }, { type: 'R', square: 0 }] },
        { mode: 'practice' },
      ];
      for (const mode of modes) for (const coop of mode.mode === 'practice' ? [false] : [false, true]) {
        const s = cooldown({ ...mode, boss, difficulty, coop });
        expect(s.roundLimit).toBeNull();
        const restored = roundTrip({ ...s, roundLimit: 24 });
        expect(restored).toEqual(s);
        const first = applyAction(restored, end, getLeader(restored));
        if (coop) expect(first.consents.end).toEqual(['B']);
        const next = coop ? applyAction(roundTrip(first), end, 'A') : first;
        expect(next).toMatchObject({ phase: 'army', round: 25, roundLimit: null, outcome: null, hand: [], deckRemaining: 0 });
        if (coop) expect(getLeader(next)).toBe('A');
        expect(validateState(next)).toEqual([]);
      }
    });
  }

  for (const difficulty of bossDifficulties('regent')) for (const coop of [false, true]) {
    it(`continues all three campaign battles on ${difficulty}, shared=${coop}`, () => {
      let s = createGame({ mode: 'campaign', difficulty, coop, shadowPawns: false });
      for (const boss of CAMPAIGN_BOSSES) {
        expect(s).toMatchObject({ round: 1, roundLimit: null, boss: { id: boss } });
        Object.assign(s.boss, { hp: 3, armor: 0 });
        s.units.find(u => u.id === 'rook')!.square = 40; // a6, along the boss's rank
        s = roundTrip({ ...emptyDeckAt24(s), roundLimit: 24 });
        s = applyAction(s, end, getLeader(s));
        if (coop) s = applyAction(roundTrip(s), end, 'A');
        expect(s).toMatchObject({ round: 25, roundLimit: null, outcome: null });
        const strike = legalActions(s, 'rook').find(a => a.type === 'attack')!;
        s = roundTrip(applyAction(s, strike, getActiveActor(s)));
        if (boss !== CAMPAIGN_BOSSES.at(-1)) {
          expect(s.phase).toBe('camp');
          s = roundTrip(applyAction(s, { type: 'camp' }, getActiveActor(s)));
        }
      }
      expect(s.outcome).toEqual({ round: 25, winner: 'army', reason: 'boss-defeated' });
    });
  }

  it('keeps safe integer bounds without a 100,000 round cutoff', () => {
    const s = cooldown({});
    s.round = 100_000;
    expect(roundTrip(applyAction(s, end)).round).toBe(100_001);
    for (const round of [0, -1, 1.25, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(validateState({ ...s, round })).toContain('invalid-progress');
    }
    expect(() => applyAction({ ...s, round: Number.MAX_SAFE_INTEGER }, end)).toThrow('invalid-progress');
    expect(() => applyAction({ ...s, revision: Number.MAX_SAFE_INTEGER }, end)).toThrow('invalid-progress');
    expect(validateState({ ...s, roundLimit: 25 })).toContain('invalid-limit');
    expect(validateState({ ...s, practiceLimitChosen: true })).toContain('invalid-limit');
  });

  it('preserves the voluntary practice deadline across a reload, including its removal', () => {
    const free = cooldown({ mode: 'practice' });
    expect(roundTrip({ ...free, roundLimit: 24 }).roundLimit).toBeNull();
    const optedIn = roundTrip(editPractice(free, { roundLimit: 24 }));
    expect(applyAction(optedIn, end).outcome).toEqual({ round: 24, winner: 'boss', reason: 'limit' });
    const reset = roundTrip(editPractice(optedIn, { roundLimit: null }));
    expect(applyAction(reset, end)).toMatchObject({ round: 25, outcome: null });
    expect(roundTrip(createGame({ mode: 'practice', roundLimit: 24 })).roundLimit).toBe(24);
    expect(roundTrip({ ...free, roundLimit: 51 }).roundLimit).toBe(51);
    expect(createGame({ roundLimit: 24 }).roundLimit).toBeNull();
    for (const roundLimit of [-1, 0, 1001, 2.5, Infinity]) {
      expect(() => createGame({ mode: 'practice', roundLimit })).toThrow('invalid-limit');
    }
  });

  it('finishes by a real strike after 24 and keeps a promotion pending across that boundary', () => {
    const s = cooldown({ mode: 'practice' });
    const pawn = s.units.find(u => u.id === 'pawn-c')!;
    pawn.square = 58;
    const pending = applyAction(s, end);
    expect(pending.phase).toBe('promotion');
    const next = applyAction(roundTrip(pending), { type: 'promote', unitId: pawn.id, promotion: 'N' });
    expect(next.round).toBe(25);
    next.boss.hp = 3;
    next.boss.armor = 0;
    next.units.find(u => u.id === 'rook')!.square = 40;
    const won = applyAction(next, { type: 'attack', unitId: 'rook', target: 43 });
    expect(won.outcome).toEqual({ winner: 'army', reason: 'boss-defeated', round: 25 });
    expect(roundTrip(won)).toEqual(won);
  });

  it('replays an old loss unchanged but lets the same live fight reach a real defeat', () => {
    const options = { boss: 'leviathan', difficulty: 'initiate', bossCards: true, seed: 11 } as const;
    const first = createGame(options);
    const log: { action: Action }[] = [];
    let s = first;
    while (s.phase === 'army' && s.round < 25) {
      const action: Action = s.mustDiscard ? { type: 'discard', cardId: s.hand[0] } : end;
      log.push({ action });
      s = roundTrip(applyAction(s, action));
    }
    expect(s.round).toBe(25);
    expect(s.deckRemaining).toBe(0);
    const old = replayGame({ ...first, roundLimit: 24 }, log);
    expect(old.outcome).toEqual({ winner: 'boss', reason: 'limit', round: 24 });
    expect(roundTrip(old)).toEqual(old);
    expect(replayBalanceGame({ options, log, finalState: old })).toEqual(old);
    expect(replayGame(first, log)).toEqual(s);
    expect(applyAction(s, end).outcome).toEqual({ winner: 'boss', reason: 'king-dead', round: 25 });
    expect(() => applyAction(old, end)).toThrow('finished');
  });
});
