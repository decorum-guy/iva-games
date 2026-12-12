import { Queen, Rook, notation, square } from '@chess-2/engine-sdk/geometry'
import { searchPassage } from '../src/core/engine'
import type { Strategy } from '../src/core/engine'
import { Envoy, REFILL_ROUNDS, apply, create, moveCost, moves, positionFrom, valid } from '../src/core/rules'
import type { BasePermitCost, MatchRules, PassageMove, State } from '../src/core/rules'

const openings = [
  { id: 'initial', prefix: '' },
  { id: 'centre', prefix: 'e2e4 e7e5 d2d4 d7d5' },
  { id: 'development', prefix: 'g1f3 g8f6 b1c3 b8c6' },
  { id: 'bishop-wing', prefix: 'd2d4 d7d5 c1f4 c8f5' },
  { id: 'both-envoys-kingside', prefix: 'e2e4 e7e5 e1e2 e8e7 e2f3 e7f6' },
  { id: 'both-envoys-queenside', prefix: 'd2d4 d7d5 e1d2 e8d7 d2c3 d7c6' },
  { id: 'white-envoy-first', prefix: 'e2e4 d7d5 e1e2 b8c6 e2f3 g8f6' },
  { id: 'black-envoy-first', prefix: 'd2d4 e7e5 b1c3 e8e7 g1f3 e7f6' },
]
const policies = [
  ['balanced', 'balanced'], ['race', 'balanced'], ['guard', 'balanced'], ['race', 'guard'],
] as const satisfies readonly (readonly [Strategy, Strategy])[]
const rulesets = {
  original: { queens: false, deportationAfter: null },
  queens: { queens: true, deportationAfter: null },
  deportation: { queens: false, deportationAfter: 40 },
  both: { queens: true, deportationAfter: 40 },
} as const satisfies Record<string, MatchRules>

const confirmation = process.env.DIPLOMAT_STUDY === 'confirm'
const permitConfirmation = process.env.DIPLOMAT_STUDY === 'permit-confirm'
const permitStudy = process.env.DIPLOMAT_STUDY === 'permits' || permitConfirmation
const freshOpenings = [
  { id: 'flank', prefix: 'b2b4 g7g5' },
  { id: 'two-fianchettos', prefix: 'g2g3 b7b6 f1g2 c8b7' },
  { id: 'c-pawns', prefix: 'c2c4 c7c5 g1f3 b8c6' },
  { id: 'knights-and-pawns', prefix: 'g1f3 b8c6 d2d4 d7d5' },
  { id: 'opposite-routes', prefix: 'e2e4 d7d5 e1e2 e8d7 e2f3 d7c6' },
  { id: 'both-envoys-centre', prefix: 'e2e3 e7e6 e1e2 e8e7 e2d3 e7d6' },
  { id: 'open-c-files', prefix: 'c2c3 c7c6 d2d4 d7d5' },
  { id: 'advance-and-block', prefix: 'e2e4 e7e5 e1e2 f8c5' },
]
const symmetricOpenings = [
  { id: 'initial', prefix: '' },
  { id: 'open-centre', prefix: 'e2e4 e7e5' },
  { id: 'queenside-development', prefix: 'd2d4 d7d5 g1f3 g8f6' },
  { id: 'queenside-flanks', prefix: 'b2b4 b7b5' },
  { id: 'kingside-fianchettos', prefix: 'g2g3 g7g6 f1g2 f8g7' },
  { id: 'paired-queenside-envoys', prefix: 'd2d3 d7d6 e1d2 e8d7 d2c3 d7c6' },
  { id: 'paired-central-envoys', prefix: 'e2e3 e7e6 e1e2 e8e7 e2d3 e7d6' },
  { id: 'paired-bishops', prefix: 'e2e4 e7e5 f1c4 f8c5 g1f3 g8f6' },
]
const permitCosts = [undefined, 3, 4] as const
type Series = { pairs: number; nodes: number; rules: MatchRules; permitCost?: BasePermitCost }
const series: Record<string, Series> = Object.fromEntries(permitStudy
  ? permitCosts.flatMap(permitCost => (permitConfirmation ? [2048] : [576, 1536]).map(nodes =>
    [(permitCost ? 'permit-' + permitCost : 'no-permit') + '-' + nodes,
      { pairs: 24, nodes, rules: rulesets.both, permitCost }] as const))
  : Object.entries(rulesets).filter(([, rules]) => !confirmation || rules.deportationAfter !== null)
    .flatMap(([variant, rules]) => (confirmation ? [1536] : [384, 960]).map(nodes =>
      [variant + '-' + nodes, { pairs: confirmation ? 24 : 16, nodes, rules }] as const)))
export const plan = {
  series, seed: permitConfirmation ? 874361 : permitStudy ? 610669 : confirmation ? 810871 : 522027,
  limit: 400, maxDepth: 5, openings: permitConfirmation ? symmetricOpenings : confirmation ? freshOpenings : openings, policies,
}

function step(from: string, to: string): PassageMove { return { from: square(from), to: square(to) } }
function commit(state: State, move: PassageMove) {
  const next = apply(state, { kind: 'move', move }, state.position.turn)
  if (next === state) throw Error('Rejected ' + notation(move) + ' at ply ' + state.ply)
  const refill = Number(next.ply % (2 * REFILL_ROUNDS) === 0)
  for (const side of ['white', 'black'] as const) {
    const spent = side === state.position.turn ? moveCost(state, move) : 0
    if (next.passes[side] !== state.passes[side] - spent + refill) throw Error('Supply mismatch')
  }
  return next
}

export function describeStart(series: string, pair: number) {
  const setup = plan.series[series]
  const pool = permitStudy && setup.nodes === 1536 ? freshOpenings : plan.openings
  const opening = pool[pair % pool.length]
  const strategies = policies[(pair + Math.floor(pair / pool.length)) % policies.length]
  return { ...opening, series, pair, strategies, ...setup }
}

function open(prefix: string, rules: MatchRules, permitCost?: BasePermitCost) {
  let state = create(undefined, { rules, permitCost })
  for (const text of prefix.split(' ').filter(Boolean)) state = commit(state, step(text.slice(0, 2), text.slice(2)))
  return state
}

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right)

export function playGame(series: string, pair: number, leg: 0 | 1) {
  const { id, prefix, strategies, nodes, rules, permitCost } = describeStart(series, pair)
  const initial = open(prefix, rules, permitCost)
  if (permitConfirmation && initial.position.board.some((piece, at, board) => piece !== -board[at ^ 56])) {
    throw Error('Expected a symmetric opening: ' + id)
  }
  let state = initial
  let work = 0
  const tape: PassageMove[] = []
  const depths: Record<string, number> = {}
  while (!state.end && state.ply < plan.limit) {
    const identity = state.position.turn === 'white' ? leg : 1 - leg
    const seed = plan.seed + pair * 83 + identity * 31 + Math.floor(state.ply / 2) * 461
    const { action, diagnostics } = searchPassage(state, {
      maxDepth: plan.maxDepth, maxNodes: nodes, maxTimeMs: 1_000, temperature: 29,
    }, seed, strategies[identity], { now: () => 0 })
    if (!action) throw Error('Expected a move at ply ' + state.ply)
    depths[diagnostics.depth] = (depths[diagnostics.depth] ?? 0) + 1
    work += diagnostics.nodes
    tape.push(action)
    state = commit(state, action)
  }

  let replay = initial
  let early = !permitStudy && rules.deportationAfter === 40 ? open(prefix, { ...rules, deportationAfter: 20 }) : null
  const counts = { gamesWithDeportation: 0, deportations: 0, deportationOpportunities: 0, queenCaptures: 0,
    earlyFinishes: Number(state.end !== null && state.ply <= 40), permits: 0, permitJumps: 0, permitOpportunities: 0 }
  for (const move of tape) {
    const legal = moves(replay)
    if (legal.some(action => action.deportation)) counts.deportationOpportunities++
    if (legal.some(action => action.priorityEntry)) counts.permitOpportunities++
    if (early && !same(legal, moves(early))) throw Error('Unlock timings yielded different legal moves')
    replay = commit(replay, move)
    if (early) early = commit(early, move)
    if (move.deportation) counts.deportations++
    if (move.priorityEntry) {
      counts.permits++
      if (replay.history.at(-1)?.pass) counts.permitJumps++
    }
    if (Math.abs(replay.history.at(-1)!.captured) === Queen) counts.queenCaptures++
  }
  if (counts.deportations) counts.gamesWithDeportation++
  if (!same(replay, state) || !valid(replay) || (early && (!valid(early) || !same(early.end, state.end)))) {
    throw Error('Replay diverged')
  }
  return { opening: id, series, pair, leg, whitePolicy: strategies[leg], blackPolicy: strategies[1 - leg],
    outcome: state.end?.winner ?? (state.end ? 'draw' : 'limit'), reason: state.end?.reason ?? 'limit',
    plies: state.ply, nodes: work, depths, counts, tape, replayed: true, comparedUnlocks: early !== null }
}

export function pairedControls() {
  if (permitStudy) return permitCosts.flatMap(price => {
    if (!price) return []
    return [false, true].flatMap(twoGuards => [false, true].map(black => {
      const position = positionFrom({ g7: Envoy, a8: -Envoy, h6: -Rook, ...(twoGuards ? { d8: -Queen } : {}) })
      const mirrored = black
        ? { ...position, board: position.board.map((_, at) => -position.board[at ^ 56]), turn: 'black' as const } : position
      const ply = (price - 1) * 2 * REFILL_ROUNDS + Number(black)
      const opening = create(mirrored, { ply, permitCost: price, passes: { white: price, black: price } })
      const entry = { ...step(black ? 'g2' : 'g7', black ? 'g1' : 'g8'), priorityEntry: true as const }
      const arrived = commit(opening, entry)
      if (arrived.end || arrived.passes[opening.position.turn] !== 0 || !valid(arrived)) throw Error('Bad permit entry')
      const response = commit(arrived, step(black ? 'h3' : 'h6', black ? 'h1' : 'h8'))
      if ((response.end?.reason === 'permit-exit') !== !twoGuards || !valid(response)) throw Error('Bad permit adjudication')
      return { price, actor: opening.position.turn, opposingGuards: twoGuards ? 2 : 1, outcome: response.end?.reason ?? 'continues' }
    }))
  })
  const white = positionFrom({ g7: Envoy, g8: -Rook, a8: -Envoy })
  const black = { ...white, board: white.board.map((_, at) => -white.board[at ^ 56]), turn: 'black' as const }
  return [white, black].map((position, index) => {
    const actor = position.turn
    const deport: PassageMove = { ...step(index ? 'g2' : 'g7', index ? 'g1' : 'g8'), deportation: true }
    const rules = rulesets.both
    const before = create(position, { rules, ply: 78 + index, passes: { white: 4, black: 4 } })
    if (moves(before).some(move => move.deportation)) throw Error('Borrowed the next refill')
    const ready = create(position, { rules, ply: 80 + index, passes: { white: 5, black: 5 } })
    const after = commit(ready, deport)
    if (!valid(after) || after.end || after.passes[actor]) throw Error('Invalid paid arrival')
    const reply = moves(after)[0]
    if (commit(after, reply).end?.winner !== actor) throw Error('The removed guard still covers the exit')
    return { actor, availableAt: ready.ply, target: notation(deport), spent: 5, wonAfterReply: true }
  })
}

export function variantReport(games: ReturnType<typeof playGame>[]) {
  return Object.fromEntries(Object.keys(plan.series).map(series => {
    const selection = games.filter(game => game.series === series)
    const finished = selection.filter(game => game.outcome !== 'limit')
    const lengths = finished.map(game => game.plies).sort((a, b) => a - b)
    const centre = Math.floor(lengths.length / 2)
    const medianPlies = lengths.length % 2 ? lengths[centre] : (lengths[centre - 1] + lengths[centre]) / 2
    const gamesWithOpportunity = selection.filter(game => game.counts.deportationOpportunities > 0).length
    const equivalentTimings = selection.filter(game => game.comparedUnlocks).length
    const gamesWithPermitOption = selection.filter(game => game.counts.permitOpportunities > 0).length
    const gamesWithPermit = selection.filter(game => game.counts.permits > 0).length
    return [series, { medianPlies, gamesWithOpportunity, equivalentTimings, gamesWithPermitOption, gamesWithPermit }]
  }))
}
