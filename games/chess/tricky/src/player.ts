import { Chess } from 'chess.js'
import { code, play, type State } from './core.ts'
import { predict, fresh, type Memory } from './habits.ts'
import {
  chance,
  clamp,
  inspect,
  invert,
  natural,
  pinned,
  soundDefence,
  targets,
  type Motif,
  type Trap,
} from './tactics.ts'
import type { Line, Search } from './engine.ts'

export { fresh, type Memory } from './habits.ts'
export const target = (elo: number, p: Memory, m?: Motif) =>
  clamp(2.42 + (elo - 1200) / 1200 + p.skill + (m ? p.local[m] : 0), 1, 5)
export function learn(p: Memory, t: Trap, ok: boolean, elo: number): Memory {
  const expect = 1 / (1 + Math.exp((t.level - target(elo, p, t.motif)) * 0.88))
  const delta = (+ok - expect) * (p.n < 2 ? 0.13 : 0.31)
  return {
    ...p,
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
// The same search tree can be replayed against different memories without giving
// either player extra nodes. These forecasts never go to storage or the review.
export type Plan = { reply: string; move: string }
export type Option = {
  plan?: Plan & { trap: Trap }
  line: Line
  trap?: Trap
  challenge?: number
  replies?: { u: string; mass: number; traits: number[]; safe: boolean; bite: boolean; setup?: boolean }[]
}
const riskLimit = (strength: number) => Math.round(68 - 42 * strength)
function outlook(o: Option, p: Memory) {
  let z = 0,
    escape = 0,
    bite = 0,
    setup = 0
  for (const r of o.replies ?? []) {
    const tilt = r.traits.reduce((sum, t, i) => sum + t * (p.style?.bias?.[i] || 0), 0)
    const mass = r.mass * Math.exp(clamp(tilt, -2.4, 2.4))
    z += mass
    if (r.safe) escape += mass
    if (r.bite) bite += mass
    if (r.setup) setup += mass
  }
  return z ? { escape: escape / z, bite: bite / z, setup: setup / z } : { escape: 0.5, bite: 0, setup: 0 }
}
export function pick(options: Option[], elo: number, p: Memory, random: number) {
  const leading = options[0],
    best = leading.line
  const strength = clamp((elo - 400) / 2000, 0, 1)
  if (best.mate !== undefined || best.cp > 260 || best.cp < -345 || options.length < 2) return leading
  const loss = (l: Line) => Math.max(0, best.cp - l.cp)
  const safe = options.filter(
    (o) =>
      o.line.mate === undefined &&
      loss(o.line) <= riskLimit(strength) &&
      chance(best.cp) - chance(o.line.cp) < 0.075,
  )
  // Prefer a line the player is likely to enter. Compare the personal
  // forecast with the same position under the general reply model.
  const goal = target(elo, p)
  const ranked = safe.map((o) => {
    const f = outlook(o, p)
    const usual = p.style?.seen ? outlook(o, fresh()) : f
    const styleCost = 5 * (f.escape - usual.escape)
    const price = loss(o.line) / (42 - 24 * strength)
    const t = o.trap ?? o.plan?.trap
    if (t && o.line.cp >= -140) {
      const difficulty = Math.min(5, t.level + (o.plan ? 0.65 : 0))
      const mismatch = Math.abs(difficulty - target(elo, p, t.motif))
      const appeal = o.plan ? f.setup : f.bite
      const lift = appeal - (o.plan ? usual.setup : usual.bite)
      const cost =
        0.57 * price +
        1.25 * mismatch -
        0.17 * t.confidence -
        2 * appeal -
        4 * lift +
        0.4 * styleCost +
        (o.plan ? 0.77 : 0)
      return { o, cost, tactical: true }
    }
    // A hard choice between defences is not a verified trap.
    const difficulty = o.challenge ?? 2.5
    const cost = price + styleCost + Math.abs(goal - difficulty) * (0.8 + 0.65 * Math.abs(p.skill))
    return { o, cost, tactical: false }
  })
  const tactical = ranked.filter((v) => v.tactical)
  if (tactical.length) return tactical.sort((a, b) => a.cost - b.cost)[0].o
  ranked.sort((a, b) => a.cost - b.cost)
  const weights = ranked.map(({ cost }) => Math.exp(-cost / (0.18 + 0.65 * (1 - strength) ** 2)))
  let x = random * weights.reduce((a, b) => a + b, 0)
  return ranked.find((_, i) => (x -= weights[i]) <= 0)?.o ?? leading
}
export async function candidates(search: Search, s: State, elo: number): Promise<Option[]> {
  const fen = s.position.fen,
    prev = s.moves.at(-1) || ''
  const strength = clamp((elo - 400) / 2000, 0, 1)
  const lines = await search(fen, Math.round(32000 + 108000 * strength ** 2), 8)
  if (!lines.length) throw Error('no move')
  const best = lines[0]
  if (best.mate !== undefined) return [{ line: best }]
  if (best.cp > 260 || best.cp < -345) {
    const decisive = (await search(fen, Math.round(100000 + 120000 * strength)))[0]
    return [{ line: decisive ?? best }]
  }
  const b = new Chess(fen)
  const moves = b
    .moves({ verbose: true })
    .map((m) => {
      const u = code(m),
        known = lines.find((l) => l.pv[0] === u)
      const count = targets(m).size
      const offered = b.isAttacked(m.to, m.color === 'w' ? 'b' : 'w')
      return {
        m,
        u,
        known,
        key:
          (pinned(m, false) ? 4 : 0) +
          Math.min(3, count) +
          (offered ? 0.55 : 0) +
          (natural(m, prev) && !m.san.includes('+') ? 0.5 : 0),
      }
    })
    .filter(({ known, key }) =>
      known ? known.mate === undefined && best.cp - known.cp <= riskLimit(strength) + 35 : key > 1,
    )
    .sort((a, b) => Number(!!b.known) - Number(!!a.known) || b.key - a.key)
  const out: Option[] = []
  const setups: { o: Option; fen: string; reply: string; weight: number }[] = []
  for (const { m, u, known } of moves.slice(0, 12)) {
    const reply = await search(m.after, Math.round(12500 + 15000 * strength), 5)
    if (!reply.length) {
      if (known) out.push({ line: known })
      continue
    }
    if (reply[0].mate !== undefined) {
      if (reply[0].mate < 0) out.push({ line: invert(reply[0], u) })
      continue
    }
    const reversal = -reply[0].cp
    // Two independent searches. An optimistic root line cannot hide a refutation.
    const score = known ? Math.round(0.36 * known.cp + 0.64 * reversal) : Math.min(best.cp, reversal)
    if (reversal < best.cp - 120 || (!known && reversal < best.cp - riskLimit(strength))) continue
    const line = { ...invert(reply[0], u), cp: score }
    const thoughts = predict(m.after, u, elo)
    const { trap } = await inspect(search, m, reply, elo, prev, best, 20000, false, thoughts)
    if (!known && !trap) continue
    const solid = reply.filter((l) => reply[0].cp - l.cp <= 60)
    const replies: NonNullable<Option['replies']> = thoughts.map((r) => ({
      u: r.u,
      mass: r.p,
      traits: r.traits,
      safe: solid.some((l) => l.pv[0] === r.u),
      bite: trap?.bait.pv[0] === r.u,
    }))
    const cover = replies.reduce((sum, r) => sum + (r.safe ? r.mass : 0), 0)
    const quiet = !/[x+#]/.test(thoughts.find((r) => r.u === reply[0].pv[0])?.m.san || '')
    const challenge = clamp(1.2 + (1 - cover) * 2.1 + (5 - solid.length) * 0.2 + (quiet ? 0.65 : 0), 1, 5)
    const o: Option = { line, trap, challenge, replies }
    out.push(o)
    if (!trap && score > -130 && best.cp - score < 75) {
      for (const idea of thoughts.filter((r) => r.p >= 0.065).slice(0, 4)) {
        const defense = solid.find((l) => l.pv[0] === idea.u)
        if (!defense?.pv[1] || defense.mate) continue
        const next = play(new Chess(idea.m.after), defense.pv[1])
        const key = (targets(next).size ? 1 : 0) + (pinned(next, false) ? 1 : 0)
        if (!key || next.san.includes('#')) continue
        setups.push({ o, fen: idea.m.after, reply: idea.u, weight: idea.p + 0.11 * key + 0.001 * score })
      }
    }
  }
  if (!out.length) return [{ line: best }]
  // Look one decision further: the predicted reply must itself be sound.
  // If it happens, re-check the intended move against the live position.
  let probes = 0
  for (const entry of setups.sort((a, b) => b.weight - a.weight)) {
    if (entry.o.plan) continue
    if (++probes > 4) break
    const root = await search(entry.fen, 15500, 3)
    if (!root.length || root[0].mate || Math.abs(root[0].cp) > 250) continue
    for (const option of root.filter((l) => !l.mate && root[0].cp - l.cp < 48).slice(0, 2)) {
      const attack = play(new Chess(entry.fen), option.pv[0])
      if (!targets(attack).size || attack.san.includes('#')) continue
      const answer = await search(attack.after, 14000, 5)
      if (!answer[0] || answer[0].mate || root[0].cp + answer[0].cp > 60 || answer[0].cp > 110) continue
      const { trap } = await inspect(
        search,
        attack,
        answer,
        elo,
        entry.reply,
        root[0],
        18500,
        false,
        predict(attack.after, code(attack), elo),
      )
      if (!trap) continue
      entry.o.plan = { reply: entry.reply, move: code(attack), trap }
      const anticipated = entry.o.replies?.find((r) => r.u === entry.reply)
      if (anticipated) anticipated.setup = true
      break
    }
  }
  return out.sort((a, b) => b.line.cp - a.line.cp)
}
// A second, single-line search gets the last word. Even a very likely
// mistake cannot compensate for a tactic that fails against best play.
export async function verifyChoice(
  search: Search,
  fen: string,
  pool: Option[],
  selected: Option,
  elo: number,
): Promise<Option> {
  if (pool[0].line.mate !== undefined || (pool.length === 1 && !selected.replies)) return selected
  const strength = clamp((elo - 400) / 2000, 0, 1)
  const budget = Math.round(44000 + 88000 * strength)
  const best = (await search(fen, budget))[0]
  if (!best || best.pv[0] === selected.line.pv[0]) return selected
  const fallback = { line: best }
  if (best.mate !== undefined) return fallback
  const tested = (await search(fen, budget, 1, [selected.line.pv[0]]))[0]
  if (!tested || tested.cp < best.cp - riskLimit(strength) || chance(best.cp) - chance(tested.cp) > 0.065)
    return fallback
  return selected
}
export function decide(
  pool: Option[],
  elo: number,
  p: Memory,
  random: number,
  last?: string,
  previous?: Trap,
  planned?: Plan,
) {
  const forced =
    pool[0].line.mate === undefined &&
    previous?.bait.pv[0] === last &&
    previous &&
    pool.find((o) => o.line.pv[0] === previous.bait.pv[1] && pool[0].line.cp - o.line.cp < 25)
  const ready =
    planned &&
    planned.reply === last &&
    pool[0].line.mate === undefined &&
    pool.find((o) => o.trap && o.line.pv[0] === planned.move && pool[0].line.cp - o.line.cp < 36)
  return forced || ready || pick(pool, elo, p, random)
}

export async function choose(
  search: Search,
  s: State,
  elo: number,
  p: Memory,
  random: number,
  previous?: Trap,
  planned?: Plan,
) {
  const pool = await candidates(search, s, elo)
  const preferred = decide(pool, elo, p, random, s.moves.at(-1), previous, planned)
  const selected = await verifyChoice(search, s.position.fen, pool, preferred, elo)
  const m = play(new Chess(s.position.fen), selected.line.pv[0])
  const plan = selected.plan && { reply: selected.plan.reply, move: selected.plan.move }
  return { uci: code(m), trap: selected.trap, plan }
}
