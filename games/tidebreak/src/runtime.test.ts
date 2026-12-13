import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { StartMatchRequest } from '@iva-games/session-kit';
import { TidebreakRuntime } from './runtime';
import { initialDrive } from './race';

function roster(n = 2): StartMatchRequest {
  return {
    roomId: 'room',
    startCommandId: 'first',
    rulesVersion: 'tidebreak@1',
    contentVersion: 'tidebreak-content@1',
    settings: { track: 2 },
    participants: Array.from({ length: n }, (_, i) => {
      const playerId = 'player' + i;
      return {
        playerId,
        displayName: 'Pilot ' + i,
        seatIndex: i,
        participantId: 'seat' + i,
        controller: { kind: 'human', playerId },
      };
    }),
  };
}
function input(seq: number, hull = 0, epoch = 'original') {
  return { seq, epoch, payload: { ...initialDrive(), throttle: 1, ready: true, hull, boost: true } };
}
describe('TIDEBREAK online', () => {
  it('starts six abreast, simulates all drivers, persists exact results and permits a fresh rematch', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'tidebreak-'));
    const path = join(directory, 'race.sqlite');
    let game = new TidebreakRuntime(path, false);
    try {
      const start = roster(6);
      const { matchId: id } = await game.createMatch(start);
      const ids = start.participants.map((p) => p.playerId!);
      for (const [i, p] of ids.entries()) {
        await game.liveConnect(id, p, 'original');
        game.liveInput(id, p, input(0, i));
      }
      game.advanceTicks(271);
      const first = await game.viewForPlayer(id, ids[2]);
      expect(first.phase).toBe('race');
      expect(first.race.racers).toHaveLength(6);
      expect(first.race.racers.every((p) => !p.s)).toBe(true);
      expect(first.race.hull).toBe(2);
      expect(new Set(first.race.racers.map((p) => p.paint)).size).toBe(6);
      expect(JSON.stringify(first)).not.toContain('player0');
      for (let seq = 1; seq <= 1900; seq++) {
        for (const p of ids) game.liveInput(id, p, input(seq));
        game.advanceTicks(12);
        if (seq === 72) {
          const snapshot = await game.viewForPlayer(id, ids[4]);
          expect(snapshot.race.hull).toBe(4);
          game.close();
          game = new TidebreakRuntime(path, false);
          expect((await game.viewForPlayer(id, ids[4])).race).toEqual(snapshot.race);
          for (const p of ids) await game.liveConnect(id, p, 'original');
        }
        if ((await game.status(id)).finished) break;
      }
      const result = await game.viewForPlayer(id, ids[4]);
      expect(result.phase).toBe('result');
      expect(result.pilots.every((p) => p.finish > 95 && p.finish < 245)).toBe(true);
      game.close();
      game = new TidebreakRuntime(path, false);
      expect((await game.viewForPlayer(id, ids[0])).pilots.map((p) => p.finish)).toEqual(
        result.pilots.map((p) => p.finish),
      );
      expect((await game.createMatch(start)).matchId).toBe(id);
      expect((await game.createMatch({ ...start, startCommandId: 'again' })).matchId).not.toBe(id);
    } finally {
      game.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
  it('rejects forged controls, wrong seats, stale sockets and stale inputs; times out abandoned races', async () => {
    const game = new TidebreakRuntime(':memory:', false);
    try {
      for (const n of [1, 7]) await expect(game.createMatch(roster(n))).rejects.toThrow();
      const { matchId: id } = await game.createMatch(roster());
      await expect(game.liveConnect(id, 'outsider', 'original')).rejects.toThrow();
      const p = 'player1';
      await game.liveConnect(id, p, 'original');
      for (const extra of [
        { axis: Infinity },
        { s: 3270 },
        { target: 99 },
        { hull: -1 },
        { hull: 6 },
        { use: 19 },
        { use: 1.9 },
        { item: 'mega' },
        { boost: 'yes' },
      ]) {
        expect(() =>
          game.liveInput(id, p, { ...input(1), payload: { ...input(1).payload, ...extra } }),
        ).toThrow();
      }
      await game.liveConnect(id, p, 'successor');
      game.liveDisconnect(id, p, 'original');
      expect(() => game.liveInput(id, p, input(2))).toThrow();
      game.advanceTicks(48 * 90);
      game.liveInput(id, p, input(7, 1, 'successor'));
      game.liveInput(id, p, input(2, 2, 'successor'));
      game.advanceTicks(15);
      expect((await game.liveSnapshot(id, p, 'successor')).lastAcceptedSeq).toBe(7);
      expect((await game.viewForPlayer(id, p)).race.boosting).toBe(true);
      game.advanceTicks(35);
      expect((await game.viewForPlayer(id, p)).race.boosting).toBe(false);
      game.liveDisconnect(id, p, 'successor');
      game.advanceTicks(360 * 90);
      expect(await game.status(id)).toEqual({ finished: true, outcome: { times: [null, null] } });
    } finally {
      game.close();
    }
  });
});
