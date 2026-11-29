import Database from 'better-sqlite3';
import { parentPort, workerData } from 'node:worker_threads';
import { BenchStore } from '../../src/store.ts';

parentPort.postMessage({ ready: true });
Atomics.wait(new Int32Array(workerData.barrier), 0, 0);
let stage='store-construction',store,probe;
try {
  store = new BenchStore(workerData.databasePath);
  stage='store-read';
  const rows = store.all().length;
  stage='verification-open';
  probe = new Database(workerData.databasePath);
  stage='verification-journal-read';
  const journal = probe.pragma('journal_mode', { simple: true });
  stage='verification-close';probe.close();probe=undefined;
  stage='store-close';store.close();store=undefined;
  parentPort.postMessage({ ok: true, rows, journal });
} catch (error) {
  try{probe?.close();}catch{/* Keep the original failing operation. */}
  try{store?.close();}catch{/* Keep the original failing operation. */}
  parentPort.postMessage({ ok: false, code: error.code, message: error.message, stage, stack: error.stack });
}
