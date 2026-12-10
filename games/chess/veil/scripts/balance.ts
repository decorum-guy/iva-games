import { choose, chooseMove } from '../src/core/engine.ts'
import { apply, create, view } from '../src/core/veil.ts'

const pairs = Number(process.argv[2] ?? 48)
const report = { white: 0, black: 0, draw: 0, stops: 0, plies: 0, scouts: 0, changes: 0, emptyAttempts: 0, revealed: 0 }
for (let seed = 1; seed <= pairs; seed++) for (const swap of [0, 1]) {
  let game = create()
  let counter = 0
  while (!game.end && counter++ < 520) {
    const map = view(game, game.position.turn)
    const seat = Number(map.viewer === 'black') ^ swap
    const level = seat ? 7 : 5
    const noise = (seed * 9137 + map.ply * 961 + seat * 331) >>> 0
    const action = choose(map, level, noise)
    if (!action) break
    const ahead = action.kind === 'scout' ? chooseMove(map, level, noise) : undefined
    game = apply(game, action)
    if (action.kind === 'scout') {
      report.scouts++
      const after = view(game, map.viewer)
      report.revealed += after.board.filter((piece, at) => !!piece && map.board[at] === null).length
      const changed = chooseMove(after, level, noise)
      if (ahead?.from !== changed?.from || ahead?.to !== changed?.to) report.changes++
    } else if (view(game, map.viewer).log.at(-1)?.attempted !== undefined) report.emptyAttempts++
  }
  report.plies += game.ply
  if (!game.end) report.stops++
  else report[game.end.winner ?? 'draw']++
}
console.log(JSON.stringify({ pairs, ...report }))
