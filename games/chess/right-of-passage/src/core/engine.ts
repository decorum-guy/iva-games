import { searchGame } from '@chess-2/engine-sdk'
import type { GameAdapter, SearchBudget, SearchOptions } from '@chess-2/engine-sdk'
import { Pawn, file, notation, opposite, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Envoy, VERSION, advance, envoySquare, gateControlled, gates, moves, positionKey, usedPass } from './rules'
import type { Command, State } from './rules'

const material = [0, 100, 300, 310, 480, 0, 0]
const strategies = {
  balanced: { ownRoute: 1, opponentRoute: 1, material: 1 },
  race: { ownRoute: 2.2, opponentRoute: .72, material: .62 },
  guard: { ownRoute: .72, opponentRoute: 2.2, material: 1.04 },
}
export type Strategy = keyof typeof strategies
const distance = (from: number, to: number) =>
  Math.max(Math.abs(file(from) - file(to)), Math.abs(rank(from) - rank(to)))

function routeScore(state: State, side: Side) {
  const { position } = state
  const from = envoySquare(position, side)
  return Math.max(...gates[side].map(to => {
    const controlled = gateControlled(position, to, opposite(side))
    if (from === to) return controlled ? 480 : 8_000
    const steps = distance(from, to)
    const blocked = position.board[to] !== 0
    return (7 - steps) * 70 - (blocked ? 85 : 0) - (controlled ? 60 : 0)
  }))
}

export function evaluatePassage(
  state: State, side: Side, strategy: Strategy, scoreRoute = routeScore,
) {
  const weights = strategies[strategy]
  let score = 0
  for (const [at, piece] of state.position.board.entries()) {
    if (!piece || Math.abs(piece) === Envoy) continue
    const advance = piece > 0 ? rank(at) : 7 - rank(at)
    score += Math.sign(piece) * (material[Math.abs(piece)] + (Math.abs(piece) === Pawn ? 7 * advance : 0))
  }
  score += 40 * (Math.min(state.passes.white, 3) - Math.min(state.passes.black, 3))
  return sign(side) * score * weights.material +
    weights.ownRoute * scoreRoute(state, side) - weights.opponentRoute * scoreRoute(state, opposite(side))
}

export function passageMovePriority(state: State, action: Move, exits = gates[state.position.turn]) {
  const { board } = state.position
  const envoy = Math.abs(board[action.from]) === Envoy
  const approach = Math.min(...exits.map(gate => distance(action.to, gate)))
  return envoy && !approach ? 2_000 : 2 * material[Math.abs(board[action.to])]
    + (action.promotion ? material[action.promotion] : 0)
    + (envoy ? 18 * (7 - approach) - (usedPass(state.position, action) ? 16 : 0) : 0)
}

const deterministic = [{ chance: undefined, weight: 1 }] as const
const adapter: GameAdapter<State, Move, Side> = {
  id: 'right-of-passage',
  version: VERSION + '/search-1',
  information: 'perfect',
  player: state => state.position.turn,
  legalActions: moves,
  outcomes: () => deterministic,
  apply: advance,
  terminal: state => state.end,
  evaluate: (state, side) => evaluatePassage(state, side, 'balanced'),
  actionKey: notation,
  orderActions: (state, choices) => choices.map(action => ({ action, priority: passageMovePriority(state, action) })),
  turnsElapsed: () => 1,
  canEvaluate: () => true,
  cacheIdentity: state => ({
    position: positionKey(state) + '/' + state.position.quiet,
    history: state.repetition,
  }),
}

export function searchPassage(
  state: State, budget: SearchBudget, seed: number, strategy: Strategy = 'balanced', options: SearchOptions = {},
) {
  const policy: GameAdapter<State, Move, Side> = strategy === 'balanced' ? adapter : {
    ...adapter,
    version: adapter.version + '/' + strategy,
    evaluate: (current, side) => evaluatePassage(current, side, strategy),
  }
  return searchGame(policy, state, budget, { ...options, random: () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  } })
}

const nodeLimits = [120, 260, 500, 900, 1_500, 2_400, 3_900, 6_000, 9_000, 13_000]
export function choose(state: State, level: number, seed: number): Command | null {
  const index = Number.isInteger(level) ? Math.min(9, Math.max(0, level - 1)) : 3
  const search = searchPassage(state, {
    maxDepth: 1 + Math.floor(index / 2),
    maxNodes: nodeLimits[index],
    maxTimeMs: 200 + index * 140,
    temperature: (9 - index) * 6,
  }, seed)
  return search.action ? { kind: 'move', move: search.action } : null
}
