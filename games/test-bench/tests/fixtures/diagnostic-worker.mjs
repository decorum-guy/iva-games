// IPC fixture only; no game or physics is simulated by this worker.
import { parentPort } from 'node:worker_threads';
parentPort.on('message', message => {
  if (message.method === 'status') throw new Error('private-worker-crash');
  if (message.method === 'viewForPlayer') {
    parentPort.postMessage({ diagnostic: JSON.stringify({
      level: 'error', time: 1, service: 'test-bench', event: 'RUNTIME_MATCH_FAILED',
      gameId: 'test-bench', matchId: message.args[0], token: 'private-worker-token',
      error: { type: 'TypeError', message: 'private-worker-message', frames: ['games/test-bench/src/runtime.ts:100:5'] },
    }) });
  }
  parentPort.postMessage({ id: message.id, value: { ipcFixture: true } });
});
parentPort.postMessage({ ready: true });
