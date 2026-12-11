import { notation, opposite, sameMove, square, Pawn, Rook } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { searchPassage } from '../src/core/engine'
import type { Strategy } from '../src/core/engine'
import { apply, create, Envoy, envoySquare, gateControlled, gates, moves, positionFrom, REFILL_ROUNDS, valid } from '../src/core/rules'
import type { State } from '../src/core/rules'

type Counts = Record<string, number>
type Series = keyof typeof plan.series
const ordinaryOpenings = [
  { id: 'initial', prefix: '' },
  { id: 'central-pawns', prefix: 'e2e4 e7e5 d2d4 d7d5' },
  { id: 'knights-develop', prefix: 'g1f3 g8f6 b1c3 b8c6' },
  { id: 'long-wing', prefix: 'd2d4 d7d5 c1f4 c8f5' },
]
const rushOpenings = [
  { id: 'symmetric-king-side', prefix: 'e2e4 e7e5 e1e2 e8e7 e2f3 e7f6' },
  { id: 'symmetric-queen-side', prefix: 'd2d4 d7d5 e1d2 e8d7 d2c3 d7c6' },
  { id: 'white-commits-first', prefix: 'e2e4 d7d5 e1e2 b8c6 e2f3 g8f6' },
  { id: 'black-commits-first', prefix: 'd2d4 e7e5 b1c3 e8e7 g1f3 e7f6' },
]
const pairings = [
  ['balanced', 'balanced'], ['race', 'balanced'], ['guard', 'balanced'], ['race', 'guard'],
] as const satisfies readonly (readonly [Strategy, Strategy])[]
export const plan = {
  series: {
    ordinary: { pairs: 48, nodes: 192, openings: ordinaryOpenings },
    deeper: { pairs: 24, nodes: 768, openings: ordinaryOpenings },
    earlyRace: { pairs: 24, nodes: 192, openings: rushOpenings },
    deeperRace: { pairs: 12, nodes: 768, openings: rushOpenings },
  },
  seed: 259157,
  maxDepth: 4,
  limit: 220,
  continuationLimit: 440,
}

function add(row: Counts, key: string, count = 1) {
  row[key] = (row[key] ?? 0) + count
}

function turn(state: State, move: Move): State {
  const next = apply(state, { kind: 'move', move }, state.position.turn)
  if (next === state) throw Error('Rejected move ' + notation(move) + ' at ply ' + state.ply)
  return next
}

export function describeStart(series: Series, pair: number) {
  const openings = plan.series[series].openings
  const opening = openings[pair % openings.length]
  return { ...opening, series, pair, strategies: pairings[Math.floor(pair / openings.length) % pairings.length] }
}

function start(prefix: string) {
  let state = create()
  for (const leg of prefix.split(' ').filter(Boolean)) {
    state = turn(state, { from: square(leg.slice(0, 2)), to: square(leg.slice(2, 4)) })
  }
  return state
}

function choose(state: State, strategy: Strategy, nodes: number, seed: number) {
  return searchPassage(state, { maxDepth: plan.maxDepth, maxNodes: nodes, maxTimeMs: 1_000, temperature: 29 },
    seed, strategy, { now: () => 0 })
}
const exit = (state: State, side: Side) => {
  const at = envoySquare(state.position, side)
  return gates[side].includes(at) ? at : null
}

function decision(state: State, series: Series, pair: number, leg: number, strategies: readonly Strategy[]) {
  const identity = state.position.turn === 'white' ? leg : 1 - leg
  const seed = plan.seed + pair * 53 + identity * 17 + Math.floor(state.ply / 2) * 461
  const { action, diagnostics } = choose(state, strategies[identity], plan.series[series].nodes, seed)
  if (!action) throw Error('Search returned no action in a live position')
  return { move: action, depth: diagnostics.depth, nodes: diagnostics.nodes }
}

function playPosition(series: Series, pair: number, leg: number, limit: number, prefixTape: ReturnType<typeof decision>[] = []) {
  const { id, prefix, strategies } = describeStart(series, pair)
  const whitePolicy = strategies[leg]
  const blackPolicy = strategies[1 - leg]
  const initial = start(prefix)
  const tape = [...prefixTape]
  let state = initial
  for (const event of prefixTape) state = turn(state, event.move)
  while (!state.end && state.ply < limit) {
    const event = decision(state, series, pair, leg, strategies)
    tape.push(event)
    state = turn(state, event.move)
  }

  let replay = structuredClone(initial)
  let nodes = 0
  const depths: Counts = {}, counts: Counts = {}
  for (const { move, depth, nodes: searched } of tape) {
    if (!moves(replay).some(candidate => sameMove(candidate, move))) throw Error('Illegal recorded action')
    const actor = replay.position.turn
    const opponent = opposite(actor)
    const previousExit = exit(replay, opponent)
    const next = turn(replay, move)
    const entry = next.history.at(-1)!
    add(depths, String(depth))
    nodes += searched
    if (entry.pass) {
      add(counts, 'passes.' + actor)
      if (entry.refill) add(counts, 'passBeforeRefill.' + actor)
    }
    if (entry.refill) add(counts, 'refills')
    if (exit(replay, actor) === null && exit(next, actor) !== null) add(counts, 'arrivals.' + actor)
    if (previousExit !== null && gateControlled(next.position, previousExit, actor)) add(counts, 'coveredAtAdjudication.' + opponent)
    if (entry.captured) add(counts, 'captures')
    replay = next
  }
  if (JSON.stringify(replay) !== JSON.stringify(state) || !valid(replay)) throw Error('Replay diverged')
  const outcome = state.end?.winner ?? (state.end ? 'draw' : 'limit')
  return {
    series, pair, leg, outcome, reason: state.end?.reason ?? 'limit', whitePolicy, blackPolicy, opening: id,
    prefix, plies: state.ply, nodes, depths, counts, tape, replayed: true,
    lastPosition: {
      quiet: state.position.quiet,
      pieces: state.position.board.filter(Boolean).length,
      coveredExits: (['white', 'black'] as const).filter(side => {
        const at = exit(state, side)
        return at !== null && gateControlled(state.position, at, opposite(side))
      }),
    },
  }
}

export function playGame(series: Series, pair: number, leg: number) {
  return playPosition(series, pair, leg, plan.limit)
}

export function extendStop(game: ReturnType<typeof playGame>) {
  return playPosition(game.series, game.pair, game.leg, plan.continuationLimit, game.tape)
}

export function pairedControls() {
  const white = positionFrom({ g6: Envoy, e8: -Envoy, g7: -Pawn, h6: -Rook })
  const reflected = {
    ...white, board: white.board.map((_, at) => -white.board[at ^ 56]), turn: 'black' as const,
  }
  return [white, reflected].map(position => {
    const actor = position.turn
    const ply = 2 * REFILL_ROUNDS - (actor === 'white' ? 2 : 1)
    const both = create(position, { ply })
    const from = envoySquare(position, actor)
    const target = actor === 'white' ? square('g8') : square('g1')
    const jump = { from, to: target }
    const zero = create(position, { ply, passes: { ...both.passes, [actor]: 0 } })
    if (moves(zero).some(move => sameMove(move, jump))) throw Error('Jump has access to a future pass')
    const arrived = turn(both, jump)
    if (arrived.end) throw Error('Exit won before the reply')
    const replies = moves(arrived)
    const denials = replies.filter(reply => turn(arrived, reply).end?.winner !== actor).map(notation)
    if (!denials.length || denials.length === replies.length) throw Error('Expected both denial and loss')
    return {
      actor, ply, arrival: notation(jump), remaining: arrived.passes, zeroStockLegal: false,
      replies: replies.length, denials, losingReplies: replies.length - denials.length,
    }
  })
}

type Game = ReturnType<typeof playGame>
export function variantReport(games: Game[]) {
  const openings: Record<string, Counts> = {}
  const strategies: Record<string, Counts> = {}
  const series: Record<string, Counts> = {}
  for (const game of games) {
    add(openings[game.series + '/' + game.opening] ??= {}, game.outcome)
    add(strategies[game.series + '/' + game.whitePolicy + ':' + game.blackPolicy] ??= {}, game.outcome)
    const row = series[game.series] ??= {}
    if (game.counts['passes.white'] || game.counts['passes.black']) add(row, 'gamesWithPass')
    if (game.counts.refills) add(row, 'gamesWithRefill')
    if (game.outcome !== 'limit' && game.plies < 2 * REFILL_ROUNDS) add(row, 'finishedBeforeRefill')
    if (game.reason === 'gate' && game.plies <= 24) add(row, 'gateByTurn12')
  }
  const plies = Object.fromEntries(Object.keys(plan.series).map(series => {
    const completed = games.filter(game => game.series === series && game.outcome !== 'limit').map(game => game.plies).sort((a, b) => a - b)
    return [series, completed.length ? {
      min: completed[0], median: completed[Math.floor(completed.length / 2)], max: completed.at(-1),
    } : null]
  }))
  return { openings, strategies, series, plies }
}
