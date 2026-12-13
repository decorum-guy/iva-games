import { describe, expect, it } from 'vitest';
import { createServerDiagnostics, forwardServerDiagnostic } from './server-diagnostics';

describe('server diagnostics', () => {
  it('keeps a useful exception location and bounded health summary without private payloads', () => {
    const lines: string[] = [];
    const diagnostics = createServerDiagnostics('platform', { now: () => 1234, write: line => lines.push(line) });
    const error = new TypeError('password=secret-password\n    at /private/secret-message.js:9:9');
    error.stack = `TypeError: ${error.message}\n    at write (/srv/private-user/iva-games/apps/platform/src/service.ts:40:12)\n    at fetch (https://user:secret-password@example.invalid/run.js?token=secret-token:1:2)\n    at credentialFunction (/srv/node_modules/database/index.js:5:3)\n    at node:internal/process/task_queues:95:5`;
    Object.assign(error, { request: { authorization: 'Bearer secret-token' }, code: 'SQLITE_CONSTRAINT_UNIQUE' });
    diagnostics.report('RUNTIME_MATCH_FAILED', error, {
      route: 'runtime.checkpoint', method: 'POST', gameId: 'shift', matchId: 'match-1',
      roomId: 'room-1', ...{ token: 'secret-token', body: { password: 'secret-password' } },
    });
    expect(diagnostics.snapshot()).toEqual({ errors: 1, lastErrorAt: 1234 });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toEqual({ level: 'error', time: 1234, service: 'platform', event: 'RUNTIME_MATCH_FAILED',
      route: 'runtime.checkpoint', method: 'POST', gameId: 'shift', matchId: 'match-1', roomId: 'room-1',
      error: { type: 'TypeError', code: 'SQLITE_CONSTRAINT', frames: [
        'apps/platform/src/service.ts:40:12', 'node_modules/database/index.js:5:3', 'node:internal/process/task_queues:95:5',
      ] } });
    expect(lines[0]).not.toMatch(/secret|credentialFunction|private-user|password|authorization|token/);
  });

  it('strips Windows profile directories and URL escapes before emitting project locations', () => {
    const lines: string[] = [];
    const diagnostics = createServerDiagnostics('platform', { write: line => lines.push(line) });
    const error = new Error('test');
    error.stack = 'Error: test\n    at save (X:\\Тест папка\\games\\test-bench\\src\\store.ts:50:7)\n' +
      '    at file:///X:/%D0%93%20folder/packages/session-kit/src/http.ts:9:4\n' +
      '    at X:\\Тест папка\\private.ts:1:2';
    diagnostics.report('SERVER_ERROR', error);
    expect(JSON.parse(lines[0]).error.frames).toEqual(['games/test-bench/src/store.ts:50:7', 'packages/session-kit/src/http.ts:9:4']);
    expect(lines[0]).not.toMatch(/Тест|folder|private|%D0/);
  });

  it('rejects unsafe fields, never serializes thrown objects or strings, and counts every report', () => {
    const lines: string[] = [];
    const diagnostics = createServerDiagnostics('platform', { now: () => 2000, write: line => lines.push(line) });
    const secret = { cookie: 'private-cookie' }; Object.assign(secret, { circular: secret });
    diagnostics.report('BAD\nEVENT', secret, { route: '/request?token=private-token', method: 'POST\nInjected', gameId: 'grand-hotel' });
    diagnostics.report('HTTP_FAILED', 'password=private-password');
    expect(diagnostics.snapshot()).toEqual({ errors: 2, lastErrorAt: 2000 });
    expect(JSON.parse(lines[0])).toMatchObject({ event: 'SERVER_ERROR', gameId: 'grand-hotel', error: { type: 'ThrownValue', frames: [] } });
    expect(JSON.stringify(lines)).not.toMatch(/private-|token|cookie|password|Injected|request/);
  });

  it('limits frame data and preserves recovery when the log sink fails', () => {
    const lines: string[] = [], error = new Error('private');
    error.stack = `Error: private\n${Array.from({ length: 30 }, (_, index) => `    at work (/srv/games/shift/runtime.ts:${index + 1}:2)`).join('\n')}`;
    createServerDiagnostics('shift', { write: line => lines.push(line) }).report('RUNTIME_MATCH_FAILED', error);
    expect(JSON.parse(lines[0]).error.frames).toHaveLength(12);
    const broken = createServerDiagnostics('platform', { now: () => 3000, write: () => { throw new Error('disk unavailable'); } });
    expect(() => broken.report('HTTP_FAILED', error)).not.toThrow();
    expect(broken.snapshot()).toEqual({ errors: 1, lastErrorAt: 3000 });
  });

  it('forwards sanitized worker faults into the parent counter without trusting worker metadata', () => {
    let message = '';
    const worker = createServerDiagnostics('test-bench', { write: line => { message = line; } });
    const cause = new Error('database contains private-password');
    cause.stack = 'Error: database contains private-password\n    at save (/app/games/test-bench/src/store.ts:50:7)';
    worker.report('RUNTIME_MATCH_FAILED', cause, { gameId: 'test-bench', matchId: 'tb0_match-1' });
    const lines: string[] = [];
    const parent = createServerDiagnostics('platform', { now: () => 5000, write: line => lines.push(line) });
    expect(forwardServerDiagnostic(parent, message)).toBe(true);
    expect(parent.snapshot()).toEqual({ errors: 1, lastErrorAt: 5000 });
    expect(JSON.parse(lines[0])).toMatchObject({ time: 5000, service: 'platform', event: 'RUNTIME_MATCH_FAILED', gameId: 'test-bench',
      error: { frames: ['games/test-bench/src/store.ts:50:7'] } });
    expect(lines[0]).not.toContain('private-password');
    expect(forwardServerDiagnostic(parent, 'not json')).toBe(false);
    expect(forwardServerDiagnostic(parent, 'x'.repeat(8193))).toBe(false);
    expect(forwardServerDiagnostic(parent, '{"event":"invalid-event"}')).toBe(false);
    expect(parent.snapshot().errors).toBe(1);
  });
});
