import { King, Pawn, file, rank, sign } from '@chess-2/engine-sdk/geometry'
import { board, inCheck, orders, other, resolve, slot } from './umbra.ts'
import type { Layout, Order } from './umbra.ts'
const worth = [0, 1, 3.2, 3.3, 5, 9, 0]
function value(s: Layout, color: number) {
  let score = 0
  for (const l of [0, 1] as const) {
    const cells = board(s, l),
      peer = board(s, other(l))
    for (let at = 0; at < 64; at++) {
      const n = cells[at]
      if (!n) continue
      const k = Math.abs(n),
        side = Math.sign(n),
        center = 7 - Math.abs(file(at) - 3.5) - Math.abs(rank(at) - 3.5)
      const advance = side > 0 ? rank(at) : 7 - rank(at)
      const anchored = s.anchors.includes(slot(l, at))
      score +=
        side *
        (worth[k] +
          (k === King ? -0.04 : 0.045) * center +
          (k === Pawn ? advance * 0.13 : 0) +
          (peer[at] * side < 0 ? 0.12 : 0) -
          (anchored ? (k === King ? 0.29 : 0.05) : 0) +
          (l === 1 && k !== King ? 0.045 : 0))
    }
  }
  return color * (score + (inCheck(s) ? -0.4 * sign(s.position.turn) : 0))
}
export function choose(s: Layout, level: number, seed: number): Order | undefined {
  const color = sign(s.position.turn)
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const ranked = orders(s)
    .map((o) => ({ o, next: resolve(s, o) }))
    .map((c) => ({ ...c, score: value(c.next, color) + noise() * (11 - level) * 0.105 }))
    .sort((a, b) => b.score - a.score)
  if (level <= 3) return ranked[0]?.o
  let best = -Infinity,
    chosen = ranked[0]?.o
  for (const cand of ranked.slice(0, level + 2)) {
    const replies = orders(cand.next)
    const result = replies.length
      ? Math.min(...replies.map((r) => value(resolve(cand.next, r), color)))
      : inCheck(cand.next)
        ? 1000
        : 0
    const score = result + cand.score * 0.18 + noise() * (11 - level) * 0.055
    if (score > best) {
      best = score
      chosen = cand.o
    }
  }
  return chosen
}
