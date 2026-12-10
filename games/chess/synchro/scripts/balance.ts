import { choose } from '../src/core/engine.ts'
import { apply, create, resolve, view } from '../src/core/synchro.ts'
const summary = { white: 0, black: 0, draws: 0, stops: 0, rounds: 0, ambushes: 0, triggered: 0, interruptions: 0, savedKings: 0, clashes: 0, dualKings: 0 }
const pairs = Number(process.argv[2] ?? 24)
for (let seed = 1; seed <= pairs; seed++) for (const shift of [0, 1]) {
  let game = create()
  while (!game.end && game.round < 140) {
    const w = choose(view(game, 'white'), shift ? 5 : 7, seed * 311 + game.round * 17 + shift * 791)
    const b = choose(view(game, 'black'), shift ? 7 : 5, seed * 311 + game.round * 17 + (1 - shift) * 791)
    if (!w && !b) break
    const original = game.position
    if (w) game = apply(game, w, 'white')
    if (b) game = apply(game, b, 'black')
    const round = game.history.at(-1)!
    summary.clashes += round.ticks.reduce((n, tick) => n + tick.clashes.length, 0)
    for (const side of ['white', 'black'] as const) {
      if (round.orders[side]?.mode !== 'ambush') continue
      summary.ambushes++
      if (round.paths[side].length === 0) continue
      summary.triggered++
      const opponent = side === 'white' ? 'black' : 'white', color = side === 'white' ? 1 : -1
      const baseline = resolve(original, { ...round.orders, [side]: null }, game.round, false).next
      const disrupted = round.ticks.some(tick => tick.clashes.some(clash => clash.winner === opponent))
      if (disrupted) summary.interruptions++
      if (game.position.board.includes(color * 6) && !baseline.board.includes(color * 6)) summary.savedKings++
    }
  }
  summary.rounds += game.round
  if (game.end?.winner) summary[game.end.winner]++
  else if (game.end) { summary.draws++; if (game.end.reason === 'both-kings') summary.dualKings++ }
  else summary.stops++
}
console.log(JSON.stringify({ pairs, ...summary }))
