import { Chess, type Move } from 'chess.js'
import { code } from './core.ts'
import { chance, inspect, invert, type Trap } from './tactics.ts'
import type { Line, Search } from './engine.ts'
export const grades = [
  'Brilliant',
  'Great',
  'Best',
  'Excellent',
  'Good',
  'Inaccuracy',
  'Mistake',
  'Blunder',
  'Miss',
] as const
export type Grade = (typeof grades)[number]
export type Assessment = {
  deep: boolean
  best: Line
  actual: Line
  grade: Grade
  loss: number
  trap?: Trap
  offer?: Line
}
export function grade(best: Line, actual: Line, alt?: Line, sacrifice = false): Grade {
  const drop = chance(best.cp) - chance(actual.cp)
  const loss = best.cp - actual.cp
  const winning = best.cp >= 175
  const played = best.pv[0] === actual.pv[0]
  if (sacrifice && (played || loss <= 65 || drop < 0.035) && actual.cp >= -25) return 'Brilliant'
  if (
    played &&
    alt &&
    !actual.mate &&
    best.cp - alt.cp >= 140 &&
    chance(best.cp) - chance(alt.cp) >= 0.145 &&
    best.cp > -170
  )
    return 'Great'
  if (played || loss <= 9 || (actual.mate && actual.mate > 0)) return 'Best'
  if (best.mate && best.mate > 0 && actual.cp < 240 && actual.cp >= -110) return 'Miss'
  if (drop >= 0.32 || (best.cp > -125 && actual.cp < -250 && loss >= 235)) return 'Blunder'
  if (winning && actual.cp < 175 && loss >= 115 && drop >= 0.09) return 'Miss'
  if (best.cp < -140 && actual.cp <= -300 && loss >= 130 && drop >= 0.075) return 'Miss'
  if (drop >= 0.165 || (loss >= 170 && drop >= 0.065)) return 'Mistake'
  if (drop >= 0.079 || (loss >= 105 && drop >= 0.042)) return 'Inaccuracy'
  return drop > 0.034 ? 'Good' : 'Excellent'
}
export function analysis(search: Search, deep: boolean) {
  const nodes = deep ? 58000 : 2300
  let cached: { fen: string; lines: Line[] } | undefined
  return async (m: Move, prev = '', elo = 1200): Promise<Assessment> => {
    const u = code(m),
      prior = cached?.fen === m.before ? cached.lines : await search(m.before, nodes, deep ? 6 : 2)
    const best = prior[0]
    const b = new Chess(m.after)
    const terminal =
      b.isCheckmate() || b.isStalemate() || b.isInsufficientMaterial() || Number(m.after.split(' ')[4]) >= 150
    const reply = terminal ? [] : await search(m.after, nodes, deep ? 6 : 2)
    cached = { fen: m.after, lines: reply }
    const actual: Line = reply.length
      ? invert(reply[0], u)
      : { pv: [u], cp: b.isCheckmate() ? 19999 : 0, depth: 1, mate: b.isCheckmate() ? 1 : undefined }
    const top = best.pv[0] === u || best.cp < actual.cp ? actual : best
    let tag: { trap?: Trap; offer?: Line } = {}
    if (deep && reply.length && top.cp - actual.cp <= 138 && actual.cp >= -125 && !actual.mate)
      tag = await inspect(search, m, reply, elo, prev, top, 41000, true)
    return {
      deep,
      best: top,
      actual,
      loss: Math.max(0, chance(top.cp) - chance(actual.cp)),
      grade: grade(
        top,
        actual,
        prior.find((l) => l.pv[0] !== u),
        !!tag.offer,
      ),
      ...tag,
    }
  }
}
