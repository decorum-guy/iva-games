import { Chess } from 'chess.js'
import { code, play, type State } from './core.ts'
import { forecast } from './human.ts'
import { chance, clamp, inspect, natural, soundDefence, targets, type Motif, type Trap } from './tactics.ts'
import type { Line, Search } from './engine.ts'

export type Memory = { n: number; skill: number; win: number; local: Record<Motif, number> }
export const fresh = (): Memory => ({
  n: 0,
  skill: 0,
  win: 0,
  local: { mate: 0, offer: 0, line: 0, fork: 0 },
})
export const target = (elo: number, p: Memory, m?: Motif) =>
  clamp(2.42 + (elo - 1200) / 1200 + p.skill + (m ? p.local[m] : 0), 1, 5)
export function learn(p: Memory, t: Trap, ok: boolean, elo: number): Memory {
  const expect = 1 / (1 + Math.exp((t.level - target(elo, p, t.motif)) * 0.88))
  const delta = (+ok - expect) * (p.n < 2 ? 0.13 : 0.31)
  return {
    n: p.n + 1,
    win: p.win + Number(ok),
    skill: clamp(p.skill + delta, -1.7, 1.9),
    local: { ...p.local, [t.motif]: clamp(p.local[t.motif] + 0.62 * delta, -0.68, 0.78) },
  }
}
export async function respond(search: Search, p: Memory, t: Trap, move: string, fen: string, elo: number) {
  if (soundDefence(t, move)) return learn(p, t, true, elo)
  if (move === t.bait.pv[0]) return learn(p, t, false, elo)
  const l = (await search(fen, 25000))[0]
  if (!l) return p
  const score = -l.cp
  if (soundDefence(t, move, score)) return learn(p, t, true, elo)
  // Don't infer recognition from an unrelated positional inaccuracy.
  if (t.defences[0].cp - score >= 145 && (l.pv[0] === t.bait.pv[1] || (l.mate && t.motif === 'mate')))
    return learn(p, t, false, elo)
  return p
}
export type Option = { line: Line; trap?: Trap }
export function pick(options: Option[], elo: number, p: Memory, random: number) {
  const leading = options[0],
    best = leading.line
  const strength = clamp((elo - 400) / 2000, 0, 1)
  if (best.mate !== undefined || best.cp > 260 || best.cp < -345 || options.length < 2) return leading
  const loss = (l: Line) => Math.max(0, best.cp - l.cp)
  const rank = (t: Trap, l: Line) =>
    Math.abs(t.level - target(elo, p, t.motif)) + 0.0015 * loss(l) - 0.17 * t.confidence
  const traps = options.filter(
    (o) =>
      o.trap &&
      loss(o.line) <= 140 - 84 * strength &&
      o.line.cp >= -140 &&
      chance(best.cp) - chance(o.line.cp) < 0.145,
  )
  traps.sort((a, b) => rank(a.trap!, a.line) - rank(b.trap!, b.line))
  if (traps.length) return traps[0]
  const rows = options.filter((o) => !o.line.mate && loss(o.line) < 55 + 340 * (1 - strength) ** 1.55)
  const weights = rows.map(({ line }, i) =>
    Math.exp(-loss(line) / (11 + 136 * (1 - strength) ** 2) - i * (0.045 + strength ** 3 * 0.62)),
  )
  let x = random * weights.reduce((a, b) => a + b, 0)
  return rows.find((_, i) => (x -= weights[i]) <= 0) ?? leading
}
export async function candidates(search: Search, s: State, elo: number): Promise<Option[]> {
  const fen = s.position.fen,
    prev = s.moves.at(-1) || ''
  const strength = clamp((elo - 400) / 2000, 0, 1)
  const n = Math.round(11500 + 59000 * strength ** 2)
  const lines = await search(fen, n, 8)
  if (!lines.length) throw Error('no move')
  const best = lines[0],
    out = lines.map((l): Option => ({ line: l }))
  if (best.mate !== undefined || best.cp > 260 || best.cp < -345) return out
  const likely = forecast(fen, prev, elo)
  const b = new Chess(fen)
  const moves = likely
    .map((r) => {
      const { m, u } = r,
        known = lines.find((l) => l.pv[0] === u)
      const hit = targets(m)
      const targetsCount = natural(m, prev) ? hit.size : 0
      const pin =
        'brq'.includes(m.piece) &&
        [...hit].some((sq) => {
          const board = new Chess(m.after)
          board.remove(sq)
          return board
            .board()
            .flat()
            .some(
              (q) =>
                q &&
                q.color !== m.color &&
                'kq'.includes(q.type) &&
                board.attackers(q.square, m.color).includes(m.to),
            )
        })
      const offered = new Chess(m.after).isAttacked(m.to, b.turn() === 'w' ? 'b' : 'w')
      return {
        ...r,
        known,
        key:
          4 * Number(pin) +
          (!m.san.includes('+') && targetsCount ? 1.5 : 0) +
          Math.min(2, targetsCount) +
          Number(offered) * (known ? 0.7 : -0.2) +
          1.2 * Number(!!known) +
          r.p,
      }
    })
    .filter(({ m, known, key }) => key >= 1 && natural(m, prev) && (!known || best.cp - known.cp <= 185))
    .sort((a, b) => b.key - a.key)
  // Probe forcing ideas beyond the top engine lines, and never prefer a lure to a forced win.
  for (const { m, u, known } of moves.slice(0, 8)) {
    const reply = await search(m.after, Math.round(9800 + strength * 9400), 5)
    if (!reply[0] || reply[0].mate || reply[0].cp > 140 || best.cp + reply[0].cp > 155) continue
    const { trap } = await inspect(search, m, reply, elo, prev, best, 18500)
    if (!trap) continue
    const line = known ?? {
      cp: Math.min(best.cp, -reply[0].cp),
      depth: reply[0].depth + 1,
      pv: [u, ...reply[0].pv],
    }
    const index = out.findIndex((o) => o.line.pv[0] === u)
    if (index >= 0) out[index] = { line, trap }
    else out.push({ line, trap })
  }
  return out
}
export async function choose(
  search: Search,
  s: State,
  elo: number,
  p: Memory,
  random: number,
  previous?: Trap,
) {
  const pool = await candidates(search, s, elo)
  const forced =
    previous?.bait.pv[0] === s.moves.at(-1) &&
    previous &&
    pool.find((o) => o.line.pv[0] === previous.bait.pv[1] && pool[0].line.cp - o.line.cp < 65)
  const selected = forced || pick(pool, elo, p, random)
  const m = play(new Chess(s.position.fen), selected.line.pv[0])
  return { uci: code(m), trap: selected.trap }
}
