import Database from 'better-sqlite3';
import { parentPort, workerData } from 'node:worker_threads';
import { BenchStore } from '../../src/store.ts';

parentPort.postMessage({ ready: true });
Atomics.wait(new Int32Array(workerData.barrier), 0, 0);
try {
  const store = new BenchStore(workerData.databasePath);
  const rows = store.all().length;
  const probe = new Database(workerData.databasePath);
  const journal = probe.pragma('journal_mode', { simple: true });
  probe.close(); store.close();
  parentPort.postMessage({ ok: true, rows, journal });
} catch (error) { parentPort.postMessage({ ok: false, code: error.code, message: error.message }); }
