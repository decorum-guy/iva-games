import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type Database from 'better-sqlite3';
import type { GameRegistration, RealtimeGameRuntime } from '@iva-games/session-kit';
import { createServerDiagnostics } from '@iva-games/session-kit/http';
import { PlatformService } from '../src/service';
import { openPlatformDatabase } from '../src/database';

const DAY = 86_400_000;
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'iva-database-audit-'));
  const now = { value: 1_800_000_000_000 };
  const logs: string[] = [];
  const diagnostics = createServerDiagnostics('platform-test', { now: () => now.value, write: line => logs.push(line) });
  // Small transport fixture; this does not represent a gameplay/balance test.
  const runtime: RealtimeGameRuntime = {
    wireVersion: 'audit-wire@1',
    createMatch: async command => ({ matchId: command.startCommandId }),
    viewForPlayer: async () => ({}), applyAction: async () => ({}), status: async () => ({ finished: false }),
    liveConnect: async () => ({ tick: 0, serverTime: now.value, lastAcceptedSeq: -1, view: {} }),
    liveSnapshot: async () => ({ tick: 0, serverTime: now.value, lastAcceptedSeq: -1, view: {} }),
    liveInput: () => {}, liveDisconnect: () => {},
  };
  const game: GameRegistration = { gameId: 'audit-fixture', title: 'Audit fixture', minPlayers: 2, maxPlayers: 2,
    supportsBots: true, rulesVersion: 'audit@1', contentVersion: 'audit@1', status: 'available', runtime };
  const databasePath = join(directory, 'platform.sqlite');
  const platform = new PlatformService({ databasePath, publicOrigin: 'http://audit.test', games: [game], now: () => now.value, diagnostics });
  cleanups.push(async () => { if (platform.db.open) platform.close(); await rm(directory, { recursive: true, force: true }); });
  await platform.ready;
  const playerId = platform.createTelegramAccount({ handle: 'audit_player', displayName: 'Audit player' });
  platform.db.prepare('UPDATE players SET email_verified=1 WHERE player_id=?').run(playerId);
  const issued = platform.createSession(playerId);
  let room = platform.createRoom(playerId, { gameId: game.gameId, capacity: 2 });
  room = platform.addBot(playerId, room.roomId, { expectedRevision: room.revision, difficulty: 'normal' });
  platform.setReady(playerId, room.roomId, { expectedRevision: room.revision, ready: true });
  platform.startRoom(playerId, room.roomId, { expectedRevision: room.revision });
  await platform.reconcile();
  room = platform.getRoom(playerId, room.roomId);
  return { directory, databasePath, now, logs, diagnostics, runtime, platform, playerId, ...issued, room };
}

describe('platform indexed reads and fresh authorization', () => {
  it('executes one fresh joined read per access and reuses its compiled statement', async () => {
    const f = await fixture();
    const original = f.platform.db.prepare.bind(f.platform.db);
    const statements: Database.Statement[] = [];
    const prepare = vi.spyOn(f.platform.db, 'prepare').mockImplementation(sql => {
      const statement = original(sql); statements.push(statement); return statement;
    });
    f.platform.realtimeAccess(f.token, f.room.roomId);
    expect(prepare).toHaveBeenCalledTimes(1);
    const read = vi.spyOn(statements[0], 'get');
    for (let i = 0; i < 100; i++) {
      expect(f.platform.realtimeAccess(f.token, f.room.roomId)).toMatchObject({ playerId: f.playerId, matchId: f.room.matchId });
    }
    expect(read).toHaveBeenCalledTimes(100);
    expect(prepare).toHaveBeenCalledTimes(1);
    // Reuse of SQL cannot retain revoked membership or authentication results.
    original('DELETE FROM room_members WHERE room_id=? AND player_id=?').run(f.room.roomId, f.playerId);
    expect(() => f.platform.realtimeAccess(f.token, f.room.roomId)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    f.platform.revokeSession(f.session.sessionHash);
    expect(() => f.platform.realtimeAccess(f.token, f.room.roomId)).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED' }));
  });

  it('enforces absolute/idle expiry at the original boundary and never refreshes an expired session', async () => {
    const f = await fixture();
    const update = f.platform.db.prepare('UPDATE web_sessions SET expires_at=?,last_seen_at=? WHERE session_hash=?');
    update.run(f.now.value, f.now.value, f.session.sessionHash);
    expect(() => f.platform.realtimeAccess(f.token, f.room.roomId, true)).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED' }));
    update.run(f.now.value + DAY, f.now.value - 7 * DAY, f.session.sessionHash);
    expect(() => f.platform.realtimeAccess(f.token, f.room.roomId, true)).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED' }));
    expect(f.platform.getSession(f.token, false)).toBeNull();
    update.run(f.now.value + DAY, f.now.value - 7 * DAY + 1, f.session.sessionHash);
    expect(f.platform.realtimeAccess(f.token, f.room.roomId, true).playerId).toBe(f.playerId);
    expect(f.platform.getSession(f.token, false)?.lastSeenAt).toBe(f.now.value);
    const anonymous = f.platform.createSession(null);
    expect(() => f.platform.realtimeAccess(anonymous.token, f.room.roomId)).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED' }));
  });

  it('upgrades an existing version-one database once while retaining data and the previous reader compatibility floor', async () => {
    const f = await fixture();
    const indexes = ['room_members_player', 'invitations_invitee', 'invitations_inviter', 'rooms_state', 'rooms_host_state'];
    // The previous main has precisely this version-one schema without the new
    // index ledger. Removing only those additive objects recreates that state.
    f.platform.db.exec(indexes.map(name => `DROP INDEX ${name}`).join(';'));
    f.platform.db.exec('DROP TABLE platform_additive_migrations');
    f.platform.close();
    for (let i = 0; i < 2; i++) {
      const db = openPlatformDatabase(f.databasePath);
      try {
        expect(db.pragma('user_version', { simple: true })).toBe(1);
        expect(db.prepare('SELECT * FROM platform_additive_migrations').all()).toEqual([{ version: 1, name: 'player_and_room_lookup_indexes' }]);
        expect(db.prepare('SELECT match_id FROM rooms WHERE room_id=?').get(f.room.roomId)).toEqual({ match_id: f.room.matchId });
        expect(db.prepare('SELECT session_hash FROM web_sessions WHERE session_hash=?').get(f.session.sessionHash)).toEqual({ session_hash: f.session.sessionHash });
        expect(db.pragma('quick_check', { simple: true })).toBe('ok');
        expect(db.pragma('foreign_key_check')).toEqual([]);
        const present = db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all() as { name: string }[];
        for (const name of indexes) expect(present.map(row => row.name)).toContain(name);
        const plans = [
          ['SELECT room_id FROM room_members WHERE player_id=?', 'room_members_player'],
          ["SELECT room_id FROM rooms WHERE state=?", 'rooms_state'],
          ['SELECT invitation_id FROM invitations WHERE invitee_id=?', 'invitations_invitee'],
          ['SELECT invitation_id FROM invitations WHERE inviter_id=?', 'invitations_inviter'],
        ];
        for (const [query, index] of plans) expect(JSON.stringify(db.prepare(`EXPLAIN QUERY PLAN ${query}`).all(f.playerId))).toContain(index);
      } finally { db.close(); }
    }
  });

  it('keeps named-column writes compatible with future additive columns', async () => {
    const f = await fixture();
    for (const table of ['players', 'web_sessions', 'rooms', 'room_members']) f.platform.db.exec(`ALTER TABLE ${table} ADD COLUMN optional_note TEXT`);
    const player = f.platform.createTelegramAccount({ handle: 'another_player', displayName: 'Another' });
    f.platform.db.prepare('UPDATE players SET email_verified=1 WHERE player_id=?').run(player);
    expect(f.platform.getSession(f.platform.createSession(player).token)?.playerId).toBe(player);
    const room = f.platform.createRoom(player, { gameId: 'audit-fixture', capacity: 2 });
    expect(f.platform.addBot(player, room.roomId, { expectedRevision: room.revision, difficulty: 'easy' }).members).toHaveLength(2);
  });

  it('reports a runtime status failure once per episode and resets after recovery', async () => {
    const f = await fixture();
    const failure = new Error('private game content and secret must not be logged');
    const status = vi.spyOn(f.runtime, 'status').mockRejectedValue(failure);
    await f.platform.reconcile(); await f.platform.reconcile();
    expect(f.diagnostics.snapshot().errors).toBe(1);
    expect(f.logs).toHaveLength(1);
    expect(f.logs[0]).toContain('RUNTIME_STATUS_FAILED');
    expect(f.logs[0]).not.toContain(failure.message);
    status.mockResolvedValue({ finished: false }); await f.platform.reconcile();
    status.mockRejectedValue(failure); await f.platform.reconcile();
    expect(f.diagnostics.snapshot().errors).toBe(2);
    expect(f.platform.getRoom(f.playerId, f.room.roomId).state).toBe('playing');
  });
});
