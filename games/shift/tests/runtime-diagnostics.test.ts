import { expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServerDiagnostics } from '@iva-games/session-kit/http';
import type { StartMatchRequest } from '@iva-games/session-kit';
import { ShiftRuntime } from '../src/server/runtime';

it('records one failed SQLite checkpoint with its match and keeps another match ticking', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'shift-diagnostics-'));
  const path = join(directory, 'runtime.sqlite'), lines: string[] = [];
  const diagnostics = createServerDiagnostics('platform', { write: line => lines.push(line) });
  const runtime = new ShiftRuntime({ databasePath: path, autoTick: false, diagnostics });
  const database = new Database(path);
  const request = (roomId: string): StartMatchRequest => ({
    startCommandId: roomId, roomId, rulesVersion: 'shift@1', contentVersion: 'shift-content@1',
    settings: { arena: 'foundry', teamSize: 2, rotateRoles: false, difficulty: 'normal' },
    participants: Array.from({ length: 4 }, (_, seatIndex) => ({
      participantId: `seat-${seatIndex}`, playerId: `player-${seatIndex}`, displayName: `Player ${seatIndex}`, seatIndex,
      controller: { kind: 'human' as const, playerId: `player-${seatIndex}` },
    })),
  });
  try {
    const failed = await runtime.createMatch(request('room-failed'));
    const healthy = await runtime.createMatch(request('room-healthy'));
    await runtime.liveConnect(failed.matchId, 'player-0', 'failed-epoch');
    const initial = await runtime.liveConnect(healthy.matchId, 'player-0', 'healthy-epoch');
    database.exec("CREATE TRIGGER reject_checkpoint BEFORE UPDATE ON shift_matches WHEN NEW.room_id = 'room-failed' BEGIN SELECT RAISE(FAIL, 'private-database-payload'); END");
    runtime.advanceTicks(250);
    await expect(runtime.viewForPlayer(failed.matchId, 'player-0')).rejects.toMatchObject({ code: 'LIVE_UNAVAILABLE' });
    expect((await runtime.liveSnapshot(healthy.matchId, 'player-0', 'healthy-epoch')).tick).toBeGreaterThan(initial.tick);
    runtime.advanceTicks(200);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ event: 'RUNTIME_MATCH_FAILED', gameId: 'shift', matchId: failed.matchId,
      error: { type: 'SqliteError', code: 'SQLITE_CONSTRAINT' } });
    expect(JSON.parse(lines[0]).error.frames.length).toBeGreaterThan(0);
    expect(lines[0]).not.toContain('private-database-payload');
    expect(diagnostics.snapshot().errors).toBe(1);
  } finally {
    database.exec('DROP TRIGGER IF EXISTS reject_checkpoint'); database.close();
    runtime.close(); rmSync(directory, { recursive: true, force: true });
  }
});
