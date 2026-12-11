import { searchGame } from '@chess-2/engine-sdk'
import type { GameAdapter, SearchBudget, SearchOptions } from '@chess-2/engine-sdk'
import { Pawn, file, notation, opposite, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import {
  DEPORTATION_COST, Envoy, VERSION, advance, enteredReserve, envoySquare, gateThreats, moves, openGates,
  pendingPermit, permitPrice, positionKey, reserveGate, usedPass,
} from './rules'
import type { Command, PassageMove, State } from './rules'

const material = [0, 100, 300, 310, 480, 880, 0]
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
  const price = permitPrice(state)
  return Math.max(...openGates(state, side).map(to => {
    const threats = gateThreats(position, to, opposite(side))
    const canPermit = price !== undefined && state.passes[side] >= price && threats < 2
    if (from === to) {
      if (state.variant?.profile === 'reserve' && to === reserveGate[side] && !enteredReserve(state, side)) return 340
      if (!threats || (threats === 1 && pendingPermit(state) === side)) return 8_000
      return canPermit ? 365 : 480
    }
    const steps = distance(from, to)
    const blocked = position.board[to] !== 0
    const permitValue = canPermit && !blocked && threats === 1 && steps === 1 ? 75 : 0
    return (7 - steps) * 70 - (blocked ? 85 : 0) - (threats ? 60 : 0) + permitValue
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
  const capacity = state.rules && state.rules.deportationAfter !== null
    ? DEPORTATION_COST : Math.max(3, (permitPrice(state) ?? 0) + 1)
  score += 40 * (Math.min(state.passes.white, capacity) - Math.min(state.passes.black, capacity))
  return sign(side) * score * weights.material +
    weights.ownRoute * scoreRoute(state, side) - weights.opponentRoute * scoreRoute(state, opposite(side))
}

export function passageMovePriority(state: State, action: Move, exits = openGates(state, state.position.turn)) {
  const { board } = state.position
  const envoy = Math.abs(board[action.from]) === Envoy
  const approach = Math.min(...exits.map(gate => distance(action.to, gate)))
  return envoy && !approach ? 2_000 : 2 * material[Math.abs(board[action.to])]
    + (action.promotion ? material[action.promotion] : 0)
    + (envoy ? 18 * (7 - approach) - (usedPass(state.position, action) ? 16 : 0) : 0)
}

const deterministic = [{ chance: undefined, weight: 1 }] as const
const adapter: GameAdapter<State, PassageMove, Side> = {
  id: 'right-of-passage',
  version: VERSION + '/search-1',
  information: 'perfect',
  player: state => state.position.turn,
  legalActions: moves,
  outcomes: () => deterministic,
  apply: advance,
  terminal: state => state.end,
  evaluate: (state, side) => evaluatePassage(state, side, 'balanced'),
  actionKey: action => notation(action) + (action.priorityEntry ? '!' : action.deportation ? '~' : ''),
  orderActions: (state, choices) => choices.map(action => ({
    action, priority: passageMovePriority(state, action) + (action.priorityEntry ? 2 : 0),
  })),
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
  const policy: GameAdapter<State, PassageMove, Side> = strategy === 'balanced' ? adapter : {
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
