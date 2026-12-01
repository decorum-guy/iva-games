/**
 * Narrow rules experiment, no production dependencies. Run: node docs/chess-rpg/lab/tactics.mjs
 * One pen of sheep occupies one square. File a is left, rank 1 is south.
 */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

import { boards, prepare, terminal, choices, transition, describe, label, at } from './board.mjs';

function key(s) {
  return [s.pieces.join(','), s.flock, s.phase, s.beat, s.turn,
    s.predators.map(wolf => [wolf.cell, wolf.step].join(':')).join(','), Number(s.caught)].join('/');
}
function play(board, start, route) {
  let s = start;
  for (const token of route) {
    const action = Array.from(choices(board, s)).find(a => describe(a) === token);
    assert.ok(action, 'Illegal replay action ' + token);
    s = transition(board, s, action);
  }
  return s;
}
// Search all reachable states at each depth. Merge equal states but count distinct
// shortest action sequences. One witness suffices for author playback.
export function solve(board, target = null, start = board.initial) {
  let layer = new Map([[key(start), { state: start, route: [], count: 1 }]]);
  let expanded = 0;
  while (layer.size) {
    const successes = [...layer.values()].filter(n => terminal(board, n.state) === 'home' &&
      (target === null || n.state.flock === target));
    if (successes.length) return {
      depth: successes[0].route.length,
      routes: successes.reduce((sum, n) => sum + n.count, 0), route: successes[0].route, expanded,
    };
    const next = new Map();
    for (const node of layer.values()) {
      expanded++;
      for (const a of choices(board, node.state)) {
        const state = transition(board, node.state, a);
        const k = key(state);
        const existing = next.get(k);
        if (existing) existing.count += node.count;
        else next.set(k, { state, route: [...node.route, describe(a)], count: node.count });
      }
    }
    layer = next;
  }
  return null;
}

export function exitWitness(boardId, exitLabel) {
  const board = prepare(boards[boardId]);
  const exit = at(exitLabel);
  assert.ok(board.exits.includes(exit), 'Not an authored exit: ' + exitLabel);
  const solution = solve(board, exit);
  assert.ok(solution, 'Unreachable exit: ' + exitLabel);
  const state = play(board, board.initial, solution.route);
  assert.equal(terminal(board, state), 'home');
  assert.equal(state.flock, exit);
  return solution.route;
}

export function check() {
  for (const [id, spec] of Object.entries(boards)) {
    const board = prepare(spec);
    console.log('\n' + spec.title);
    for (const exit of board.exits) {
      const begin = performance.now();
      const solution = solve(board, exit);
      assert.ok(solution, 'Unreachable ' + label(exit));
      const end = play(board, board.initial, solution.route);
      assert.equal(terminal(board, end), 'home');
      assert.equal(end.flock, exit);
      if (board.latch !== null) assert.equal(end.phase, 1);
      const prefix = solution.route.slice(0, 2);
      const resumed = play(board, board.initial, JSON.parse(JSON.stringify(prefix)));
      assert.deepEqual(play(board, resumed, solution.route.slice(2)), end);
      assert.deepEqual([...choices(board, end)], []);
      if (id === 'puzzle') {
        assert.deepEqual([solution.depth, solution.routes], [5, 2]);
        const secondLine = solution.route.map(a => a === 'signal@c4' ? 'signal@b5' : a);
        assert.notDeepEqual(secondLine, solution.route);
        assert.equal(terminal(board, play(board, board.initial, secondLine)), 'home');
        const withoutSignal = prepare({ ...spec, start: [null, 'b2', null] });
        assert.equal(solve(withoutSignal), null);
      }
      console.log(label(exit), JSON.stringify(solution), Math.round(performance.now() - begin) + ' ms');
    }
  }
  const ford = prepare(boards.ford);
  assert.throws(() => transition(ford, ford.initial, { actor: 0, to: at('d2'), push: false }), RangeError);
  assert.throws(() => transition(ford, ford.initial, { actor: 1, to: at('c3'), push: true }), RangeError);
  const closed = { ...ford.initial, flock: at('e3') };
  assert.equal(terminal(ford, closed), 'playing');
  const late = prepare({ ...boards.ford, limit: 1 });
  const tooSlow = play(late, late.initial, ['rook@e2']);
  assert.equal(terminal(late, tooSlow), 'late');
  const exposed = prepare({ ...boards.ford, flock: 'e3', weather: [[{entry: at('a3'), dx: 1, dy: 0}]] });
  const scattered = play(exposed, exposed.initial, ['rook@e2']);
  assert.equal(terminal(exposed, scattered), 'scattered');
  const storm = prepare(boards.storm);
  const beforeGate = play(storm, storm.initial, ['dog@c1']);
  const opened = play(storm, beforeGate, ['rook@a4']);
  assert.deepEqual([opened.phase, opened.beat, opened.flock], [1, 0, beforeGate.flock]);
  assert.notEqual(terminal(storm, opened), 'home');
  const earlyDrive = ['rook@b1', 'dog@c1+', 'dog@b3+', 'rook@a1', 'rook@a4',
    'rook@a5', 'rook@c5', 'rook@c4', 'dog@c5'];
  const lateOpening = play(storm, storm.initial, earlyDrive.slice(0, 5));
  assert.deepEqual([lateOpening.phase, lateOpening.flock], [1, at('d3')]);
  assert.equal(terminal(storm, play(storm, storm.initial, earlyDrive)), 'home');
  const routeBlocked = prepare({ ...boards.storm, anchor: 'b4' });
  assert.equal(solve(routeBlocked), null);
  const trail = prepare(boards.wolves), boss = prepare(boards.grey);
  const lengths = [solve(ford, at('c5')).depth, solve(trail).depth, solve(boss).depth];
  assert.ok(lengths[0] < lengths[1] && lengths[1] < lengths[2]);
  const ambush = ['dog@b4', 'dog@c2', 'dog@a3+', 'dog@c2+', 'dog@b4+', 'dog@d3+'];
  assert.equal(terminal(trail, play(trail, trail.initial, ambush)), 'caught');
  const openedPass = play(boss, boss.initial, ['dog@c1', 'rook@a4']);
  assert.equal(openedPass.phase, 1);
  const lunge = play(boss, openedPass, ['rook@a5', 'rook@b5']);
  assert.equal(terminal(boss, lunge), 'caught');
  assert.equal(lunge.predators[0].cell, lunge.flock);
  console.log('Replay, both puzzle answers, timeout, scatter, sealed gate and rejected moves passed.');
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) check();
