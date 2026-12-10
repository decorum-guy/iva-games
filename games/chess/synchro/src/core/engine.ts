import { King, Pawn, attacked, file, opposite, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Position, Side } from '@chess-2/engine-sdk/geometry'
import { orders, resolve, weight } from './synchro.ts'
import type { Order, View } from './synchro.ts'

function prng(seed: number) {
  let n = seed >>> 0
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296 }
}
function assess(pos: Position, side: Side) {
  const us = sign(side), ours = pos.board.indexOf(us * King), theirs = pos.board.indexOf(-us * King)
  if (ours < 0 || theirs < 0) return ours < 0 ? theirs < 0 ? 0 : -190 : 190
  let sum = 0
  pos.board.forEach((p, at) => {
    if (!p) return
    const type = Math.abs(p), s = Math.sign(p)
    const center = 7 - Math.abs(file(at) - 3.5) - Math.abs(rank(at) - 3.5)
    const enemy = s === us ? theirs : ours
    const reach = 7 - Math.max(Math.abs(file(at) - file(enemy)), Math.abs(rank(at) - rank(enemy)))
    sum += s * us * (weight[type] * 2.4 + (type === King ? -center * .18 : center * .15 + reach * .28)
      + (type === Pawn ? (s > 0 ? rank(at) : 7 - rank(at)) * .38 : 0))
  })
  return sum + (attacked(pos.board, theirs, side) ? 5 : 0) - (attacked(pos.board, ours, opposite(side)) ? 5 : 0)
}
export function choose(view: View, level: number, seed: number): Order | undefined {
  if (!view.canOrder) return undefined
  const rng = prng(seed), side = view.viewer, enemy = opposite(side), position = view.position
  const sortByPromise = (list: Order[], rival: Side) => list.map(order => ({
    order, score: assess(resolve(position, { white: null, black: null, [rival]: order }, 0, false).next, rival)
      + rng() * (16 - level),
  })).sort((a, b) => b.score - a.score)
  const opposition = sortByPromise(orders(position, enemy), enemy).slice(0, 2 + level).map(choice => choice.order)
  const all = orders(position, side)
  let best = -Infinity, choice: Order | undefined
  for (const order of all) {
    const evaluations = (opposition.length ? opposition : [null]).map(reply =>
      assess(resolve(position, { white: null, black: null, [side]: order, [enemy]: reply }, 0, false).next, side))
    const mean = evaluations.reduce((sum, score) => sum + score, 0) / evaluations.length
    const downside = Math.min(...evaluations)
    const score = mean * (1 - level / 22) + downside * level / 22 + rng() * (18 - level * 1.65)
    if (score > best) { best = score; choice = order }
  }
  return choice
}
