import { boards, prepare, choices, transition, describe, label, terminal } from './board.mjs';

export const dialogueLength = 3;
export const rounds = [
  {
    id: 'ford',
    title: ['Чужие ягнята', 'Someone Else’s Lambs'],
    place: ['Верхний двор', 'Upper Pasture'],
    objective: ['Выведите ягнят к воротам. Лика должна стоять у соответствующего засова.',
      'Lead the lambs to a gate. Keep Lika at the matching latch.'],
    routes: [
      { exit: 'e3', post: 'e1', name: ['Общий загон', 'Common fold'] },
      { exit: 'c5', post: 'a5', name: ['Сеновал Яны', 'Yana’s hayloft'] },
    ],
  },
  {
    id: 'wolves',
    title: ['Волчья тропа', 'The Wolves’ Trail'],
    place: ['Каменная тропа', 'Stone Trail'],
    objective: ['Проведите ягнят к калитке, пока Лика держит засов. Волки выходят на отмеченные клетки. Их можно остановить фигурой на пути.',
      'Herd the lambs to the gate while Lika holds its latch. Wolves move to the marked squares. Put a piece in their way to stop them.'],
    routes: [
      { exit: 'b5', post: 'c4', name: ['Верхняя калитка', 'Upper gate'] },
    ],
  },
  {
    id: 'grey',
    title: ['Седой на перевале', 'Grey on the Pass'],
    place: ['Перевал', 'Mountain Pass'],
    objective: ['Откройте створку Ликой. Седой бросится за стадом. Займите дозорный камень Ликой и выведите ягнят через ворота.',
      'Open the bar with Lika. Grey will start hunting. Hold the watch stone with Lika and herd the lambs through the gate.'],
    routes: [
      { exit: 'e3', post: 'a4', name: ['Створка', 'Bar'] },
      { post: 'c4', name: ['Дозорный камень', 'Watch stone'] },
    ],
    watch: 'c4',
  },
].map(round => ({ ...round, board: prepare(boards[round.id]) }));

export function newDemoRound(entered = false, retries = 0) {
  return { entered, retries, moves: [] };
}

export function newDemo() {
  return { version: 1, page: 0, rounds: [newDemoRound(true)], finished: false };
}

export function readDemo(raw) {
  const game = JSON.parse(raw);
  if (game === null || game.version !== 1 ||
      !Number.isInteger(game.page) || game.page < 0 || game.page > dialogueLength ||
      typeof game.finished !== 'boolean' ||
      !Array.isArray(game.rounds) || game.rounds.length < 1 || game.rounds.length > rounds.length ||
      (game.page < dialogueLength && (game.rounds.length !== 1 || game.rounds[0]?.moves?.length)))
    throw new Error('Invalid demo save');
  let firstExit, state;
  for (const [index, saved] of game.rounds.entries()) {
    const { board } = rounds[index];
    if (!saved || typeof saved.entered !== 'boolean' ||
        (index === 0 && !saved.entered) || !Number.isSafeInteger(saved.retries) || saved.retries < 0 ||
        !Array.isArray(saved.moves) || saved.moves.length > board.limit ||
        (!saved.entered && (saved.moves.length || saved.retries)))
      throw new Error('Invalid demo round');
    state = board.initial;
    for (const token of saved.moves) {
      const action = [...choices(board, state)].find(move => describe(move) === token);
      if (!action) throw new Error('Invalid demo move');
      state = transition(board, state, action);
    }
    const complete = terminal(board, state) === 'home';
    if (((index < game.rounds.length - 1) || game.finished) && !complete)
      throw new Error('An unfinished round cannot advance');
    if (index === 0 && complete) firstExit = label(state.flock);
  }
  if (game.finished && game.rounds.length !== rounds.length) throw new Error('Early ending');
  return { game, firstExit, state };
}
