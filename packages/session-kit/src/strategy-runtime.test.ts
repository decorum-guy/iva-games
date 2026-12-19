import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { StartMatchRequest } from './types';
import { StrategyRuntime } from './strategy-runtime';
const rules = {
  HZ: 2,
  END: 12,
  create: (_seed: number, seats: { name: string }[]) => ({ tick: 0, scores: seats.map(() => 0) }),
  parse: (v: unknown) => (v === 1 ? 1 : null),
  command: (s: { scores: number[] }, i: number, value: number) => {
    s.scores[i] += value;
  },
  step: (s: { tick: number }) => {
    s.tick++;
  },
  snapshot: (s: { tick: number; scores: number[] }, i: number) => ({ ...s, scores: [s.scores[i]] }),
  totals: (s: { scores: number[] }) => s.scores,
};
function start(id = 'one'): StartMatchRequest {
  return {
    rulesVersion: 'test@1',
    contentVersion: 'test-content@1',
    roomId: 'a',
    startCommandId: id,
    settings: { mode: 'crew' },
    participants: ['a', 'b'].map((playerId, seatIndex) => ({
      participantId: 'p' + seatIndex,
      playerId,
      seatIndex,
      controller: { kind: 'human', playerId },
      displayName: playerId,
    })),
  };
}
const runtime = (file = ':memory:') =>
  new StrategyRuntime<ReturnType<typeof rules.create>, number>(file, 'test', 'Test', rules, false);
describe('Simultaneous strategy sessions', () => {
  it('serializes an action once, keeps private views separate and rejects replaced control', async () => {
    const r = runtime();
    try {
      const { matchId: id } = await r.createMatch(start());
      expect(await r.createMatch(start())).toEqual({ matchId: id });
      await expect(r.createMatch(start('other'))).rejects.toMatchObject({ code: 'START_CONFLICT' });
      await expect(r.liveConnect(id, 'intruder', 'bad')).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await r.liveConnect(id, 'a', 'old');
      await r.liveConnect(id, 'a', 'new');
      r.liveDisconnect(id, 'a', 'old');
      const input = { epoch: 'new', seq: 5, payload: 1 };
      expect(() => r.liveInput(id, 'a', { ...input, epoch: 'old' })).toThrow();
      expect(() => r.liveInput(id, 'a', { ...input, payload: 5 })).toThrow();
      r.liveInput(id, 'a', input);
      r.liveInput(id, 'a', input);
      expect((await r.liveSnapshot(id, 'a', 'new')).view.state.scores).toEqual([1]);
      expect((await r.viewForPlayer(id, 'b')).state.scores).toEqual([0]);
      r.advanceTicks(13);
      expect(await r.status(id)).toEqual({
        finished: true,
        outcome: { scores: { p0: 1, p1: 0 }, winnerParticipantIds: ['p0'] },
      });
      r.liveInput(id, 'a', { ...input, seq: 6 });
      r.liveDisconnect(id, 'a', 'new');
      expect((await r.viewForPlayer(id, 'a')).state.scores).toEqual([1]);
    } finally {
      r.close();
    }
  });
  it('credits the right archived member after a middle seat is vacated', async () => {
    const r = runtime();
    try {
      const match = start();
      match.participants[1].seatIndex = 2;
      match.participants[1].participantId = 'remaining-guest';
      const { matchId: id } = await r.createMatch(match);
      await r.liveConnect(id, 'b', 'guest');
      r.liveInput(id, 'b', { epoch: 'guest', seq: 0, payload: 1 });
      r.advanceTicks(12);
      expect((await r.status(id)).outcome).toEqual({
        scores: { p0: 0, 'remaining-guest': 1 },
        winnerParticipantIds: ['remaining-guest'],
      });
    } finally {
      r.close();
    }
  });
  it('recovers after restart, isolates rematches and keeps a final receipt for late clients', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'strategy-rounds-'));
    const file = join(dir, 'matches.sqlite');
    let r = runtime(file);
    try {
      const { matchId: id } = await r.createMatch(start());
      r.advanceTicks(7);
      r.close();
      r = runtime(file);
      expect((await r.liveConnect(id, 'a', 'again')).tick).toBe(7);
      r.advanceTicks(5);
      const { matchId: rematch } = await r.createMatch(start('second'));
      expect(rematch).not.toEqual(id);
      expect((await r.viewForPlayer(rematch, 'b')).state.tick).toBe(0);
      expect((await r.viewForPlayer(id, 'b')).state.tick).toBe(12);
      await r.stopRoom('a', 'second');
      await expect(r.viewForPlayer(rematch, 'b')).rejects.toMatchObject({ code: 'MATCH_NOT_FOUND' });
      await expect(r.createMatch(start('second'))).rejects.toMatchObject({ code: 'START_CONFLICT' });
    } finally {
      r.close();
      rmSync(dir, { recursive: true });
    }
  });
  it('rejects invalid rosters and options before freezing the lobby', async () => {
    const r = runtime();
    try {
      const options = r.registration();
      expect(() => options.normalizeSettings?.({ mode: 'solo' })).toThrow();
      expect(() => options.normalizeSettings?.({ speed: 100 })).toThrow();
      const roster = start().participants;
      expect(() => options.validateRoom?.({ mode: 'pairs' }, 4, [...roster, roster[0]])).toThrow();
      expect(() => options.validateRoom?.({ mode: 'crew' }, 6, [...roster, ...roster, ...roster])).toThrow();
      await expect(r.createMatch({ ...start(), participants: [roster[0], roster[0]] })).rejects.toMatchObject(
        { code: 'INVALID_INPUT' },
      );
    } finally {
      r.close();
    }
  });
});
