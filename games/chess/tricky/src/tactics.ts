import { Chess, type Move, type Square } from 'chess.js'
import { code, play } from './core.ts'
import { worth, forecast } from './human.ts'
import type { Line, Search } from './engine.ts'
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export const chance = (cp: number) => 1 / (1 + Math.exp(-cp / 228))
export function invert(l: Line, u: string): Line {
  return {
    cp: -l.cp,
    depth: l.depth + 1,
    mate: l.mate === undefined ? undefined : -l.mate + (l.mate < 0 ? 1 : 0),
    pv: [u, ...l.pv].slice(0, 12),
  }
}
export type Motif = 'fork' | 'offer' | 'mate' | 'line'
export type Trap = {
  motif: Motif
  level: number
  bait: Line
  defences: Line[]
  confidence: number
}
export function targets(m: Move) {
  const next = new Chess(m.after)
  const hit = new Set<Square>()
  for (const rank of next.board())
    for (const p of rank) {
      if (p && p.color !== m.color && next.attackers(p.square, m.color).includes(m.to)) hit.add(p.square)
    }
  return hit
}
// A pin must survive removing just one piece. Do not accumulate removals across rays.
export function pinned(m: Move, onlyKing = true) {
  if (!'brq'.includes(m.piece)) return
  const b = new Chess(m.after)
  for (const square of targets(m)) {
    if (b.get(square)?.type === 'k') continue
    const x = new Chess(m.after)
    x.remove(square)
    const hit = x
      .board()
      .flat()
      .some(
        (q) =>
          q &&
          q.color !== m.color &&
          (onlyKing ? 'k' : 'kq').includes(q.type) &&
          x.attackers(q.square, m.color).includes(m.to) &&
          !b.attackers(q.square, m.color).includes(m.to),
      )
    if (hit) return square
  }
}
// A neglected pawn by itself is not a combination. Require a second threat or a concrete follow-up.
function pawnTactic(m: Move, reply: Line) {
  if (m.captured !== 'p' || m.san.includes('+') || reply.mate || pinned(m)) return true
  const b = new Chess(m.after)
  if ([...targets(m)].filter((s) => b.get(s)?.type !== 'p').length >= 2) return true
  let gain = 1
  for (const u of reply.pv.slice(1, 6)) {
    const step = play(b, u)
    const value =
      (step.captured ? worth[step.captured] : 0) + (step.promotion ? worth[step.promotion] - 1 : 0)
    gain += step.color === m.color ? value : -value
  }
  return gain >= 2
}
export function natural(m: Move, previous: string) {
  if (m.piece === 'k' || (m.captured && m.to === previous.slice(2, 4))) return false
  return +m.to[1] * (m.color === 'w' ? 1 : -1) >= +m.from[1] * (m.color === 'w' ? 1 : -1) || !!m.captured
}
export function offered(m: Move, c: Move) {
  return (
    c.captured &&
    c.captured !== 'p' &&
    worth[c.captured] - (m.captured ? worth[m.captured] : 0) >= 2 &&
    (worth[c.captured] - worth[c.piece] > 1 || !new Chess(c.after).isAttacked(c.to, m.color))
  )
}
export function soundDefence(t: Trap, move: string, actual?: number) {
  return (
    t.defences.some((l) => l.pv[0] === move) ||
    (actual !== undefined &&
      actual >= t.defences[0].cp - 90 &&
      chance(t.defences[0].cp) - chance(actual) < 0.095)
  )
}
function adequate(lines: Line[]) {
  const best = lines[0].cp
  return lines.filter((l) => best - l.cp <= 90 && chance(best) - chance(l.cp) < 0.095)
}
// Require the initiating piece, an opened ray or a newly exposed square to
// contribute to a material gain. An unrelated hanging piece is not a trap.
function combination(start: Move, temptation: Move, response: Line, first: Move) {
  const before = new Chess(start.before)
  const board = new Chess(temptation.after)
  let swing = temptation.captured ? -worth[temptation.captured] : 0
  let related = first.from === start.to || !!pinned(start, false)
  const threat = targets(start)
  for (const u of response.pv.slice(0, 5)) {
    const step = play(board, u)
    const own = step.color === start.color
    const won = (step.captured ? worth[step.captured] : 0) + (step.promotion ? worth[step.promotion] - 1 : 0)
    swing += own ? won : -won
    if (own && (step.captured || /[+#]/.test(step.san))) {
      const newRay =
        before.get(step.from)?.color === start.color &&
        !before.attackers(step.to, start.color).includes(step.from) &&
        before.attackers(step.to, start.color).length <
          new Chess(start.after).attackers(step.to, start.color).length
      related ||= step.from === start.to || threat.has(step.to) || newRay
    }
  }
  return related && (!!response.mate || (swing >= 2 && response.cp >= 135))
}
export async function inspect(
  search: Search,
  played: Move,
  reply: Line[],
  elo: number,
  previous: string,
  bestBefore: Line,
  budget: number,
  tagged = false,
  proposals?: ReturnType<typeof forecast>,
) {
  const hit = targets(played),
    mover = code(played)
  const naturalMove = natural(played, previous)
  const result: { trap?: Trap; offer?: Line } = {}
  if (
    !reply.length ||
    Math.abs(bestBefore.cp) > 510 ||
    played.san.endsWith('#') ||
    (played.captured && played.to === previous.slice(2, 4))
  )
    return result
  const thoughts = proposals ?? forecast(played.after, mover, elo)
  const safe = adequate(reply)
  const newOffer = (m: Move) =>
    !!offered(played, m) &&
    (m.to === played.to ||
      m.from === previous.slice(2, 4) ||
      !new Chess(played.before).attackers(m.to, m.color).includes(m.from))
  const sacrifices = thoughts.filter((r) => newOffer(r.m))
  if (!proposals && !sacrifices.length && (!hit.size || !naturalMove)) return result
  const ray = pinned(played, false)
  const baits = thoughts
    .map(({ m, u, p }) => {
      const child = new Chess(m.after),
        danger = child.isAttacked(m.to, played.color),
        guards = child.isAttacked(m.to, m.color)
      const offer = newOffer(m)
      const attack = m.piece === 'p' && targets(m).size > 0
      const unsound =
        danger && !guards && worth[m.piece] > (m.captured ? worth[m.captured] : 0) + 1 && !m.san.includes('+')
      const plausible =
        offer ||
        (!unsound && (!!m.captured || attack || m.san.includes('+') || p > (proposals ? 0.07 : 0.13)))
      const pin =
        attack &&
        ray &&
        child.get(ray)?.color === m.color &&
        child.attackers(ray, played.color).includes(played.to)
      const lure =
        p +
        (pin ? 0.39 : 0) +
        (offer ? 0.43 : 0) +
        (attack ? 0.32 : 0) +
        (m.captured ? Math.min(0.2, worth[m.captured] / 25) : 0)
      return { m, u, lure, offer, plausible, p }
    })
    .filter((t) => t.plausible && !safe.some((l) => l.pv[0] === t.u))
    .sort((a, b) => b.lure - a.lure)
  for (const { m, u, lure, offer, p } of baits.slice(0, tagged || proposals ? 4 : 3)) {
    if (p < 0.021 && !offer && lure < 0.3) continue
    const response = (await search(m.after, budget))[0]
    if (
      !response ||
      reply[0].cp + response.cp < 145 ||
      response.cp < 70 ||
      response.pv[0] === bestBefore.pv[0]
    )
      continue
    const punisher = play(new Chess(m.after), response.pv[0])
    const sequence = !!proposals && combination(played, m, response, punisher)
    if (!punisher.captured && !/[+#]/.test(punisher.san) && !sequence) continue
    if (!offer && !sequence && !pawnTactic(punisher, response)) continue
    const bait = invert(response, u)
    if (
      offer &&
      response.cp >= 120 &&
      (!punisher.captured || punisher.to !== m.to || worth[punisher.captured] + 1 < worth[m.captured!])
    )
      result.offer = bait
    if (!naturalMove && !offer && !proposals) continue
    if (played.san.includes('+') && !offer && !response.mate) continue
    const fresh =
      sequence ||
      hit.has(punisher.to) ||
      offer ||
      (punisher.from === played.to &&
        (punisher.san.includes('+') ||
          targets(punisher).size >= 2 ||
          (punisher.captured && worth[punisher.captured] >= 3)))
    if (
      !fresh ||
      (!offer &&
        punisher.to === m.to &&
        punisher.captured &&
        worth[punisher.captured] < 2 &&
        !punisher.san.includes('+')) ||
      (!offer && punisher.to === m.to && m.captured && worth[m.captured] < worth[m.piece])
    )
      continue
    const fork = !pinned(punisher) && targets(punisher).size >= 2
    const motif: Motif = response.mate ? 'mate' : offer ? 'offer' : fork ? 'fork' : 'line'
    // Harder traps demand precise, quiet moves instead of a check or recapture.
    const quiet = !/[x+#]/.test(play(new Chess(played.after), safe[0].pv[0]).san)
    const cover = proposals?.reduce((a, r) => a + (safe.some((l) => l.pv[0] === r.u) ? r.p : 0), 0)
    const level = clamp(
      1 +
        (cover === undefined ? 0 : (0.45 - cover) * 1.3 + (!punisher.captured && sequence ? 0.45 : 0)) +
        (safe.length === 1 ? 1.05 : safe.length <= 3 ? 0.48 : 0) +
        (quiet ? 0.85 : 0) +
        (!punisher.san.includes('+') ? 0.55 : 0) +
        (p > 0.24 ? 0.56 : 0) +
        (punisher.captured && worth[punisher.captured] < 3 ? 0.52 : 0) +
        (response.mate && response.mate > 1 ? 0.4 : 0),
      1,
      5,
    )
    result.trap = { motif, level: Math.round(level * 10) / 10, bait, defences: safe, confidence: lure }
    break
  }
  return result
}
