import { Bishop, King, Knight, Pawn, Rook, checked, file, opposite, play, rank, sign } from './position.ts'
import type { Position, Side } from './position.ts'
import { actions, next, origin, tokens } from './echo.ts'
import type { Action, State } from './echo.ts'
const values = [0, 100, 320, 335, 515, 955, 0]
export function evaluate(p: Position, side: Side): number {
  let score = 0
  for (let i = 0; i < 64; i++) {
    const v = p.board[i]
    if (!v) continue
    const c = Math.sign(v),
      k = Math.abs(v),
      r = c > 0 ? rank(i) : 7 - rank(i),
      f = file(i),
      center = 7 - Math.abs(3.5 - f) - Math.abs(3.5 - r)
    let weight = values[k]
    if (k === Pawn) weight += r * r * 1.6 + center * 3
    if (k === Knight || k === Bishop) weight += center * 7 + (r > 0 ? 13 : 0)
    if (k === Rook) weight += r * 2
    if (k === King) weight += (r === 0 && (f === 2 || f === 6) ? 23 : 0) - Math.max(0, r - 1) * 6
    score += c * weight
  }
  return score * sign(side)
}
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function ordered(s: State, random: () => number, noise: number) {
  const side = s.pos.turn
  return actions(s)
    .map((a) => {
      const p = play(origin(s, a.kind), a)
      const score =
        evaluate(p, side) + (checked(p) ? 32 : 0) - (a.kind === 'echo' ? 22 : 0) + random() * noise
      return { a, score }
    })
    .sort((a, b) => b.score - a.score)
}
export function choose(s: State, level: number, random = Math.random): Action | null {
  const depth = level < 3 ? 1 : level < 7 ? 2 : 3,
    width = 2 + Math.min(10, Math.max(1, level)),
    noise = Math.max(2, 70 - 7 * level)
  function search(state: State, remaining: number, alpha: number, beta: number): number {
    const choices = ordered(state, random, 0)
    if (!choices.length) return checked(state.pos) ? -30000 - remaining : 0
    if (remaining === 1) return choices[0].score
    let best = -Infinity
    for (const { a } of choices.slice(0, width)) {
      const score = -search(next(state, a, false), remaining - 1, -beta, -alpha)
      best = Math.max(best, score)
      alpha = Math.max(alpha, best)
      if (alpha >= beta) break
    }
    return best
  }
  const opts = ordered(s, random, noise)
  if (!opts.length) return null
  if (depth === 1) return opts[0].a
  let best = -Infinity,
    picked = opts[0].a
  for (const { a } of opts.slice(0, width)) {
    const child = next(s, a, false)
    const resource = 4 * (tokens(child, s.pos.turn) - tokens(child, opposite(s.pos.turn)))
    const score =
      -search(child, depth - 1, -Infinity, Infinity) +
      resource +
      (a.kind === 'echo' ? -14 : 0) +
      random() * noise
    if (score > best) {
      best = score
      picked = a
    }
  }
  return picked
}
