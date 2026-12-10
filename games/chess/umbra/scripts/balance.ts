import { choose } from '../src/core/engine.ts'
import { apply, create, inCheck } from '../src/core/umbra.ts'
const pairs = Number(process.argv[2] ?? 12)
const stats = {
  white: 0,
  black: 0,
  draw: 0,
  stopped: 0,
  plies: 0,
  crossings: 0,
  savedFromCheck: 0,
  seals: 0,
  unanchored: 0,
  shadowCaptures: 0,
}
for (let pair = 0; pair < pairs; pair++)
  for (const reverse of [false, true]) {
    let s = create(),
      seed = 2137 + pair * 719
    for (let n = 0; !s.end && n < 700; n++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const o = choose(s, (s.position.turn === 'white') !== reverse ? 3 : 5, seed)
      if (!o) break
      const checked = inCheck(s)
      s = apply(s, o)
      const e = s.history.at(-1)!
      stats.plies++
      if (o.kind === 'shift') {
        stats.crossings++
        if (checked) stats.savedFromCheck++
      }
      if (e.sealed) stats.seals++
      if (e.freed) stats.unanchored++
      if (e.captured && o.layer === 1) stats.shadowCaptures++
    }
    if (!s.end) stats.stopped++
    else if (s.end.winner) stats[s.end.winner]++
    else stats.draw++
  }
console.log(JSON.stringify({ pairs, ...stats }))
