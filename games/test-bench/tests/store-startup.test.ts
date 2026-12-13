import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { expect, it } from 'vitest';
import { BenchStore } from '../src/store';
import type { BenchState } from '../src/types';

it('boots two real stores simultaneously on fresh WAL databases without losing schema or errors', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'bench-store-concurrent-'));
  const failures: unknown[] = [];
  try {
    for (let round = 0; round < 16; round++) {
      const barrier = new SharedArrayBuffer(4);
      const databasePath = join(directory, `round-${round}.sqlite`);
      const owners = Array.from({ length: 2 }, () => {
        const worker = new Worker(new URL('./fixtures/store-startup-worker.mjs', import.meta.url), { workerData: { databasePath, barrier }, execArgv: ['--experimental-strip-types'] });
        let ready!: () => void;
        const started = new Promise<void>(resolve => { ready = resolve; });
        const result = new Promise<{ ok: boolean; journal?: string; rows?: number }>((resolve, reject) => {
          worker.on('message', message => { if (message.ready) ready(); else resolve(message); });
          worker.on('error', reject);
        });
        return { worker, started, result };
      });
      try {
        await Promise.all(owners.map(owner => owner.started));
        Atomics.store(new Int32Array(barrier), 0, 1); Atomics.notify(new Int32Array(barrier), 0);
        for (const result of await Promise.all(owners.map(owner => owner.result))) {
          if (!result.ok) failures.push({ round, result });
          else expect(result).toMatchObject({ journal: 'wal', rows: 0 });
        }
      } finally { await Promise.all(owners.map(owner => owner.worker.terminate())); }
      const probe = new Database(databasePath);
      expect(probe.prepare('SELECT version FROM test_bench_schema').get()).toEqual({ version: 1 });
      try {
        expect(probe.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'test_bench_%' ORDER BY name").all())
          .toEqual(['test_bench_matches','test_bench_receipts','test_bench_schema','test_bench_stops'].map(name=>({name})));
      } finally { probe.close(); }
    }
    expect(failures).toEqual([]);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

it('preserves unsupported schema versions and propagates the compatibility failure', () => {
  const directory = mkdtempSync(join(tmpdir(), 'bench-store-version-'));
  const databasePath = join(directory, 'games.sqlite');
  try {
    const before = new Database(databasePath);
    before.exec('CREATE TABLE test_bench_schema(singleton INTEGER PRIMARY KEY,version INTEGER NOT NULL); INSERT INTO test_bench_schema VALUES(1,2)'); before.close();
    expect(() => new BenchStore(databasePath)).toThrow('Unsupported Test Bench database schema');
    const after = new Database(databasePath);
    expect(after.prepare('SELECT version FROM test_bench_schema').get()).toEqual({ version: 2 }); after.close();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

it('propagates a genuine persistent SQLite writer lock after the bounded startup wait', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'bench-store-busy-'));
  const databasePath = join(directory, 'games.sqlite');
  new BenchStore(databasePath).close();
  const writer = new Database(databasePath);
  writer.exec('BEGIN IMMEDIATE; UPDATE test_bench_schema SET version=version WHERE singleton=1');
  const barrier = new SharedArrayBuffer(4);
  const worker = new Worker(new URL('./fixtures/store-startup-worker.mjs', import.meta.url), { workerData: { databasePath, barrier }, execArgv: ['--experimental-strip-types'] });
  let started = 0;
  try {
    const result = await new Promise<{ ok: boolean; code?: string; message?: string }>((resolve, reject) => {
      worker.on('message', message => {
        if (message.ready) { started = performance.now(); Atomics.store(new Int32Array(barrier), 0, 1); Atomics.notify(new Int32Array(barrier), 0); }
        else resolve(message);
      });
      worker.on('error', reject);
    });
    expect(result).toMatchObject({ ok: false, code: 'SQLITE_BUSY', message: 'database is locked' });
    expect(performance.now() - started).toBeGreaterThanOrEqual(4900);
    expect(performance.now() - started).toBeLessThan(8000);
  } finally {
    await worker.terminate(); writer.exec('ROLLBACK'); writer.close(); rmSync(directory, { recursive: true, force: true });
  }
});

it('still enforces receipt foreign keys, including in-memory stores', () => {
  const store = new BenchStore(':memory:');
  try {
    expect(() => store.saveWithReceipt({ matchId: 'missing' } as BenchState, 'seat', 'action', 'hash', {})).toThrow(expect.objectContaining({ code: 'SQLITE_CONSTRAINT_FOREIGNKEY' }));
  } finally { store.close(); }
});
