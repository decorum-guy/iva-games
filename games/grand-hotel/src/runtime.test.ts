import { afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { createServerDiagnostics, type ServerDiagnostics } from '@iva-games/session-kit/http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ActionEnvelope, Participant, StartMatchRequest } from '@iva-games/session-kit';
import { HOTEL_CONTENT, HOTEL_RULES } from './catalog';
import { HotelRuntime } from './runtime';
import type { HotelView } from './types';

const human = (seat: number): Participant => ({
  participantId: `seat-${seat}`,
  playerId: `human-${seat}`,
  displayName: `Guest ${seat}`,
  seatIndex: seat,
  controller: { kind: 'human', playerId: `human-${seat}` },
});
const bot: Participant = {
  participantId: 'bot-seat',
  playerId: null,
  displayName: 'Bot Porter',
  seatIndex: 1,
  controller: {
    kind: 'bot',
    botProfileId: 'grand-hotel:normal',
    botVersion: '1',
    difficulty: 'normal',
  },
};
const runtimes: HotelRuntime[] = [];
const directories: string[] = [];
function fixture(persist = false, diagnostics?: ServerDiagnostics) {
  let now = 100000;
  const directory = persist ? mkdtempSync(join(tmpdir(), 'grand-hotel-test-')) : '';
  if (directory) directories.push(directory);
  const databasePath = persist ? join(directory, 'grand-hotel.sqlite') : ':memory:';
  const runtime = new HotelRuntime({ databasePath, now: () => now, autoTick: false, diagnostics });
  runtimes.push(runtime);
  const start: StartMatchRequest = {
    startCommandId: 'start-command-001',
    roomId: 'room-001',
    rulesVersion: HOTEL_RULES,
    contentVersion: HOTEL_CONTENT,
    participants: [human(0), human(1)],
    settings: { mode: 'custom', playlist: [{ gameId: 'ricochet', rounds: 1 }], shuffle: false },
  };
  return {
    runtime,
    start,
    databasePath,
    now: () => now,
    tick: (ms: number) => {
      for (let left = ms; left > 0; left -= 50) {
        now += Math.min(left, 50);
        runtime.pump();
      }
    },
    skip: (ms: number) => {
      now += ms;
    },
  };
}
function command(view: HotelView, id: string, kind = 'ready'): ActionEnvelope {
  return {
    actionId: id,
    expectedRevision: view.revision,
    payload: { phaseId: view.phaseId, action: { kind } },
  };
}
afterEach(() => {
  for (const runtime of runtimes) runtime.close();
  runtimes.length = 0;
  for (const path of directories) rmSync(path, { recursive: true, force: true });
  directories.length = 0;
});

describe('durable Grand Hotel runtime', () => {
  it('logs a failed checkpoint once, hides its payload and isolates another connected match', async () => {
    const lines: string[] = [];
    const diagnostics = createServerDiagnostics('platform', { write: line => lines.push(line) });
    const f = fixture(true, diagnostics), database = new Database(f.databasePath);
    try {
      const failed = await f.runtime.createMatch(f.start);
      const healthy = await f.runtime.createMatch({ ...f.start, roomId: 'room-healthy', startCommandId: 'start-healthy' });
      await f.runtime.liveConnect(failed.matchId, 'human-0', 'failed-epoch');
      await f.runtime.liveConnect(healthy.matchId, 'human-0', 'healthy-epoch');
      database.exec("CREATE TRIGGER reject_checkpoint BEFORE UPDATE ON hotel_matches WHEN NEW.room_id = 'room-001' BEGIN SELECT RAISE(FAIL, 'private-database-payload'); END");
      f.tick(2500);
      await expect(f.runtime.viewForPlayer(failed.matchId, 'human-0')).rejects.toMatchObject({ code: 'GAME_STORAGE_UNAVAILABLE' });
      await expect(f.runtime.liveSnapshot(healthy.matchId, 'human-0', 'healthy-epoch')).resolves.toHaveProperty('view');
      expect(lines).toHaveLength(1);
      expect(JSON.parse(lines[0])).toMatchObject({ event: 'RUNTIME_MATCH_FAILED', gameId: 'grand-hotel', matchId: failed.matchId,
        error: { type: 'SqliteError', code: 'SQLITE_CONSTRAINT' } });
      expect(lines[0]).not.toContain('private-database-payload');
    } finally { database.exec('DROP TRIGGER IF EXISTS reject_checkpoint'); database.close(); }
  });

  it('creates once, pins settings and rejects conflicting starts and invalid identities', async () => {
    const f = fixture();
    const first = await f.runtime.createMatch(f.start);
    expect(await f.runtime.createMatch(structuredClone(f.start))).toEqual(first);
    await expect(
      f.runtime.createMatch({
        ...f.start,
        settings: {
          mode: 'custom',
          playlist: [{ gameId: 'billiards', rounds: 1 }],
          shuffle: false,
        },
      })
    ).rejects.toMatchObject({ code: 'START_CONFLICT' });
    await expect(f.runtime.viewForPlayer(first.matchId, 'outsider')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      f.runtime.createMatch({
        ...f.start,
        roomId: 'other',
        startCommandId: 'new-command',
        participants: [human(0), human(0)],
      })
    ).rejects.toMatchObject({ code: 'INVALID_ROSTER' });
    await expect(
      f.runtime.createMatch({
        ...f.start,
        roomId: 'other',
        startCommandId: 'new-command',
        participants: [
          {
            ...bot,
            controller: {
              ...bot.controller,
              kind: 'bot',
              botProfileId: 'bad',
              botVersion: '1',
              difficulty: 'normal',
            },
          },
          human(0),
        ],
      })
    ).rejects.toMatchObject({ code: 'INCOMPATIBLE_VERSION' });
  });

  it('replays the same durable receipt, permits concurrent phase actions and rejects a changed ID', async () => {
    const f = fixture();
    const { matchId } = await f.runtime.createMatch(f.start);
    const a = await f.runtime.viewForPlayer(matchId, 'human-0'),
      b = await f.runtime.viewForPlayer(matchId, 'human-1');
    const action = command(a, 'ready-action-001');
    const response = await f.runtime.applyAction(matchId, 'human-0', action);
    expect(response.ready).toEqual(['seat-0']);
    // Bob uses his original revision; same phase is the concurrency boundary.
    const playing = await f.runtime.applyAction(matchId, 'human-1', command(b, 'ready-action-002'));
    expect(playing.phase).toBe('playing');
    expect(await f.runtime.applyAction(matchId, 'human-0', action)).toEqual(response);
    await expect(
      f.runtime.applyAction(matchId, 'human-0', {
        ...action,
        payload: { phaseId: playing.phaseId, action: { kind: 'ready' } },
      })
    ).rejects.toMatchObject({ code: 'ACTION_ID_REUSED' });
    await expect(
      f.runtime.applyAction(matchId, 'human-0', command(a, 'old-phase-action'))
    ).rejects.toMatchObject({ code: 'STALE_PHASE' });
    await expect(
      f.runtime.applyAction(matchId, 'human-0', {
        ...command(playing, 'future-revision'),
        expectedRevision: 999999,
      })
    ).rejects.toMatchObject({ code: 'STALE_REVISION' });
    expect((await f.runtime.viewForPlayer(matchId, 'human-0')).revision).toBe(playing.revision);
  });

  it('keeps per-seat epochs, drops duplicate input and neutralizes stale or disconnected controls', async () => {
    const f = fixture();
    const { matchId } = await f.runtime.createMatch(f.start);
    await f.runtime.liveConnect(matchId, 'human-0', 'epoch-old');
    await f.runtime.liveConnect(matchId, 'human-1', 'epoch-bob');
    let v = await f.runtime.viewForPlayer(matchId, 'human-0');
    await f.runtime.applyAction(matchId, 'human-0', command(v, 'ready-input-test-a'));
    v = await f.runtime.viewForPlayer(matchId, 'human-1');
    v = await f.runtime.applyAction(matchId, 'human-1', command(v, 'ready-input-test-b'));
    const input = {
      phaseId: v.phaseId,
      moveX: 0.5,
      moveZ: 0,
      aimX: 1,
      aimZ: 1,
      held: false,
      secondary: false,
    };
    f.runtime.liveInput(matchId, 'human-0', { epoch: 'epoch-old', seq: 0, payload: input });
    f.tick(100);
    const moved = await f.runtime.viewForPlayer(matchId, 'human-0');
    expect(moved.arena.players[0].x).not.toBe(v.arena.players[0].x);
    f.runtime.liveInput(matchId, 'human-0', {
      epoch: 'epoch-old',
      seq: 0,
      payload: { ...input, moveX: -1 },
    });
    expect((await f.runtime.liveSnapshot(matchId, 'human-0', 'epoch-old')).lastAcceptedSeq).toBe(0);
    const next = await f.runtime.liveConnect(matchId, 'human-0', 'epoch-new');
    expect(next.lastAcceptedSeq).toBe(-1);
    expect(() =>
      f.runtime.liveInput(matchId, 'human-0', { epoch: 'epoch-old', seq: 1, payload: input })
    ).toThrowError(/другой вкладке/);
    f.runtime.liveDisconnect(matchId, 'human-0', 'epoch-old');
    f.runtime.liveInput(matchId, 'human-0', { epoch: 'epoch-new', seq: 0, payload: input });
    f.tick(500);
    const stopped = await f.runtime.viewForPlayer(matchId, 'human-0');
    f.tick(150);
    expect((await f.runtime.viewForPlayer(matchId, 'human-0')).arena.players[0].x).toBeCloseTo(
      stopped.arena.players[0].x
    );
    f.runtime.liveInput(matchId, 'human-0', { epoch: 'epoch-new', seq: 1, payload: input });
    f.runtime.liveDisconnect(matchId, 'human-0', 'epoch-new');
    const disconnected = await f.runtime.viewForPlayer(matchId, 'human-0');
    f.tick(100);
    expect((await f.runtime.viewForPlayer(matchId, 'human-0')).arena.players[0].x).toBeCloseTo(
      disconnected.arena.players[0].x
    );
  });

  it('validates malicious inputs without acknowledging them or changing simulation', async () => {
    const f = fixture();
    f.start.participants = [human(0), bot];
    const { matchId } = await f.runtime.createMatch(f.start);
    await f.runtime.liveConnect(matchId, 'human-0', 'epoch-test');
    const view = await f.runtime.viewForPlayer(matchId, 'human-0');
    const playing = await f.runtime.applyAction(
      matchId,
      'human-0',
      command(view, 'ready-malformed')
    );
    const input = {
      phaseId: playing.phaseId,
      moveX: 0,
      moveZ: 0,
      aimX: 1,
      aimZ: 1,
      held: false,
      secondary: false,
    };
    for (const payload of [
      { ...input, moveX: 2 },
      { ...input, aimX: NaN },
      { ...input, seat: 'seat-1' },
      { ...input, held: 1 },
      null,
    ]) {
      expect(() =>
        f.runtime.liveInput(matchId, 'human-0', { epoch: 'epoch-test', seq: 0, payload })
      ).toThrow();
    }
    expect((await f.runtime.liveSnapshot(matchId, 'human-0', 'epoch-test')).lastAcceptedSeq).toBe(
      -1
    );
    f.runtime.liveInput(matchId, 'human-0', {
      epoch: 'epoch-test',
      seq: 0,
      payload: { ...input, phaseId: 'old-phase' },
    });
    expect((await f.runtime.liveSnapshot(matchId, 'human-0', 'epoch-test')).lastAcceptedSeq).toBe(
      -1
    );
  });

  it('pauses a wholly disconnected room and recovers checkpoint + receipts after reopening SQLite', async () => {
    const f = fixture(true);
    f.start.participants = [human(0), bot];
    const { matchId } = await f.runtime.createMatch(f.start);
    const a = await f.runtime.liveConnect(matchId, 'human-0', 'before-restart');
    const ready = command(a.view as HotelView, 'durable-ready');
    const receipt = await f.runtime.applyAction(matchId, 'human-0', ready);
    f.tick(650);
    f.runtime.liveDisconnect(matchId, 'human-0', 'before-restart');
    const before = await f.runtime.viewForPlayer(matchId, 'human-0');
    f.skip(86400000);
    f.runtime.pump();
    expect((await f.runtime.viewForPlayer(matchId, 'human-0')).arena.elapsed).toBe(
      before.arena.elapsed
    );
    f.runtime.close();
    const reopened = new HotelRuntime({
      databasePath: f.databasePath,
      now: f.now,
      autoTick: false,
    });
    runtimes.push(reopened);
    const recovered = await reopened.liveConnect(matchId, 'human-0', 'after-restart');
    expect((recovered.view as HotelView).arena.elapsed).toBe(before.arena.elapsed);
    expect(recovered.lastAcceptedSeq).toBe(-1);
    expect(await reopened.applyAction(matchId, 'human-0', ready)).toEqual(receipt);
    expect(await reopened.createMatch(f.start)).toEqual({ matchId });
  });

  it('keeps briefing answers and other guests’ private data out of snapshots', async () => {
    const f = fixture();
    f.start.settings = {
      mode: 'custom',
      playlist: [{ gameId: 'silent-cinema', rounds: 1 }],
      shuffle: false,
    };
    const { matchId } = await f.runtime.createMatch(f.start);
    const a = await f.runtime.liveConnect(matchId, 'human-0', 'privacy-a');
    const b = await f.runtime.liveConnect(matchId, 'human-1', 'privacy-b');
    expect((a.view as HotelView).arena.secrets).toEqual({});
    expect((b.view as HotelView).arena.secrets).toEqual({});
    expect((a.view as HotelView).arena.data).toEqual({ briefing: true });
    expect((a.view as HotelView).you).toBe('seat-0');
    expect((b.view as HotelView).you).toBe('seat-1');
    expect((a.view as HotelView).arena.entities).toEqual([]);
  });
});
