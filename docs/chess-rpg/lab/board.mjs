// Deterministic authoring lab. Square 0 is a1, square 24 is e5.
const size = 5;
export const roles = ['rook', 'dog', 'signal'];
const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const diagonal = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const jumps = [[1, 2], [2, 1], [1, -2], [2, -1], [-1, 2], [-2, 1], [-1, -2], [-2, -1]];
export const at = (label) => {
  if (!/^[a-e][1-5]$/.test(label)) throw new RangeError('Unknown square ' + label);
  return label.charCodeAt(0) - 97 + size * (Number(label[1]) - 1);
};
export const label = (cell) => String.fromCharCode(97 + (cell % size)) + (1 + Math.floor(cell / size));
function shift(cell, dx, dy) {
  const x = (cell % size) + dx;
  const y = Math.floor(cell / size) + dy;
  return x >= 0 && x < size && y >= 0 && y < size ? x + size * y : -1;
}

const gustFrom = (entry, dx, dy) => ({ entry: at(entry), dx, dy });
export const boards = {
  ford: {
    title: 'Чужие ягнята', start: ['d2', 'a2', null], flock: 'c3', rocks: ['b2', 'e4'],
    exits: ['e3', 'c5'], keepers: { e3: 'e1', c5: 'a5' }, limit: 9, weather: [[null, gustFrom('a3', 1, 0), null, gustFrom('a4', 1, 0)]],
  },
  puzzle: {
    title: 'Под фонарём', start: [null, 'b2', 'e2'], flock: 'c3', rocks: ['d4', 'b4'],
    exits: ['e3'], limit: 5, weather: [[gustFrom('e3', -1, 0), gustFrom('c5', 0, -1), null]],
  },
  storm: {
    title: 'Чёрный наст', start: ['a1', 'a2', null], flock: 'c3', rocks: ['b2', 'b4', 'd4'],
    latch: 'a4', anchor: 'c4', exits: ['e3'], limit: 9,
    weather: [[gustFrom('c5', 0, -1), null], [gustFrom('a3', 1, 0), gustFrom('e4', -1, 0), gustFrom('c1', 0, 1)]],
  },
};

export function prepare(spec) {
  return {
    ...spec, rocks: new Set(spec.rocks.map(at)), exits: spec.exits.map(at),
    latch: spec.latch ? at(spec.latch) : null, anchor: spec.anchor ? at(spec.anchor) : null,
    keepers: new Map(Object.entries(spec.keepers || {}).map(([exit, post]) => [at(exit), at(post)])),
    initial: { pieces: spec.start.map(x => x === null ? -1 : at(x)), flock: at(spec.flock), phase: 0, beat: 0, turn: 0 },
  };
}
export function terminal(board, state) {
  if (state.flock < 0) return 'scattered';
  if ((board.latch === null || state.phase === 1) && (board.anchor === null || state.pieces[0] === board.anchor) &&
      (!board.keepers.has(state.flock) || state.pieces[0] === board.keepers.get(state.flock)) &&
      board.exits.includes(state.flock)) return 'home';
  if (state.turn >= board.limit) return 'late';
  return 'playing';
}
function isVacant(board, pieces, cell) {
  return cell >= 0 && !board.rocks.has(cell) && !pieces.includes(cell);
}
function* destinations(board, state, actor) {
  const from = state.pieces[actor];
  if (from === -1) return;
  const directions = [straight, jumps, diagonal][actor];
  for (const [dx, dy] of directions) {
    let cell = shift(from, dx, dy);
    while (isVacant(board, state.pieces, cell) && cell !== state.flock) {
      yield cell;
      if (actor === 1) break;
      cell = shift(cell, dx, dy);
    }
  }
}
export function* choices(board, state) {
  if (terminal(board, state) !== 'playing') return;
  for (let actor = 0; actor < roles.length; actor += 1) {
    for (const to of destinations(board, state, actor)) {
      yield { actor, to, push: false };
      if (actor !== 1) continue;
      for (const [dx, dy] of straight) {
        if (shift(to, dx, dy) !== state.flock) continue;
        const behind = shift(state.flock, dx, dy);
        if (behind >= 0 && !board.rocks.has(behind) &&
            !state.pieces.some((cell, index) => index !== actor && cell === behind)) {
          yield { actor, to, push: true };
        }
      }
    }
  }
}
function signalled(board, pieces, flock) {
  if (pieces[2] < 0) return false;
  for (const [dx, dy] of diagonal) {
    let cell = shift(pieces[2], dx, dy);
    while (isVacant(board, pieces, cell)) {
      if (cell === flock) return true;
      cell = shift(cell, dx, dy);
    }
  }
  return false;
}
export function transition(board, state, action) {
  if (!Array.from(choices(board, state)).some(a =>
    a.actor === action.actor && a.to === action.to && a.push === action.push)) {
    throw new RangeError('Illegal board action');
  }
  const pieces = state.pieces.slice();
  pieces[action.actor] = action.to;
  let flock = state.flock;
  if (action.push) flock += flock - action.to;
  // The visible intent belongs to the old phase, even when the latch changes.
  const cycle = board.weather[state.phase];
  const gust = cycle[state.beat];
  if (gust && !signalled(board, pieces, flock)) {
    let cell = gust.entry;
    while (isVacant(board, pieces, cell)) {
      if (cell === flock) {
        const pushed = shift(cell, gust.dx, gust.dy);
        // The flock braces against a fixed fence or handler; open edges scatter it.
        if (pushed < 0 || isVacant(board, pieces, pushed)) flock = pushed;
        break;
      }
      cell = shift(cell, gust.dx, gust.dy);
    }
  }
  const opened = board.latch !== null && state.phase === 0 && pieces[0] === board.latch;
  return { pieces, flock, turn: state.turn + 1,
    phase: opened ? 1 : state.phase, beat: opened ? 0 : (state.beat + 1) % cycle.length };
}
export function describe(a) { return roles[a.actor] + '@' + label(a.to) + (a.push ? '+' : ''); }
