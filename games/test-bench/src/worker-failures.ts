import type { ServerDiagnostics } from '@iva-games/session-kit/http';

/** A broken stored match must not generate another log for every 15 Hz read. */
export function createWorkerFailureReporter(diagnostics: ServerDiagnostics) {
  const episodes = new Set<string>();
  const key = (method: string, scope: unknown) => `${method}:${typeof scope === 'string' ? scope.slice(0, 128) : 'worker'}`;
  return {
    recovered(method: string, scope: unknown) { episodes.delete(key(method, scope)); },
    failed(method: string, scope: unknown, error: unknown) {
      const id = key(method, scope);
      if (episodes.has(id)) return;
      if (episodes.size >= 256) episodes.delete(episodes.values().next().value!);
      episodes.add(id);
      diagnostics.report('RUNTIME_OPERATION_FAILED', error, { gameId: 'test-bench', route: `worker.${method}`,
        matchId: typeof scope === 'string' ? scope : undefined });
    },
  };
}
