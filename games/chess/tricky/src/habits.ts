import { Chess, type Move, type Square } from 'chess.js'
import type { Motif } from './tactics.ts'
import { code } from './core.ts'
import { features, worth } from './human.ts'
import { answers } from './answers.ts'

// One residual model per local player. No board positions or move history in the profile.
export type Style = { seen: number; bias: number[] }
export type Memory = { style?: Style; n: number; skill: number; win: number; local: Record<Motif, number> }
export const fresh = (): Memory => ({
  n: 0,
  skill: 0,
  win: 0,
  local: { mate: 0, offer: 0, line: 0, fork: 0 },
})
export type Prediction = { m: Move; u: string; p: number; traits: number[] }
const limit = (v: number, cap: number) => Math.max(-cap, Math.min(v, cap))
function exposure(b: Chess, s: Square) {
  const a = b.get(s)!
  const enemy = a.color === 'w' ? 'b' : 'w'
  const attacks = b.attackers(s, enemy)
  if (!attacks.length) return 0
  if (!b.isAttacked(s, a.color)) return worth[a.type]
  return Math.max(0, worth[a.type] - Math.min(...attacks.map((t) => worth[b.get(t)!.type])))
}
export function describe(b: Chess, m: Move, last: string) {
  const x = features(b, m, last),
    a = new Chess(m.after)
  const rank = m.color === 'w' ? +m.to[1] : 9 - Number(m.to[1])
  const file = m.to.charCodeAt(0) - 96
  const foe = m.color === 'w' ? 'b' : 'w'
  const cap = x[1],
    cost = x[12],
    pawn = m.piece === 'p'
  const adv = rank - (m.color === 'w' ? +m.from[1] : 9 - Number(m.from[1]))
  const early = b.moveNumber() < 13
  let loose = 0,
    covered = 0,
    opens = 0,
    defends = 0,
    otherThreat = 0
  for (const piece of a.board().flat()) {
    if (!piece || piece.type === 'k' || piece.square === m.to) continue
    const square = piece.square
    if (piece.color === m.color) {
      const danger = exposure(a, square)
      loose = Math.max(loose, danger)
      if (a.attackers(square, m.color).includes(m.to)) {
        covered += 1
        if (a.isAttacked(square, foe)) defends = Math.max(defends, worth[piece.type])
      }
      if (danger > 0 && b.get(square)) opens = Math.max(opens, danger - exposure(b, square))
    } else if (a.attackers(square, m.color).includes(m.to)) {
      otherThreat = Math.max(otherThreat, exposure(a, square))
    }
  }
  const centre = +(rank >= 4 && rank <= 5 && file >= 4 && file <= 5)
  const trade = +(cap > 0 && x[11] > 0 && Math.abs(cap - worth[m.piece]) < 0.6)
  const flank = +(file <= 2 || file >= 7)
  const pressure = +!!(x[4] || x[5] || x[21] || otherThreat >= 2)
  const newAttack = +(m.piece === 'p' && x[22] > 1)
  const push = +(adv > 0 && rank >= 5 && !cap)
  // Capture, equal trade, attack, check, queen, pawn, development, knight,
  // outside file, centre, advance, risk, protection, bishop, kingside, retreat.
  const traits = [
    x[0],
    trade,
    pressure,
    x[4],
    x[19],
    x[15],
    x[17],
    x[20],
    flank,
    centre,
    push,
    +(x[11] && cost > cap),
    +!!(x[10] || defends),
    +(m.piece === 'b'),
    +(file >= 6),
    +(adv < 0 && !cap),
  ]
  const extra = [
    Math.min(5, loose),
    Math.min(5, opens),
    Math.min(4, covered),
    Math.min(5, defends),
    Math.min(5, otherThreat),
    centre,
    flank,
    trade,
    newAttack,
    push,
    Math.min(5, exposure(b, m.from)),
    Math.min(5, Math.max(0, cost - cap)),
    +(cost > cap + 0.5),
    +(cost > cap + 2),
    +(adv < 0),
    +(adv > 0),
    +(m.piece === 'b'),
    +(m.piece === 'r'),
    +(early && m.piece === 'q'),
    +(early && m.piece === 'k'),
    +(early && pawn && flank),
    +(early && pawn && centre),
    +(early && m.piece === 'n' && flank),
    +(early && rank === 3 && pawn),
    +(early && x[17] && rank === 3),
    +!!(
      pawn &&
      !cap &&
      a
        .board()
        .some((r) =>
          r.some(
            (p) => p && p.color === m.color && p.type === 'p' && p.square !== m.to && p.square[0] === m.to[0],
          ),
        )
    ),
    +!!(cap && x[11]),
    +(m.to === last.slice(2, 4) && !!cap),
    +(cap && cost > 0 ? cap >= cost : 0),
    +!!(x[4] && x[11]),
    +!!(x[4] && cap),
    +!!(loose > 0 && x[4]),
    +!!(loose > 0 && cap),
    +!!(cost && x[4]),
    +!!(cost && cap),
    +(m.promotion === 'q'),
    +((m.promotion && m.promotion !== 'q') || false),
  ]
  return { x: x.concat(extra), traits }
}
export function predict(fen: string, last: string, elo: number, style?: Style): Prediction[] {
  const b = new Chess(fen)
  const t = Math.max(0, Math.min(2, (elo - 750) / (elo < 1500 ? 750 : 700))),
    k = Math.min(1, Math.floor(t))
  const rows = b.moves({ verbose: true }).map((m) => {
    const { x, traits } = describe(b, m, last)
    const base = x.reduce((s, v, i) => s + v * (answers[k][i] * (1 - t + k) + answers[k + 1][i] * (t - k)), 0)
    const adjustment = traits.reduce((s, v, i) => s + v * (style?.bias?.[i] || 0), 0)
    return { m, u: code(m), p: Math.exp(base + limit(adjustment, 2.4)), traits }
  })
  const total = rows.reduce((s, v) => s + v.p, 0)
  for (const r of rows) r.p /= total
  return rows.sort((a, b) => b.p - a.p)
}
export function observe(style: Style | undefined, fen: string, last: string, uci: string, elo: number) {
  const rows = predict(fen, last, elo, style)
  const chosen = rows.find((r) => r.u === uci)
  if (!chosen || rows.length < 2 || rows[0].p > 0.97) return style
  const seen = style?.seen || 0
  // Online log likelihood gradient relative to alternatives available at this turn.
  const bias = chosen.traits.map((v, i) => {
    const mean = rows.reduce((s, r) => s + r.p * r.traits[i], 0)
    return limit(0.984 * (style?.bias?.[i] || 0) + 0.29 * (v - mean), 1.25)
  })
  return { seen: seen + 1, bias }
}
