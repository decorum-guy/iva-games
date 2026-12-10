import { King, Pawn, file, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Layout, Order } from './paradox.ts'
import { inCheck, orders, outcomes } from './paradox.ts'
const worth = [0, 1, 3.15, 3.25, 5, 9, 0]
function score(layout: Layout, color: number) {
  const halves = new Set(layout.pairs.flat())
  let value = 0
  layout.position.board.forEach((piece, at) => {
    if (!piece) return
    const kind = Math.abs(piece),
      s = Math.sign(piece)
    const center = 7 - Math.abs(file(at) - 3.5) - Math.abs(rank(at) - 3.5)
    const advance = s > 0 ? rank(at) : 7 - rank(at)
    const amount =
      worth[kind] + (kind === King ? -center * 0.025 : center * 0.055) + (kind === Pawn ? advance * 0.13 : 0)
    value += s * amount * (halves.has(at) ? 0.51 : 1)
  })
  return value * color + (inCheck(layout) ? -0.34 * color * sign(layout.position.turn) : 0)
}
export function choose(layout: Layout, level: number, seed: number): Order | undefined {
  const color = sign(layout.position.turn)
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const evaluate = (pos: Layout, order: Order, c: number) =>
    outcomes(pos, order).reduce((sum, o) => sum + score(o, c) * 0.5 ** o.entry.coins.length, 0)
  const ranked = orders(layout)
    .map((order) => ({ order, score: evaluate(layout, order, color) + random() * (11 - level) * 0.12 }))
    .sort((a, b) => b.score - a.score)
  if (level <= 3 || !ranked.length) return ranked[0]?.order
  let best = -Infinity,
    choice = ranked[0].order
  for (const candidate of ranked.slice(0, 2 + level)) {
    let value = 0
    for (const o of outcomes(layout, candidate.order)) {
      const replies = orders(o)
      const branch = replies.length
        ? -Math.max(...replies.map((r) => evaluate(o, r, -color)))
        : inCheck(o)
          ? 150
          : 0
      value += branch * 0.5 ** o.entry.coins.length
    }
    const result = value + candidate.score * 0.25 + random() * (11 - level) * 0.06
    if (result > best) {
      best = result
      choice = candidate.order
    }
  }
  return choice
}
