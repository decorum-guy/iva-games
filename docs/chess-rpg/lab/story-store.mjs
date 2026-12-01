// One IndexedDB transaction prototype, exercised on the repository's in-memory implementation.
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { openDB } from 'idb';

const name = 'grass-transaction-study';
const writer = await openDB(name, 1, { upgrade(database) {
  database.createObjectStore('slots');
  database.createObjectStore('events', { keyPath: ['slot', 'id'] });
  database.createObjectStore('rewards', { keyPath: ['slot', 'chapter'] });
} });
const otherTab = await openDB(name, 1);
await writer.put('slots', { revision: 0, marks: 0 }, 'local-a');

async function commit(db, { slot, id, revision, chapter }, interrupt = false) {
  const tx = db.transaction(['slots', 'events', 'rewards'], 'readwrite');
  // Observe abort before its promise rejection can escape.
  const done = tx.done.catch(err => { if (!interrupt || err.name !== 'AbortError') throw err; });
  const slots = tx.objectStore('slots'), events = tx.objectStore('events');
  const previous = await events.get([slot, id]);
  if (previous) {
    await done;
    if (previous.chapter !== chapter || previous.base !== revision) throw Error('id collision');
    return ['retried', previous.revision];
  }
  const current = await slots.get(slot);
  if (current.revision !== revision) {
    await done;
    return ['stale', current.revision];
  }
  const rewards = tx.objectStore('rewards');
  if (await rewards.get([slot, chapter])) {
    await done;
    return ['already earned', revision];
  }
  const updated = revision + 1;
  await rewards.add({ slot, chapter });
  await events.add({ slot, id, chapter, base: revision, revision: updated });
  await slots.put({ revision: updated, marks: current.marks + 1 }, slot);
  if (interrupt) tx.abort();
  await done;
  return [interrupt ? 'aborted' : 'committed', updated];
}

const reward = { slot: 'local-a', id: 'winter:1', chapter: 1, revision: 0 };
assert.deepEqual(await commit(writer, reward, true), ['aborted', 1]);
assert.equal(await writer.count('events'), 0);
assert.equal(await writer.count('rewards'), 0);
assert.deepEqual(await writer.get('slots', 'local-a'), { revision: 0, marks: 0 });
const other = { ...reward, id: 'alternate:1' };
const outcomes = await Promise.all([commit(writer, reward), commit(otherTab, other)]);
assert.deepEqual(outcomes.map(x => x[0]).sort(), ['committed', 'stale']);
const winner = outcomes[0][0] === 'committed' ? reward : other;
assert.deepEqual(await commit(otherTab, winner), ['retried', 1]);
await assert.rejects(() => commit(writer, { ...winner, chapter: 2 }), /id collision/);
assert.deepEqual(await commit(otherTab, { ...winner, id: 'retry-with-new-id', revision: 1 }), ['already earned', 1]);
assert.equal(await writer.count('rewards'), 1);
assert.equal(await writer.count('events'), 1);
assert.deepEqual(await otherTab.get('slots', 'local-a'), { revision: 1, marks: 1 });
writer.close();
otherTab.close();
console.log('IndexedDB memory test: aborted change rolled back; competing revision rejected; retry recovered; one event and one mark.');
