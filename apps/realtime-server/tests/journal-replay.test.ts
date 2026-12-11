import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { normalizeInput, serializeWorld } from '@iva-games/forpost/core';
import { RealtimeStore } from '../src/store';
import { advanceForpost, controlChanges, replayJournal } from '../src/journal-replay';
import type { RecordedTick } from '../src/journal-replay';
import { writerFixture, writerHash } from '../scripts/writer-fixture';

const open: RealtimeStore[] = [], directories: string[] = [];
afterEach(() => { for (const store of open.splice(0)) if (store.db.open) store.close(); for (const path of directories.splice(0)) rmSync(path, { recursive: true, force: true }); });
it('replays each committed tick with its controller changes and exact world hash after reopening a native database', () => {
  const directory = mkdtempSync(join(tmpdir(), 'forpost-journal-')); directories.push(directory);
  const database = join(directory, 'saved.sqlite'), { world, match, leaseOwner } = writerFixture({ teamSize: 1, advanceTicks: 630, temporaryBot: false });
  match.manifest.runtime = 'fixture-original-runtime';
  const replay = (artifactId: string, snapshot: string, steps: Parameters<typeof replayJournal>[1]) => {
    expect(artifactId).toBe('fixture-original-runtime'); return replayJournal(snapshot, steps);
  };
  const store = new RealtimeStore(database, { replay }); open.push(store); store.create(match, leaseOwner);
  const previous = new Map<string, { generation: number; bot: boolean }>(), id = world.participants[0].id;
  const input = normalizeInput({ moveX: 1, moveZ: 0, aimX: 1, aimZ: 0, fireHeld: true, firePressSeq: 2 })!;
  for (let index = 1; index <= 105; index++) {
    const controls = [{ id, generation: index < 45 ? 1 : 2, bot: index > 35 && index < 45, rttMs: index % 20 }];
    const journal: RecordedTick = { type: 'tick', controls, inputs: { [id]: input }, controlChanges: controlChanges(controls, previous),
      actions: index === 22 ? [{ participantId: id, actionId: 'switch-mode', payload: { type: 'mode', mode: 'tactics' } }] : [] };
    advanceForpost(world, journal); match.world = serializeWorld(world); match.worldHash = writerHash(match.world);
    match.tick = world.tick; match.journalSeq++; match.lastHumanAt++; match.expiresAt++;
    match.controls[id] = { generation: controls[0].generation, connectionId: 'native-test-seat', lastActivity: match.lastHumanAt,
      lastInputAt: match.lastHumanAt, inputSeq: index + 10, consumed: index, temporaryBot: controls[0].bot };
    store.commit({ match, leaseOwner, journal, receipts: [] });
    if ([1, 21, 22, 30, 36, 44, 45, 59, 90, 105].includes(index)) expect(store.get(match.matchId)).toEqual(match);
  }
  const row = store.db.prepare('SELECT record_json,journal_seq FROM rt_matches').get() as { record_json: string; journal_seq: number };
  expect(JSON.parse(row.record_json).tick).toBe(720); expect(row.journal_seq).toBe(105);
  store.close(); const reopened = new RealtimeStore(database, { replay }); open.push(reopened);
  expect(reopened.get(match.matchId)).toEqual(match);
  const legacy = new RealtimeStore(database); open.push(legacy);
  expect(() => legacy.get(match.matchId)).toThrow('UNSUPPORTED_SAVED_RUNTIME');
  const firstTail = reopened.db.prepare('SELECT seq,world_hash FROM rt_journal WHERE seq=?').get(94) as { seq: number; world_hash: string };
  reopened.db.prepare('UPDATE rt_journal SET world_hash=? WHERE seq=?').run('changed',firstTail.seq);
  expect(() => reopened.get(match.matchId)).toThrow('RECOVERY_CHECKSUM');
  reopened.db.prepare('UPDATE rt_journal SET world_hash=? WHERE seq=?').run(firstTail.world_hash,firstTail.seq);
  const storedFrame = reopened.db.prepare('SELECT record_json FROM rt_journal WHERE seq=?').get(94) as { record_json: string };
  const changedFrame = JSON.parse(storedFrame.record_json); changedFrame.metadata.expiresAt++;
  reopened.db.prepare('UPDATE rt_journal SET record_json=? WHERE seq=?').run(JSON.stringify(changedFrame), 94);
  expect(() => reopened.get(match.matchId)).toThrow('RECOVERY_CHECKSUM');
  reopened.db.prepare('UPDATE rt_journal SET record_json=? WHERE seq=?').run(storedFrame.record_json, 94);
  match.journalSeq++; match.phase = 'paused'; match.pauseReason = 'SERVER_UPDATING';
  reopened.commit({ match, leaseOwner, journal: { type: 'drain' }, receipts: [] });
  expect(legacy.get(match.matchId)).toEqual(match);
});
