import { Chess, type Move, type PieceSymbol } from 'chess.js'
import { code } from './core.ts'
import { weights } from './weights.ts'
export const worth: Record<PieceSymbol, number> = { p: 1, b: 3.2, n: 3.1, r: 5, q: 9, k: 12 }
export function features(board: Chess, m: Move, last: string) {
  const other = m.color === 'w' ? 'b' : 'w',
    pawn = m.piece === 'p'
  const was = board.isAttacked(m.from, other)
  const child = new Chess(m.after)
  const guards = child.attackers(m.to, m.color),
    danger = child.attackers(m.to, other)
  const risk = danger.length
    ? Math.max(
        0,
        worth[m.piece] - (guards.length ? Math.min(...danger.map((s) => worth[child.get(s)!.type])) : 0),
      )
    : 0
  const cap = m.captured ? worth[m.captured] : 0
  let threat = 0,
    loose = 0
  for (const rank of child.board())
    for (const p of rank) {
      if (!p || p.color !== other || p.type === 'k' || !child.attackers(p.square, m.color).includes(m.to))
        continue
      if (!child.isAttacked(p.square, other)) loose = Math.max(loose, worth[p.type])
      threat = Math.max(threat, worth[p.type])
    }
  const centre = (s: string) => Math.abs(+s[1] - 4.5) + Math.abs(s.charCodeAt(0) - 100.5)
  const home = m.color === 'w' ? '1' : '8',
    rank = m.color === 'w' ? +m.to[1] : 9 - Number(m.to[1])
  const recapture = last.slice(2, 4) === m.to
  return [
    Number(!!cap),
    cap,
    Number(recapture),
    Math.min(3, cap - risk),
    +m.san.includes('+'),
    +m.san.includes('#'),
    +m.san.startsWith('O'),
    +(m.promotion === 'q'),
    +(!!m.promotion && m.promotion !== 'q'),
    +was,
    +(was && !danger.length),
    +!!danger.length,
    risk,
    +!!guards.length,
    centre(m.from) - centre(m.to),
    +pawn,
    +(pawn && rank >= 5),
    +('nb'.includes(m.piece) && m.from[1] === home),
    +(m.piece === 'k'),
    +(m.piece === 'q'),
    +(m.piece === 'n'),
    +(threat > worth[m.piece]),
    threat,
    loose,
    +(last.slice(2, 4) === m.from),
    +(m.from[0] === m.to[0] && Math.abs(+m.to[1] - Number(m.from[1])) === 2 && pawn),
    +(!pawn && !cap && rank > 4),
  ]
}
export function forecast(fen: string, last: string, elo: number) {
  const b = new Chess(fen)
  const t = Math.max(0, Math.min(2, (elo - 750) / (elo < 1500 ? 750 : 700))),
    k = Math.min(1, Math.floor(t))
  const rows = b.moves({ verbose: true }).map((m) => {
    const logit = features(b, m, last).reduce(
      (a, v, i) => a + v * (weights[k][i] * (1 - t + k) + weights[k + 1][i] * (t - k)),
      0,
    )
    return { m, u: code(m), p: Math.exp(logit) }
  })
  const sum = rows.reduce((a, r) => a + r.p, 0)
  for (const row of rows) row.p /= sum
  return rows.sort((a, b) => b.p - a.p)
}
