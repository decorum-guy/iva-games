import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { performance } from 'node:perf_hooks';
import type { Commit, StoredMatch, StoredStart } from '../src/store';
import type { NewMatch, Peer } from '../src/runtime';
import type { World } from '@iva-games/forpost/core';

const io = vi.hoisted(() => ({ records: new Map<string, StoredMatch>(), starts: new Map<string, StoredStart>(), results: [] as unknown[], finish: false,
  tickWriteDelayMs: 0,
  release: [] as (() => void)[], admissionBarrier: null as null | Promise<void>,
  barrier: null as null | { wait: Promise<void>; entered: (value: { match: StoredMatch }) => void } }));
vi.mock('../src/worker-rpc', async () => {
  const core = await import('@iva-games/forpost/core');
  return { WorkerRpc: class {
    private worlds = new Map<string, World>();
    private store: boolean;
    constructor(path: URL) { this.store = path.href.endsWith('/store-worker.js'); }
    async call(method: string, ...args: unknown[]) {
      if (this.store) {
        if (method === 'restorableIds') return [...io.records.keys()];
        if (method === 'get') return structuredClone(io.records.get(args[0] as string) ?? null);
        if (method === 'acquire') {
          const saved = structuredClone(io.records.get(args[0] as string)!);
          saved.ownerEpoch++; saved.epoch++;
          for (const control of Object.values(saved.controls)) { control.connectionId = null; control.generation++; }
          io.records.set(saved.matchId, saved); return structuredClone(saved);
        }
        if (method === 'starts') return [...io.starts.values()].map(value => structuredClone(value));
        if (method === 'byStart') return [...io.records.values()].find(match => match.startId === args[0]) ?? null;
        if (method === 'enqueueStart') {
          const input = args[0] as StoredStart, old = io.starts.get(input.startId);
          if (old) { if (old.fingerprint !== input.fingerprint) throw new Error('START_CONFLICT'); return structuredClone(old); }
          if ([...io.starts.values()].some(start => start.hostId === input.hostId)) throw new Error('HOST_START_PENDING');
          const start = { ...input, ordinal: io.starts.size + 1, createdAt: Date.now(), reservationId: null, reservedUntil: null, leaseOwner: null };
          io.starts.set(start.startId, start); return structuredClone(start);
        }
        if (method === 'reserveStart') {
          const entry = io.starts.get(args[0] as string)!;
          if (entry !== [...io.starts.values()][0]) throw new Error('SERVER_BUSY');
          entry.reservationId = args[3] as string; entry.reservedUntil = Date.now() + 15_000; entry.leaseOwner = args[2] as string;
          return structuredClone(entry);
        }
        if (method === 'cancelStart') { const entry = io.starts.get(args[0] as string); if (entry && entry.hostId === args[1] && !entry.reservationId) io.starts.delete(entry.startId); return; }
        if (method === 'releaseStart') { const entry = io.starts.get(args[0] as string); if (entry && entry.leaseOwner === args[1] && entry.reservationId === args[2]) { entry.reservationId = null; entry.reservedUntil = null; entry.leaseOwner = null; } return; }
        if (method === 'create') { const match = structuredClone(args[0] as StoredMatch); io.records.set(match.matchId, match); io.starts.delete(match.startId); return structuredClone(match); }
        if (method === 'checkAdmission') { await io.admissionBarrier; return true; }
        if (method === 'commit') {
          const value = structuredClone(args[0] as Commit), barrier = io.barrier;
          io.barrier = null;
          if (barrier) { barrier.entered(value); await barrier.wait; }
          if (io.tickWriteDelayMs && (value.journal as { type: string }).type === 'tick') {
            await new Promise(resolve => setTimeout(resolve, io.tickWriteDelayMs));
          }
          io.records.set(value.match.matchId, value.match); if (value.result) io.results.push(value.result);
        }
        return null;
      }
      if (method === 'drop') { this.worlds.delete(args[0] as string); return; }
      let world: World;
      if (method === 'create') { world = core.createWorld(args[0] as Parameters<typeof core.createWorld>[0]); this.worlds.set(world.matchId, world); }
      else if (method === 'load') { world = core.deserializeWorld(args[0] as string); this.worlds.set(world.matchId, world); }
      else {
        world = this.worlds.get(args[0] as string)!; world.tick++;
        if (io.finish) { world.phase = 'finished'; world.winner = 'A'; world.resultId = world.matchId + ':result'; }
      }
      return { world: core.serializeWorld(world), tick: world.tick, phase: world.phase,
        outcome: world.phase === 'finished' ? { winner: world.winner, resultId: world.resultId, operations: [] } : null,
        views: Object.fromEntries(world.participants.map(person => [person.id, core.viewForPlayer(world, person.id)])), results: [] };
    }
    async stop() {}
  } };
});
import { RealtimeRuntime } from '../src/runtime';

const runtimes: RealtimeRuntime[] = [];
beforeEach(() => {
  io.records.clear(); io.starts.clear(); io.results.length = 0; io.release.length = 0; io.finish = false; io.barrier = null; io.admissionBarrier = null; io.tickWriteDelayMs = 0;
  vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date('2026-11-28T00:00:00Z'));
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now() - Date.parse('2026-11-28T00:00:00Z'));
});
afterEach(async () => {
  for (const release of io.release) release(); await vi.advanceTimersByTimeAsync(0);
  for (const runtime of runtimes) await runtime.close().catch(() => {});
  runtimes.length = 0; vi.restoreAllMocks(); vi.useRealTimers();
});

async function fixture() {
  const runtime = new RealtimeRuntime({ databasePath: '/unused-controlled-writer.sqlite', maxRooms: 4, artifactId: 'test-runtime',
    resourceSample: () => ({ memoryLimitBytes: 8 * 1024 ** 3, memoryUsedBytes: 128 * 1024 ** 2, availableMemoryBytes: 7 * 1024 ** 3,
      memorySource: 'cgroup', cpuSource: 'cgroup', cpuCores: 2, cpuMsPerSecond: 0, valid: true }) });
  runtimes.push(runtime); await runtime.ready;
  const input: NewMatch = { startId: 'start', roomId: 'room', kind: 'practice', ownerHash: 'owner', rulesVersion: 'forpost-0.1', contentVersion: 'forpost-content-1',
    roster: [{ participantId: 'human', playerId: 'player', displayName: 'Human fixture', team: 'A', controller: 'human' },
      { participantId: 'bot', playerId: null, displayName: 'Explicit bot fixture', team: 'B', controller: 'bot' }],
    config: { mapId: 'FP01', teamSize: 1, seed: 5, mode: 'training', participants: [
      { id: 'human', name: 'Human fixture', team: 'A', controller: 'human' }, { id: 'bot', name: 'Explicit bot fixture', team: 'B', controller: 'bot' }] } };
  const match = await runtime.create(input);
  const sent: Record<string, unknown>[] = [];
  const peer: Peer = { id: 'socket-1', claims: { issuer: 'iva-realtime-practice', audience: 'iva-realtime', keyId: 'test-key', ticketId: 'ticket',
    playerId: 'player', participantId: 'human', matchId: match.matchId, roomId: 'room', rosterHash: match.rosterHash, gameId: 'forpost', protocolVersion: 1,
    rulesVersion: match.rulesVersion, contentVersion: match.contentVersion, allowedOrigin: 'http://localhost', permission: 'control',
    issuedAt: Date.now(), expiresAt: Date.now() + 30_000, admissionId: 'admission' },
    send: value => sent.push(structuredClone(value) as Record<string, unknown>), close: vi.fn(), queuedBytes: () => 0,
    rttMs: 0, lastSeen: Date.now(), lastAdmissionCheck: Date.now(), blockedSince: 0 };
  await runtime.connect(peer);
  const resync = () => runtime.message(peer, { type: 'resync', protocolVersion: 1, matchId: match.matchId,
    epoch: match.epoch, controllerGeneration: runtime.get(match.matchId)!.controls.human.generation });
  return { runtime, matchId: match.matchId, peer, sent, resync, input };
}
function blockedCommit() {
  let release!: () => void, reject!: (error: Error) => void, entered!: (value: { match: StoredMatch }) => void;
  const wait = new Promise<void>((resolve, fail) => { release = resolve; reject = fail; });
  io.release.push(release);
  const started = new Promise<{ match: StoredMatch }>(resolve => { entered = resolve; });
  io.barrier = { wait, entered }; return { release, reject, started };
}

describe('publication waits for durable writer confirmation', () => {
  it('catches up from a 45 ms writer without dropping simulation ticks or skipping the pause threshold', async () => {
    const { runtime, matchId, peer } = await fixture();
    await vi.advanceTimersByTimeAsync(3200);
    const before = runtime.get(matchId)!.tick;
    io.tickWriteDelayMs = 45;
    const heartbeat = setInterval(() => { peer.lastSeen = Date.now(); }, 500);
    try {
      await vi.advanceTimersByTimeAsync(10_000);
      io.tickWriteDelayMs = 0;
      await vi.advanceTimersByTimeAsync(120);
      expect(runtime.get(matchId)?.phase).toBe('running');
      expect(runtime.get(matchId)!.tick - before).toBeGreaterThanOrEqual(300);
      expect(runtime.health().metrics.catchUpPairsCommitted).toBeGreaterThan(0);
    } finally { clearInterval(heartbeat); }
  });

  it('keeps both already-due ticks private until their one writer barrier confirms', async () => {
    const { runtime, matchId, sent, resync } = await fixture();
    await vi.advanceTimersByTimeAsync(3200);
    const before = runtime.get(matchId)!, room = runtime.rooms.get(matchId)!;
    room.nextTickAt = performance.now() - 70;
    const block = blockedCommit();
    await vi.advanceTimersByTimeAsync(10);
    const candidate = await block.started as Commit;
    expect(candidate.precedingTick?.match.tick).toBe(before.tick + 1);
    expect(candidate.match.tick).toBe(before.tick + 2);
    expect(runtime.get(matchId)?.tick).toBe(before.tick);
    await resync(); expect(sent.at(-1)).toMatchObject({ type: 'full', worldTick: before.tick });
    block.release(); await vi.advanceTimersByTimeAsync(0);
    expect(runtime.get(matchId)?.tick).toBe(before.tick + 2);
    expect(runtime.health().metrics.catchUpPairsCommitted).toBeGreaterThan(0);
  });

  it('late durable finished commit cannot be replaced with an overload pause', async () => {
    const { runtime, matchId, sent, resync } = await fixture(); await vi.advanceTimersByTimeAsync(3200);
    const before = runtime.get(matchId)!; io.finish = true; const block = blockedCommit();
    await vi.advanceTimersByTimeAsync(40); const candidate = await block.started;
    expect(candidate.match.phase).toBe('finished');
    await vi.advanceTimersByTimeAsync(1500); await resync();
    expect(runtime.get(matchId)).toEqual(before); expect(io.results).toEqual([]);
    expect(sent.at(-1)).toMatchObject({ phase: 'running', worldTick: before.tick });
    block.release(); await vi.advanceTimersByTimeAsync(0);
    expect(runtime.get(matchId)).toMatchObject({ phase: 'finished', tick: candidate.match.tick, outcome: { winner: 'A' }, pauseReason: null });
    expect(io.records.get(matchId)).toMatchObject({ phase: 'finished', journalSeq: candidate.match.journalSeq });
    expect(io.results).toHaveLength(1);
    expect(sent.filter(message => message.type === 'phaseChanged' && message.reason === 'SERVER_BUSY')).toEqual([]);
  });

  it('ignores a final in-flight input and answers an unpaid order after the match has ended', async () => {
    const { runtime, matchId, peer, sent } = await fixture();
    io.finish = true; await vi.advanceTimersByTimeAsync(3300);
    const saved = runtime.get(matchId)!;
    expect(saved.phase).toBe('finished');
    const envelope = { protocolVersion: 1 as const, matchId, epoch: saved.epoch, controllerGeneration: saved.controls.human.generation };
    const previousMessages = sent.length;
    await runtime.message(peer, { ...envelope, type: 'input', inputSeq: 1, payload: { moveX: 1, moveZ: 0, aimX: 1, aimZ: 0, fireHeld: false, firePressSeq: 0 } });
    expect(sent).toHaveLength(previousMessages);
    await runtime.message(peer, { ...envelope, type: 'action', actionId: 'late-order', payload: { type: 'reload' } });
    expect(sent.at(-1)).toMatchObject({ type: 'actionAck', actionId: 'late-order', result: { ok: false, code: 'MATCH_FINISHED' } });
    expect(runtime.get(matchId)?.journalSeq).toBe(saved.journalSeq);
  });

  it('late durable pending outcome keeps the no-human pause and resolves only after the return countdown', async () => {
    const { runtime, matchId, peer, sent } = await fixture(); await vi.advanceTimersByTimeAsync(3200);
    peer.lastSeen = Date.now() - 10_001; io.finish = true; const block = blockedCommit();
    await vi.advanceTimersByTimeAsync(40); const candidate = await block.started;
    expect(candidate.match).toMatchObject({ phase: 'paused', pauseReason: 'NO_HUMANS', outcome: null, pendingOutcome: { winner: 'A' } });
    await vi.advanceTimersByTimeAsync(1500);
    expect(io.results).toEqual([]); expect(runtime.get(matchId)!.pendingOutcome).toBeNull();
    block.release(); await vi.advanceTimersByTimeAsync(0);
    expect(runtime.get(matchId)).toMatchObject({ phase: 'paused', pauseReason: 'NO_HUMANS', outcome: null, pendingOutcome: { winner: 'A' } });
    expect(io.records.get(matchId)!.journalSeq).toBe(candidate.match.journalSeq);
    expect(sent.filter(message => message.type === 'phaseChanged' && message.reason === 'SERVER_BUSY')).toEqual([]);
    expect(io.results).toEqual([]);
    const returned: Peer = { ...peer, id: 'returned-socket', lastSeen: Date.now(), claims: { ...peer.claims, ticketId: 'returned-ticket' } };
    await runtime.connect(returned);
    expect(runtime.get(matchId)).toMatchObject({ phase: 'running', outcome: null, pendingOutcome: { winner: 'A' } });
    await vi.advanceTimersByTimeAsync(2900); expect(io.results).toEqual([]);
    await vi.advanceTimersByTimeAsync(250);
    expect(runtime.get(matchId)).toMatchObject({ phase: 'finished', tick: candidate.match.tick, pendingOutcome: null, outcome: { winner: 'A' } });
    expect(io.results).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(500); expect(io.results).toHaveLength(1);
  });

  it('late durable abandoned commit is not resurrected by an overload pause after room removal', async () => {
    const { runtime, matchId, peer, sent } = await fixture(); await vi.advanceTimersByTimeAsync(3200);
    const room = runtime.rooms.get(matchId)!;
    // A previously paused room reaches its real expiry. Presence is stale, so
    // tick must not extend the deadline before saving the abandoned outcome.
    room.stored.phase = 'paused'; room.stored.pauseReason = 'NO_HUMANS'; room.stored.pausedAt = Date.now() - 1000;
    room.stored.expiresAt = Date.now() - 1; peer.lastSeen = Date.now() - 10_001;
    const block = blockedCommit(); await vi.advanceTimersByTimeAsync(40); const candidate = await block.started;
    expect(candidate.match).toMatchObject({ phase: 'abandoned', outcome: { kind: 'abandoned', winner: null } });
    await vi.advanceTimersByTimeAsync(1500); expect(io.results).toEqual([]);
    block.release(); await vi.advanceTimersByTimeAsync(0);
    expect(runtime.get(matchId)).toBeNull(); expect(runtime.rooms.has(matchId)).toBe(false);
    expect(io.records.get(matchId)).toMatchObject({ phase: 'abandoned', journalSeq: candidate.match.journalSeq, outcome: { kind: 'abandoned', winner: null } });
    expect(io.results).toHaveLength(1); expect(peer.close).toHaveBeenCalledWith(1000, 'MATCH_CLOSED');
    expect(sent.filter(message => message.type === 'phaseChanged' && message.reason === 'SERVER_BUSY')).toEqual([]);
  });

  it('still pauses a running match when the durable writer delay exceeds the unchanged backlog threshold', async () => {
    const { runtime, matchId, sent } = await fixture(); await vi.advanceTimersByTimeAsync(3200);
    const block = blockedCommit(); await vi.advanceTimersByTimeAsync(40); await block.started;
    await vi.advanceTimersByTimeAsync(1500); block.release(); await vi.advanceTimersByTimeAsync(0);
    expect(runtime.get(matchId)).toMatchObject({ phase: 'paused', pauseReason: 'SERVER_BUSY', outcome: null });
    expect(io.records.get(matchId)).toMatchObject({ phase: 'paused', pauseReason: 'SERVER_BUSY' });
    expect(sent.filter(message => message.type === 'phaseChanged' && message.reason === 'SERVER_BUSY')).toHaveLength(1);
    expect(io.results).toEqual([]);
  });

  it('keeps resync, committed sequence and platform outcome on the previous state while the result write is blocked', async () => {
    const { runtime, matchId, sent, resync } = await fixture(); await vi.advanceTimersByTimeAsync(3200);
    const before = runtime.get(matchId)!; io.finish = true; const block = blockedCommit();
    await vi.advanceTimersByTimeAsync(40); const candidate = await block.started;
    expect(candidate.match.tick).toBeGreaterThan(before.tick); expect(candidate.match.phase).toBe('finished');
    expect(runtime.get(matchId)).toEqual(before); expect(runtime.view(matchId, 'player')).toMatchObject({ finished: false, outcome: null });
    await vi.advanceTimersByTimeAsync(300);
    expect(runtime.health().metrics.journalPendingAgeMs).toBeGreaterThanOrEqual(300);
    expect(io.results).toEqual([]); await resync();
    expect(sent.at(-1)).toMatchObject({ type: 'full', worldTick: before.tick, committedJournalSeq: before.journalSeq,
      phase: 'running', view: { tick: before.tick, resultId: null } });
    block.release(); await vi.advanceTimersByTimeAsync(0);
    expect(runtime.get(matchId)).toMatchObject({ tick: candidate.match.tick, phase: 'finished', outcome: { winner: 'A' } });
    expect(runtime.view(matchId, 'player')).toMatchObject({ finished: true, outcome: { winner: 'A' } });
    expect(io.results).toHaveLength(1);
    expect(runtime.health().metrics.journalPendingAgeMs).toBe(0);
    expect(runtime.health().metrics.journalAgeP99Ms).toBeGreaterThanOrEqual(300);
  });

  it('never promotes a failed result or re-persists its dirty worker world on reconnect, drain or shutdown', async () => {
    const { runtime, matchId, peer, resync } = await fixture(); await vi.advanceTimersByTimeAsync(3200);
    const before = runtime.get(matchId)!; io.finish = true; const block = blockedCommit();
    await vi.advanceTimersByTimeAsync(40); await block.started;
    block.reject(new Error('INJECTED_STORAGE_FAILURE')); await vi.advanceTimersByTimeAsync(0);
    expect(runtime.get(matchId)).toEqual(before); expect(io.records.get(matchId)).toEqual(before); expect(io.results).toEqual([]);
    expect(runtime.view(matchId, 'player')).toMatchObject({ phase: 'failed-recoverable', finished: false, outcome: null });
    await expect(resync()).rejects.toThrow('SERVER_UNAVAILABLE');
    await expect(runtime.connect({ ...peer, id: 'new-socket' })).rejects.toThrow('SERVER_UNAVAILABLE');
    runtime.disconnect(peer); await vi.advanceTimersByTimeAsync(0);
    await expect(runtime.abandon(matchId, 'owner')).rejects.toThrow('SERVER_UNAVAILABLE');
    await expect(runtime.resume()).rejects.toThrow('SERVER_UNAVAILABLE');
    await expect(runtime.drain()).rejects.toThrow('RECOVERY_REQUIRED');
    await expect(runtime.close()).rejects.toThrow('RECOVERY_REQUIRED');
    expect(io.records.get(matchId)).toEqual(before); expect(io.results).toEqual([]);
  });

  it.each([
    ['CHECKPOINT_WAL_LIMIT', 'CHECKPOINT_WAL_LIMIT'],
    ['WORKER_DEADLINE', 'WORKER_DEADLINE'],
    ['private fixture exception: account=PRIVATE_PLAYER world=PRIVATE_WORLD', 'UNKNOWN_RUNTIME_FAILURE'],
  ])('retains only the first allowlisted room-failure reason for %s', async (injected, expected) => {
    const { runtime, matchId, peer } = await fixture(); await vi.advanceTimersByTimeAsync(3200);
    const before = runtime.get(matchId)!; const block = blockedCommit();
    await vi.advanceTimersByTimeAsync(40); await block.started;
    block.reject(new Error(injected)); await vi.advanceTimersByTimeAsync(0);
    // persist rejects into the scheduler catch. It must be counted exactly once
    // and leave the previous durable state authoritative.
    runtime.disconnect(peer); await vi.advanceTimersByTimeAsync(100);
    const health = runtime.health();
    expect(health.ok).toBe(false); expect(health.metrics.storageFailures).toBe(1);
    expect(health.metrics.roomFailureReasons[expected as keyof typeof health.metrics.roomFailureReasons]).toBe(1);
    expect(Object.values(health.metrics.roomFailureReasons).reduce((sum, value) => sum + value, 0)).toBe(1);
    expect(health.metrics.roomFailureStages).toEqual({ persist: 1, disconnect: 0, scheduler: 0, snapshotLease: 0 });
    expect(JSON.stringify(health)).not.toContain('PRIVATE_');
    expect(runtime.get(matchId)).toEqual(before); expect(io.records.get(matchId)).toEqual(before);
    expect(peer.close).toHaveBeenCalledWith(1011, 'RECOVERY_REQUIRED');
    health.metrics.roomFailureReasons.UNKNOWN_RUNTIME_FAILURE = 99;
    expect(runtime.health().metrics.roomFailureReasons.UNKNOWN_RUNTIME_FAILURE).toBe(expected === 'UNKNOWN_RUNTIME_FAILURE' ? 1 : 0);
  });

  it('distinguishes stale snapshot authority from a rejected storage operation without publishing stale state', async () => {
    const { runtime, matchId, peer, sent, resync } = await fixture();
    const before = runtime.get(matchId)!; const messages = sent.length;
    runtime.rooms.get(matchId)!.lastPersistAt = Date.now() - 14_501;
    await resync();
    expect(sent).toHaveLength(messages); expect(runtime.get(matchId)).toEqual(before);
    expect(peer.close).toHaveBeenCalledWith(1011, 'RECOVERY_REQUIRED');
    expect(runtime.health().metrics.roomFailureReasons.LEASE_HEARTBEAT_EXPIRED).toBe(1);
    expect(runtime.health().metrics.roomFailureStages).toEqual({ persist: 0, disconnect: 0, scheduler: 0, snapshotLease: 1 });
  });

  it('releases the only worker after all humans leave and also parks starts nobody opened', async () => {
    const { runtime, input, matchId, peer } = await fixture();
    runtime.disconnect(peer);
    await vi.advanceTimersByTimeAsync(10_250);
    const saved = await runtime.saved(matchId);
    expect(saved).toMatchObject({ phase: 'paused', pauseReason: 'NO_HUMANS' });
    expect(runtime.health().rooms).toBe(0);
    const other = await runtime.create({ ...input, startId: 'independent', ownerHash: 'another-owner', roomId: 'other' });
    expect(runtime.health().rooms).toBe(1);
    const returnPeer = (id: string) => ({ ...peer, id, claims: { ...peer.claims, ticketId: id }, lastSeen: Date.now() });
    await expect(runtime.connect(returnPeer('first-return'))).rejects.toMatchObject({ waiting: { reason: 'capacity', queuePosition: 1 } });
    await expect(runtime.connect(returnPeer('retry-return'))).rejects.toMatchObject({ waiting: { queuePosition: 1 } });
    expect(runtime.health().admission.waitingReturns).toBe(1);
    expect(await runtime.saved(matchId)).toMatchObject({ tick: saved!.tick, worldHash: saved!.worldHash });
    await vi.advanceTimersByTimeAsync(10_250);
    expect(await runtime.saved(other.matchId)).toMatchObject({ phase: 'paused', pauseReason: 'NO_HUMANS', tick: 0 });
    expect(runtime.health().rooms).toBe(0);
    await runtime.connect(returnPeer('return'));
    expect(runtime.get(matchId)).toMatchObject({ phase: 'running', tick: saved!.tick, worldHash: saved!.worldHash });
    expect(runtime.health().rooms).toBe(1);
    expect(runtime.health().admission.waitingReturns).toBe(0);
  });

  it('pauses a silent still-open socket ten seconds after the last signal, without adding a second grace period', async () => {
    const { runtime, matchId } = await fixture(); await vi.advanceTimersByTimeAsync(9990);
    expect(runtime.get(matchId)!.phase).toBe('running');
    await vi.advanceTimersByTimeAsync(50); const paused = (await runtime.saved(matchId))!;
    expect(paused.phase).toBe('paused'); expect(paused.pauseReason).toBe('NO_HUMANS'); expect(paused.tick).toBeGreaterThan(0);
    expect(runtime.rooms.has(matchId)).toBe(false);
    await vi.advanceTimersByTimeAsync(1000); expect((await runtime.saved(matchId))!.tick).toBe(paused.tick);
  });

  it('can drain during an empty-room commit without writing to the archived lease', async () => {
    const { runtime, matchId, peer } = await fixture();
    runtime.disconnect(peer);
    await vi.advanceTimersByTimeAsync(9990);
    const block = blockedCommit();
    await vi.advanceTimersByTimeAsync(50);
    const pending = await block.started;
    expect(pending.match).toMatchObject({ phase: 'paused', pauseReason: 'NO_HUMANS' });
    const drain = runtime.drain();
    block.release(); await vi.advanceTimersByTimeAsync(0); await drain;
    expect(runtime.health().rooms).toBe(0);
    expect(await runtime.saved(matchId)).toMatchObject({ pauseReason: 'NO_HUMANS', journalSeq: pending.match.journalSeq });
  });

  it('does not let an admission that began before drain unpause the room after the durable drain succeeds', async () => {
    const { runtime, matchId, peer } = await fixture();
    let release!: () => void;
    io.admissionBarrier = new Promise<void>(resolve => { release = resolve; }); io.release.push(release);
    const connecting = runtime.connect({ ...peer, id: 'late-socket', claims: { ...peer.claims, ticketId: 'late-ticket' } });
    await vi.advanceTimersByTimeAsync(0); await runtime.drain();
    const drained = runtime.get(matchId)!; expect(drained.phase).toBe('paused');
    const rejected = expect(connecting).rejects.toThrow('SERVER_BUSY'); release(); await rejected;
    expect(runtime.get(matchId)).toEqual(drained);
  });

  it('keeps a capacity-blocked account start in FIFO and creates it automatically after capacity is released', async () => {
    const { runtime, matchId, input } = await fixture();
    const next: NewMatch = { ...input, startId: 'next-start', roomId: 'next-room', kind: 'account', ownerHash: null, hostPlayerId: 'player' };
    await expect(runtime.create(next)).rejects.toMatchObject({ waiting: { reason: 'capacity', queuePosition: 1 } });
    await expect(runtime.create(next)).rejects.toMatchObject({ waiting: { reason: 'capacity', queuePosition: 1 } });
    await expect(runtime.create({ ...next, startId: 'host-second-start' })).rejects.toMatchObject({ waiting: { reason: 'another_start' } });
    expect(io.starts.size).toBe(1); expect(io.records.size).toBe(1);
    await runtime.abandon(matchId, 'owner'); await vi.advanceTimersByTimeAsync(1100);
    const created = await runtime.create(next);
    expect(created.startId).toBe('next-start'); expect(io.starts.size).toBe(0); expect(io.records.size).toBe(2);
    expect((await runtime.create(next)).matchId).toBe(created.matchId);
  });

  it('durably queues account starts during drain but does not create them until resume', async () => {
    const { runtime, matchId, input } = await fixture(); await runtime.drain(); await runtime.abandon(matchId, 'owner');
    const next: NewMatch = { ...input, startId: 'during-drain', roomId: 'waiting-room', kind: 'account', ownerHash: null, hostPlayerId: 'player' };
    await expect(runtime.create(next)).rejects.toMatchObject({ waiting: { reason: 'updating' } });
    await vi.advanceTimersByTimeAsync(16_000); expect(io.records.size).toBe(1); expect(io.starts.size).toBe(1);
    await runtime.resume(); await vi.advanceTimersByTimeAsync(1100);
    expect((await runtime.create(next)).startId).toBe('during-drain'); expect(io.starts.size).toBe(0);
  });

  it('does not create an invisible future training room after a guest receives a capacity refusal', async () => {
    const { runtime, matchId, input } = await fixture();
    await expect(runtime.create({ ...input, startId: 'guest-refused', roomId: 'guest-room' })).rejects.toMatchObject({ waiting: { reason: 'capacity' } });
    expect(io.starts.size).toBe(0);
    await runtime.abandon(matchId, 'owner'); await vi.advanceTimersByTimeAsync(1100);
    expect(io.records.size).toBe(1); expect(runtime.rooms.size).toBe(0);
  });
});
