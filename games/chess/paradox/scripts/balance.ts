import { choose } from '../src/core/engine.ts'
import { apply, create } from '../src/core/paradox.ts'
const rounds = Number(process.argv[2] ?? 6)
const stats = {
  white: 0,
  black: 0,
  draw: 0,
  stopped: 0,
  plies: 0,
  splits: 0,
  probes: 0,
  captured: 0,
  escapes: 0,
  misses: 0,
}
for (let pair = 0; pair < rounds; pair++)
  for (const reverse of [false, true]) {
    let s = create(),
      seed = 31 + pair * 917
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed
    }
    for (let n = 0; !s.end && n < 650; n++) {
      const level = (s.position.turn === 'white') !== reverse ? 3 : 5
      const order = choose(s, level, next())
      if (!order) break
      s = apply(s, order, () => next() >= 2147483648)
      const e = s.history.at(-1)!
      stats.plies++
      if (order.kind === 'split') stats.splits++
      if (e.coins.length) {
        stats.probes++
        if (e.captured) stats.captured++
        else if (e.coins.some((c) => c.role === 'attacker' && c.kept !== order.from)) stats.misses++
        else stats.escapes++
      }
    }
    if (!s.end) stats.stopped++
    else if (s.end.winner) stats[s.end.winner]++
    else stats.draw++
  }
console.log(JSON.stringify({ pairs: rounds, ...stats }))
