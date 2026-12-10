import { searchGame } from '@chess-2/engine-sdk'
import type { GameAdapter, SearchBudget, SearchDiagnostics, SearchOptions } from '@chess-2/engine-sdk'
import { Bishop, file, King, Knight, opposite, Pawn, Queen, rank, Rook, sign } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { actions, actor, advance, agentSquare, attacks, capture, key, margin, positionKey, recruitable, recruiting } from './rules'
import type { Action, Game, State, View } from './types'

const material = [0, 100, 318, 331, 505, 920, 0]
export const engineVersion = 'chess-match-search-1'
export const presetVersion = 'chess-match-levels-1'
export const presets = [
  [600, 1, 125, 100, 130], [750, 2, 200, 150, 100], [900, 2, 330, 210, 77],
  [1050, 3, 520, 285, 60], [1200, 3, 825, 380, 44], [1350, 3, 1350, 500, 33],
  [1500, 4, 2200, 680, 22], [1650, 4, 3600, 880, 14], [1800, 5, 5500, 1120, 7],
  [1950, 5, 8500, 1480, 0],
].map(([elo, maxDepth, maxNodes, maxTimeMs, temperature], index) =>
  ({ id: index + 1, elo, maxDepth, maxNodes, maxTimeMs, temperature }))

function positionValue(s: State, perspective: Side) {
  const pos = s.position, data = s.special
  let value = 0
  for (let at = 0; at < 64; at++) {
    const piece = pos.board[at]
    if (!piece) continue
    const direction = Math.sign(piece), kind = Math.abs(piece)
    const x = file(at), y = rank(at), advanceRank = direction > 0 ? y : 7 - y
    const center = 7 - Math.abs(3.5 - x) - Math.abs(3.5 - y)
    let worth = material[kind]
    if (kind === Pawn) worth += advanceRank * 3 + advanceRank ** 2 + center * 2
    if (kind === Knight || kind === Bishop) worth += center * 7 + (advanceRank ? 12 : 0)
    if (kind === Rook) worth += advanceRank * 2
    if (kind === King && advanceRank < 2 && (x < 3 || x > 5)) worth += 25
    if (data.game === 'seam' && data.row === y && (kind === Queen || kind === Rook)) {
      const enemy = pos.board.indexOf(-direction * King)
      worth += 12 + (rank(enemy) === y ? 18 : 0)
    }
    value += direction * worth
  }
  if (data.game === 'market') {
    value += 88 * margin(data, 'white')
    if (data.lead) value += sign(data.lead) * 475
  }
  if (data.game === 'impostor') {
    for (const side of ['white', 'black'] as const) {
      const at = agentSquare(data, side)
      if (at >= 0) value += sign(side) * (120 + (side === pos.turn ? 12 : 0))
    }
  }
  return value * sign(perspective)
}

function priority(s: State, a: Action) {
  if (a.kind === 'recruit') return 0
  const p = s.position
  const victim = Math.abs(capture(p, a)), mover = Math.abs(p.board[a.from])
  const gain = s.special.game === 'market' && victim ? 68 * s.special.prices[victim] : 0
  let score = material[victim] + gain + (a.promotion ? material[a.promotion] : 0)
  if (a.kind === 'reveal') score += material[mover] * 1.5
  if (attacks(p, s.special, a.to, opposite(p.turn))) score -= material[mover] * 0.8
  if (s.special.game === 'seam' && rank(a.from) === s.special.row && rank(a.to) === s.special.row &&
    Math.abs(file(a.from) - file(a.to)) > 3) score += 12
  const center = (at: number) => 7 - Math.abs(file(at) - 3.5) - Math.abs(rank(at) - 3.5)
  return score + (center(a.to) - center(a.from)) * (mover === King ? -6 : 5)
}

function adapter(game: Game): GameAdapter<State, Action, Side> {
  return {
    id: game, version: engineVersion, information: 'perfect', player: actor, legalActions: actions,
    outcomes: () => [{ chance: undefined, weight: 1 }],
    apply: (s, a) => advance(s, a, false), terminal: s => s.result,
    turnsElapsed: () => 1, canEvaluate: () => true, actionKey: key, evaluate: positionValue,
    orderActions: (s, options) => options.map(action => ({ action, priority: priority(s, action) })),
    cacheIdentity: s => ({ position: positionKey(s.position, s.special) + '/' + s.position.quiet, history: s.repetitions }),
  }
}

/** Rebuild the reversible segment using only public moves and a hypothesised recruit. */
function hypothetical(view: View, guess: number | null): State {
  let data = view.special
  let pos = view.position
  if (data.game !== 'impostor') return { ...view, repetitions: view.publicCounts ?? {} }
  const unseen = opposite(actor(view))
  if (guess !== null) data = { ...data, picks: { ...data.picks, [unseen]: guess } }
  const current = data
  const counts: Record<string, number> = {}
  const count = () => { const k = positionKey(pos, data); counts[k] = (counts[k] ?? 0) + 1 }
  count()
  for (let i = view.history.length - 1; i >= 0; i--) {
    const entry = view.history[i]
    if (entry.irreversible) break
    const { from, to } = entry.move, board = pos.board.slice()
    board[from] = board[to]; board[to] = 0
    pos = { ...pos, board, ep: entry.previousEp, turn: entry.side, quiet: Math.max(0, pos.quiet - 1) }
    data = { ...data, officers: data.officers.map(at => at === to ? from : at) }
    count()
  }
  return { ...view, special: current, repetitions: counts }
}

export function choose(view: View, level: number, options: SearchOptions = {}) {
  const profile = presets[level - 1]
  if (!profile) throw Error('bad level')
  const random = options.random ?? Math.random
  const simple = (command: Action | null) => ({ command, diagnostics: { depth: 0, nodes: 0, elapsedMs: 0,
    score: null, stopReason: 'no-legal-move' } as SearchDiagnostics })
  if (view.result) return simple(null)
  if (recruiting(view)) {
    const choices = actions(view)
    return simple(choices[Math.floor(random() * choices.length)])
  }
  const s = view.special, other = opposite(actor(view))
  const guesses: (number | null)[] = [null]
  if (s.game === 'impostor' && !s.revealed[other]) {
    const options = recruitable(other)
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[options[i], options[j]] = [options[j], options[i]]
    }
    guesses.splice(0, 1, ...options.slice(0, level < 5 ? 1 : level < 8 ? 2 : 4))
  }
  const budget: SearchBudget = { ...profile,
    maxNodes: Math.max(1, Math.floor((options.nodeLimit ?? profile.maxNodes) / guesses.length)),
    maxTimeMs: Math.max(1, (options.timeLimitMs ?? profile.maxTimeMs) / guesses.length),
  }
  const search = adapter(s.game)
  const votes = new Map<string, { action: Action; count: number; score: number }>()
  let stats: SearchDiagnostics | undefined
  for (const guess of guesses) {
    const result = searchGame(search, hypothetical(view, guess), budget,
      { ...options, nodeLimit: budget.maxNodes, timeLimitMs: budget.maxTimeMs, random })
    const d = result.diagnostics
    stats = stats ? { ...stats, depth: Math.min(stats.depth, d.depth), nodes: stats.nodes + d.nodes, elapsedMs: stats.elapsedMs + d.elapsedMs } : d
    if (result.action) {
      const id = key(result.action), vote = votes.get(id) ?? { action: result.action, count: 0, score: 0 }
      vote.count++; vote.score += d.score ?? 0
      votes.set(id, vote)
    }
  }
  const winner = [...votes.values()].sort((a, b) => b.count - a.count || b.score - a.score)[0]
  return { command: winner?.action ?? null, diagnostics: stats! }
}
