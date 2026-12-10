import { describe, expect, it } from 'vitest';
import type { Participant } from '@iva-games/session-kit';
import { GAMES, STANDARD_PLAYLIST } from './catalog';
import {
  advanceHotel,
  applyHotelAction,
  createHotelState,
  getHotelView,
  normalizeHotelSettings,
  rankPoints,
  setHotelInput,
} from './engine';
import { GAME_IDS } from './types';
import type { GameId, HotelState } from './types';

function roster(count = 2, difficulty: 'easy' | 'normal' | 'hard' = 'normal'): Participant[] {
  return Array.from({ length: count }, (_, seat) =>
    seat === 0
      ? {
          participantId: `p${seat}`,
          playerId: 'account-0',
          displayName: 'Human',
          seatIndex: seat,
          controller: { kind: 'human', playerId: 'account-0' },
        }
      : {
          participantId: `p${seat}`,
          playerId: null,
          displayName: `Bot ${seat}`,
          seatIndex: seat,
          controller: {
            kind: 'bot',
            botProfileId: `grand-hotel:${difficulty}`,
            botVersion: '1',
            difficulty,
          },
        }
  );
}
function make(
  game: GameId = 'ricochet',
  difficulty: 'easy' | 'normal' | 'hard' = 'normal',
  rounds = 1
) {
  return createHotelState({
    seed: 12391,
    participants: roster(2, difficulty),
    settings: { mode: 'custom', playlist: [{ gameId: game, rounds }], shuffle: false },
  });
}
function ready(s: HotelState, id = 'p0') {
  applyHotelAction(s, id, { phaseId: s.phaseId, action: { kind: 'ready' } });
}
function tick(s: HotelState, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) advanceHotel(s, 50);
}

describe('programme and scoring', () => {
  it('has twelve distinct games and the promised variable 32-round standard programme', () => {
    expect(GAMES).toHaveLength(12);
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(12);
    expect(STANDARD_PLAYLIST.reduce((n, p) => n + p.rounds, 0)).toBe(32);
    expect(STANDARD_PLAYLIST.filter((p) => p.rounds === 2).map((p) => p.gameId)).toEqual([
      'full-house',
      'lift',
      'ballet',
      'silent-cinema',
    ]);
    expect(normalizeHotelSettings({}).playlist).toEqual(STANDARD_PLAYLIST);
  });
  it('validates 1–10 custom rounds, uniqueness, booleans, unknown games and unknown settings', () => {
    const valid = {
      mode: 'custom',
      playlist: [
        { gameId: 'lift', rounds: 10 },
        { gameId: 'waltz', rounds: 1 },
      ],
      shuffle: true,
    };
    expect(normalizeHotelSettings(valid)).toEqual(valid);
    for (const rounds of [0, 11, 1.5, NaN, '2'])
      expect(() =>
        normalizeHotelSettings({ ...valid, playlist: [{ gameId: 'lift', rounds }] })
      ).toThrow();
    for (const input of [
      { ...valid, playlist: [] },
      { ...valid, playlist: [{ gameId: 'unknown', rounds: 1 }] },
      {
        ...valid,
        playlist: [
          { gameId: 'lift', rounds: 1 },
          { gameId: 'lift', rounds: 2 },
        ],
      },
      { ...valid, shuffle: 'yes' },
      { ...valid, seed: 4 },
    ])
      expect(() => normalizeHotelSettings(input)).toThrow();
  });
  it('keeps seeded shuffle deterministic without altering configured rounds', () => {
    const settings = { mode: 'custom', playlist: STANDARD_PLAYLIST, shuffle: true };
    const a = createHotelState({ seed: 87, participants: roster(), settings }),
      b = createHotelState({ seed: 87, participants: roster(), settings });
    expect(a.settings.playlist).toEqual(b.settings.playlist);
    expect(a.settings.playlist).not.toEqual(STANDARD_PLAYLIST);
    expect([...a.settings.playlist].sort((x, y) => x.gameId.localeCompare(y.gameId))).toEqual(
      [...STANDARD_PLAYLIST].sort((x, y) => x.gameId.localeCompare(y.gameId))
    );
  });
  it('splits tied occupied places and preserves a fixed ten-point game weight', () => {
    expect(rankPoints({ a: 20, b: 20, c: 0 })).toEqual({ a: 7.5, b: 7.5, c: 0 });
    expect(rankPoints({ a: 0, b: 0 })).toEqual({ a: 5, b: 5 });
    const s = make('second-take', 'normal', 3);
    for (let round = 0; round < 3; round++) {
      ready(s);
      s.arena.players[0].score = 10;
      s.arena.players[1].score = 0;
      s.arena.complete = true;
      advanceHotel(s, 50);
      expect(s.scores.p0).toBe(10);
      expect(s.scores.p1).toBe(0);
      ready(s);
    }
    expect(s.results).toHaveLength(3);
    expect(s.phase).toBe('show-result');
    ready(s);
    expect(s.phase).toBe('finished');
  });
  it('keeps cooperative success separate from competitive personal scores', () => {
    const s = make('prompter');
    ready(s);
    s.arena.players[0].score = 9;
    s.arena.players[1].score = 1;
    s.arena.success = true;
    s.arena.complete = true;
    advanceHotel(s, 50);
    expect(s.results[0].points).toEqual({});
    expect(s.results[0].success).toBe(true);
    expect(s.scores).toEqual({ p0: 0, p1: 0 });
  });
});

describe('phase, input and privacy boundaries', () => {
  it('requires every human at each briefing and never auto-starts from elapsed time', () => {
    const humans = roster().map(
      (p, i): Participant => ({
        ...p,
        playerId: `account-${i}`,
        controller: { kind: 'human', playerId: `account-${i}` },
      })
    );
    const s = createHotelState({ seed: 2, participants: humans, settings: {} });
    tick(s, 30);
    expect(s.phase).toBe('briefing');
    ready(s);
    ready(s);
    expect(s.ready).toEqual(['p0']);
    expect(s.phase).toBe('briefing');
    ready(s, 'p1');
    expect(s.phase).toBe('playing');
  });
  it('rejects old-phase actions and malformed current controls; ignores stale streaming input', () => {
    const s = make(),
      old = s.phaseId;
    ready(s);
    expect(() => applyHotelAction(s, 'p0', { phaseId: old, action: { kind: 'ready' } })).toThrow();
    const input = {
      phaseId: s.phaseId,
      moveX: 0,
      moveZ: 0,
      aimX: 0,
      aimZ: 0,
      held: false,
      secondary: false,
    };
    for (const invalid of [
      { ...input, moveX: 2 },
      { ...input, aimX: Infinity },
      { ...input, held: 'yes' },
      { ...input, playerId: 'p1' },
    ])
      expect(() => setHotelInput(s, 'p0', invalid)).toThrow();
    setHotelInput(s, 'p0', { ...input, phaseId: old, moveX: 1 });
    expect(s.inputs.p0).toBeUndefined();
    setHotelInput(s, 'p0', { ...input, moveX: 1 });
    tick(s, 0.4);
    expect(s.inputs.p0.moveX).toBe(0);
  });
  it('hides RNG seed, all pending bot decisions and briefing answers without mutating the server state', () => {
    const s = make('silent-cinema');
    const before = structuredClone(s);
    const view = getHotelView(s, 'p0');
    expect(view.arena.seed).toBe(0);
    expect(view.arena.secrets).toEqual({});
    expect(view.arena.data).toEqual({ briefing: true });
    expect(view.arena.entities).toEqual([]);
    expect(JSON.stringify(view)).not.toContain(String(s.seed));
    expect(view).not.toHaveProperty('pendingBotActions');
    expect(s).toEqual(before);
    ready(s);
    const a = getHotelView(s, 'p0'),
      b = getHotelView(s, 'p1');
    expect(a.arena.data.ownPrompt).not.toEqual(b.arena.data.ownPrompt);
    expect(a.arena.secrets).toEqual({});
    expect(a.arena.seed).toBe(0);
    expect(a.arena.data).not.toHaveProperty('prompts');
  });
  it('cancels queued bot actions and old held controls at phase changes', () => {
    const s = make('ballet', 'easy');
    ready(s);
    tick(s, 0.1);
    expect(Object.keys(s.pendingBotActions)).toHaveLength(1);
    s.arena.complete = true;
    advanceHotel(s, 50);
    expect(s.phase).toBe('round-result');
    expect(s.pendingBotActions).toEqual({});
    expect(s.inputs).toEqual({});
  });
});

describe('fair bot levels and complete programmes', () => {
  it('propagates difficulty, delays easy actions and lets hard bots react immediately', () => {
    const easy = make('ballet', 'easy'),
      hard = make('ballet', 'hard');
    ready(easy);
    ready(hard);
    tick(easy, 0.1);
    tick(hard, 0.1);
    expect(easy.arena.players[1].botDifficulty).toBe('easy');
    expect(hard.arena.players[1].botDifficulty).toBe('hard');
    expect(easy.arena.players[1].data.plan).toEqual([]);
    expect(hard.arena.players[1].data.plan).toHaveLength(1);
    tick(easy, 0.35);
    expect((easy.arena.players[1].data.plan as string[]).length).toBeGreaterThan(0);
    expect(Object.keys(easy.pendingBotActions).length).toBeLessThanOrEqual(1);
  });
  it('changes aim error without granting better weapons, health or private information', () => {
    const easy = make('ricochet', 'easy'),
      hard = make('ricochet', 'hard');
    ready(easy);
    ready(hard);
    tick(easy, 0.1);
    tick(hard, 0.1);
    expect(easy.arena.players.map((p) => p.health)).toEqual(
      hard.arena.players.map((p) => p.health)
    );
    expect(easy.inputs.p1.aimX).not.toBe(hard.inputs.p1.aimX);
    expect(easy.inputs.p1.aimZ).not.toBe(hard.inputs.p1.aimZ);
    expect(easy.arena.players[1].data.ammo).toBe(hard.arena.players[1].data.ammo);
    tick(easy, 0.6);
    expect(easy.inputAge.p1).toBeLessThan(0.15);
  });
  for (const count of [2, 3, 4, 5, 6])
    it(`accepts ${count} distinct seats`, () => {
      const s = createHotelState({ seed: 71, participants: roster(count), settings: {} });
      expect(s.arena.players).toHaveLength(count);
      expect(Object.keys(s.scores)).toHaveLength(count);
    });
  for (const count of [2, 6])
    it(`completes the actual 32-round programme with ${count} seats and a simulated clock`, () => {
      const s = createHotelState({ seed: 891, participants: roster(count), settings: {} });
      let previousTick = -1,
        previousResults = 0,
        iterations = 0;
      while (s.phase !== 'finished' && iterations < 12_000) {
        if (s.phase !== 'playing') ready(s);
        else advanceHotel(s, 250);
        expect(s.tick).toBeGreaterThanOrEqual(previousTick);
        expect(s.results.length).toBeGreaterThanOrEqual(previousResults);
        previousTick = s.tick;
        previousResults = s.results.length;
        iterations++;
      }
      expect(s.phase).toBe('finished');
      expect(s.results).toHaveLength(32);
      expect(new Set(s.results.map((r) => r.gameId))).toEqual(new Set(GAME_IDS));
      for (const value of Object.values(s.scores)) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(100);
      }
      for (const entry of STANDARD_PLAYLIST)
        expect(s.results.filter((r) => r.gameId === entry.gameId)).toHaveLength(entry.rounds);
      for (const p of s.arena.players)
        for (const value of [p.x, p.y, p.z, p.health, p.score])
          expect(Number.isFinite(value)).toBe(true);
    });
});
