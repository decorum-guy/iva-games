// A finite story slice. Node-only authoring lab; no production storage or endpoints.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { exitWitness } from './tactics.mjs';

const storyBytes = readFileSync(new URL('story.json', import.meta.url));
const pack = JSON.parse(storyBytes);
const { scenes } = pack;
const initial = () => ({ scene: pack.start, facts: { ...pack.initial } });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const content = sha(storyBytes);
const rules = sha(readFileSync(new URL('board.mjs', import.meta.url)));
const matches = (facts, condition = {}) =>
  Object.entries(condition).every(([key, value]) => facts[key] === value);
const witnesses = new Map();

function validatePack() {
  for (const [id, scene] of Object.entries(scenes)) {
    for (const lang of ['ru', 'en']) assert.ok(scene.title[lang]?.trim(), id + '/' + lang);
    assert.notEqual(Boolean(scene.ending), Boolean(scene.choices), id);
    for (const [key, edge] of Object.entries(scene.choices ?? {})) {
      assert.ok(Object.hasOwn(scenes, edge.to), id + '/' + key + ': missing target');
      for (const [fact, value] of Object.entries({ ...edge.when, ...edge.set })) {
        assert.ok(Object.hasOwn(pack.initial, fact), fact);
        assert.equal(typeof value, typeof pack.initial[fact], fact);
      }
      if (edge.exit) {
        const board = scene.position ?? scene.boss;
        witnesses.set(board + '.' + edge.exit, exitWitness(board, edge.exit));
      }
    }
  }
}

function next(state, action) {
  const available = scenes[state.scene].choices ?? {};
  assert.ok(typeof action === 'string' && Object.hasOwn(available, action), 'unknown action');
  const edge = available[action];
  assert.ok(matches(state.facts, edge.when), state.scene + '/' + action + ': unavailable');
  return { scene: edge.to, facts: { ...state.facts, ...edge.set } };
}

function explore() {
  const queue = [initial()];
  const seen = new Set();
  const reached = new Set();
  const endings = new Map();
  for (let i = 0; i < queue.length; i++) {
    const state = queue[i];
    const key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key);
    const scene = scenes[state.scene];
    if (state.scene === 'market') assert.notEqual(state.facts.shelter, 'none');
    if (state.scene === 'descent') {
      assert.ok(!state.facts.tikhLeft || (state.facts.summerBreach && state.facts.autumnBreach));
      assert.equal(state.facts.agreedTerms, state.facts.detaConsents);
      assert.equal(next(state, 'returnForWalkers').scene, 'likaReturns');
    }
    if (scene.ending) {
      endings.set(state.scene, (endings.get(state.scene) ?? 0) + 1);
      if (state.scene === 'detaLeads') assert.ok(state.facts.detaConsents);
      if (state.scene === 'twoLeaders') assert.ok(state.facts.trainedPair);
      continue;
    }
    const allowed = Object.entries(scene.choices).filter(([, edge]) => matches(state.facts, edge.when));
    assert.ok(allowed.length, state.scene + ': dead end');
    for (const [action] of allowed) {
      reached.add(state.scene + '/' + action);
      queue.push(next(state, action));
    }
  }
  for (const [id, scene] of Object.entries(scenes)) {
    for (const action of Object.keys(scene.choices ?? {})) assert.ok(reached.has(id + '/' + action));
    if (scene.ending) assert.ok(endings.has(id));
  }
  return { states: seen.size, edges: reached.size, endings: Object.fromEntries(endings) };
}

const example = ['lendHayloft','leadHome','negotiateHire','acceptTerms','leaveSummerPupils',
  'leaveAutumnPupils','signAfterTwoBreaches','rehearseBoth','detaAccepts','giveBell'];

function encode(actions) {
  let state = initial();
  const events = actions.map((choice, index) => {
    const from = state.scene;
    state = next(state, choice);
    return { seq: index + 1, from, choice, after: sha(JSON.stringify(state)) };
  });
  return { schema: 2, game: 'height-of-grass.study', content, rules, events };
}

function migrate(raw) {
  assert.equal(raw.game, 'height-of-grass.study', 'foreign save');
  assert.equal(raw.content, content, 'missing content pack');
  assert.equal(raw.rules, rules, 'missing rule revision');
  if (raw.schema === 2) return raw;
  assert.equal(raw.schema, 1, 'unknown save schema');
  assert.ok(Array.isArray(raw.choices) && raw.choices.length <= 256);
  return encode(raw.choices);
}

function replay(raw, through = Infinity, trustedCheckpoint) {
  const { events } = migrate(raw);
  assert.ok(Array.isArray(events) && events.length <= 256);
  let state = initial();
  let cursor = 0;
  if (trustedCheckpoint) {
    cursor = trustedCheckpoint.seq;
    assert.ok(Number.isSafeInteger(cursor) && cursor > 0 && cursor <= Math.min(events.length, through));
    assert.equal(trustedCheckpoint.content, content);
    assert.equal(trustedCheckpoint.rules, rules);
    assert.equal(sha(JSON.stringify(trustedCheckpoint.state)), events[cursor - 1].after);
    state = structuredClone(trustedCheckpoint.state);
  }
  for (let index = cursor; index < Math.min(through, events.length); index++) {
    const event = events[index];
    try {
      assert.equal(event.seq, index + 1);
      assert.equal(event.from, state.scene);
      state = next(state, event.choice);
      assert.equal(sha(JSON.stringify(state)), event.after);
    } catch (cause) {
      throw new Error('replay at event ' + (index + 1) + ': ' + cause.message);
    }
  }
  return state;
}

validatePack();
const [mode, file, rawLimit] = process.argv.slice(2);
if (mode === '--write-example') {
  writeFileSync(file, JSON.stringify(encode(example), null, 2) + '\n', { flag: 'wx' });
} else if (mode === '--replay') {
  const limit = rawLimit === undefined ? Infinity : Number(rawLimit);
  assert.ok(limit === Infinity || Number.isSafeInteger(limit) && limit >= 0, 'invalid event limit');
  console.log(JSON.stringify(replay(JSON.parse(readFileSync(file)), limit), null, 2));
} else {
  assert.equal(mode, undefined, 'unknown command');
  const graph = explore();
  const save = encode(example);
  const state = replay(save);
  assert.equal(state.scene, 'detaLeads');
  assert.equal(state.facts.tikhLeft, true);
  const checkpoint = { seq: 6, content, rules, state: replay(save, 6) };
  assert.equal(checkpoint.state.scene, 'cloak');
  assert.deepEqual(replay(save, Infinity, checkpoint), state);
  assert.throws(() => replay(save, Infinity, { ...checkpoint, seq: 5 }));
  assert.throws(() => next(initial(), '__proto__'), /unknown action/);
  const old = { schema: 1, game: save.game, content, rules, choices: example };
  assert.deepEqual(replay(old), state);
  const corrupt = structuredClone(save);
  corrupt.events[6].choice = 'walkItYourself';
  assert.throws(() => replay(corrupt), /event 7/);
  assert.throws(() => replay({ ...save, schema: 19 }), /unknown save schema/);
  assert.throws(() => replay({ ...save, rules: 'other' }), /missing rule revision/);
  assert.throws(() => replay({ ...save, game: 'proof' }), /foreign save/);
  console.log(JSON.stringify({ ...graph, proofs: Object.fromEntries(witnesses), replay: state.scene,
    oldSchema: 'equal', checkpointAt: 6, suffixEvents: 4, damagedEvent: 7 }, null, 2));
}
