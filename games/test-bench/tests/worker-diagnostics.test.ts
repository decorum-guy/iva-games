import { expect, it, vi } from 'vitest';
import { createServerDiagnostics } from '@iva-games/session-kit/http';
import { WorkerTestBenchRuntime } from '../src/worker-runtime';
import { createWorkerFailureReporter } from '../src/worker-failures';

it('logs each worker operation failure episode once and resumes reporting after recovery', () => {
  const lines: string[] = [];
  const diagnostics = createServerDiagnostics('test-bench', { write: line => lines.push(line) });
  const failures = createWorkerFailureReporter(diagnostics), cause = new Error('private');
  for (let i = 0; i < 100; i++) failures.failed('liveSnapshot', 'tb0_match-1', cause);
  expect(lines).toHaveLength(1);
  failures.failed('liveSnapshot', 'tb0_match-2', cause);
  expect(lines).toHaveLength(2);
  failures.recovered('liveSnapshot', 'tb0_match-1');
  failures.failed('liveSnapshot', 'tb0_match-1', cause);
  expect(lines).toHaveLength(3);
  for (let i = 0; i < 256; i++) failures.failed('liveSnapshot', `tb0_other-${i}`, cause);
  const before = lines.length;
  failures.failed('liveSnapshot', 'tb0_match-1', cause);
  expect(lines).toHaveLength(before + 1); // Old episodes are evicted instead of leaking memory.
});

it('forwards diagnostic IPC into the parent health counter without disrupting worker responses', async () => {
  const lines: string[] = [];
  const diagnostics = createServerDiagnostics('platform', { now: () => 9000, write: line => lines.push(line) });
  const runtime = new WorkerTestBenchRuntime({ databasePath: ':memory:', diagnostics,
    workerUrl: new URL('./fixtures/diagnostic-worker.mjs', import.meta.url) });
  try {
    await runtime.ready;
    expect(await runtime.viewForPlayer('tb0_match-1', 'player-1')).toEqual({ ipcFixture: true });
    expect(diagnostics.snapshot()).toEqual({ errors: 1, lastErrorAt: 9000 });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ event: 'RUNTIME_MATCH_FAILED', service: 'platform', gameId: 'test-bench', matchId: 'tb0_match-1',
      error: { type: 'TypeError', frames: ['games/test-bench/src/runtime.ts:100:5'] } });
    expect(lines[0]).not.toContain('private-worker');
  } finally { await runtime.close(); }
  expect(diagnostics.snapshot().errors).toBe(1);
});

it('does not let a failed send suppress a subsequent worker crash and restarts its owner', async () => {
  const lines: string[] = [];
  const diagnostics = createServerDiagnostics('platform', { write: line => lines.push(line) });
  const runtime = new WorkerTestBenchRuntime({ databasePath: ':memory:', diagnostics,
    workerUrl: new URL('./fixtures/diagnostic-worker.mjs', import.meta.url) });
  try {
    await runtime.ready;
    await expect(runtime.applyAction('tb0_match-1', 'player-1', {
      actionId: 'invalid-ipc', expectedRevision: 0, payload: () => 'cannot clone a function',
    })).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(runtime.status('tb0_match-1')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await vi.waitFor(async () => {
      expect(await runtime.liveSnapshot('tb0_match-1', 'player-1', 'epoch')).toEqual({ ipcFixture: true });
    });
    expect(lines.map(line => JSON.parse(line).event)).toEqual(['WORKER_MESSAGE_FAILED', 'WORKER_FAILED']);
    expect(lines.join('')).not.toContain('private-worker-crash');
  } finally { await runtime.close(); }
});
