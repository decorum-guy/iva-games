import { searchGame } from '@chess-2/engine-sdk'
import type { GameAdapter } from '@chess-2/engine-sdk'
import { notation, opposite, sameMove, square } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { evaluatePassage, passageMovePriority, searchPassage } from '../src/core/engine'
import type { Strategy } from '../src/core/engine'
import { advance, Envoy, envoySquare, gates, moves, positionKey, REFILL_ROUNDS, usedPass } from '../src/core/rules'
import type { State } from '../src/core/rules'
import { attackers, distance } from './exit-balance-diagnosis'

export const profiles = ['current', 'engine', 'permit', 'nearby', 'reserve'] as const
export type Profile = typeof profiles[number]
export type Choice = Move & { priorityEntry?: true }
type Win = 'gate' | 'permit' | 'nearby' | 'reserve'
export type TrialState = State & {
  permit: Side | null
  entry: Record<Side, boolean>
  victory: Win | null
}
const reserveAt = { white: square('d7'), black: square('d2') } as const
const reserveOpensAfter = 40
const cost = 2
const localRange = 2
const quietLimit = 100

function exits(state: State, side: Side, profile: Profile) {
  return profile === 'reserve' && state.ply >= reserveOpensAfter ? [...gates[side], reserveAt[side]] : gates[side]
}
function threats(state: State, at: number, side: Side, profile: Profile) {
  const control = attackers(state.position, at, opposite(side))
  return profile === 'nearby' ? control.filter(from => distance(from, at) <= localRange) : control
}
function repetitionKey(state: TrialState, profile: Profile) {
  const key = positionKey(state)
  if (profile === 'reserve') {
    return key + '/' + [Math.max(0, reserveOpensAfter - state.ply), +state.entry.white, +state.entry.black].join('/')
  }
  return profile === 'permit' ? key + '/' + (state.permit ?? '-') : key
}

export function asTrial(state: State, profile: Profile, resetRepetition = false): TrialState {
  const trial: TrialState = { ...state, permit: null, entry: { white: false, black: false }, victory: null }
  const side = trial.position.turn
  const at = envoySquare(trial.position, side)
  if (profile === 'nearby' && gates[side].includes(at) && !threats(trial, at, side, profile).length) {
    trial.end = { winner: side, reason: 'gate' }
    trial.victory = state.end?.reason === 'gate' ? 'gate' : 'nearby'
  }
  return resetRepetition || profile === 'permit' || profile === 'reserve'
    ? { ...trial, repetition: { [repetitionKey(trial, profile)]: 1 } } : trial
}

export function choices(state: TrialState, profile: Profile): Choice[] {
  const ordinary = moves(state)
  if (profile !== 'permit' || state.passes[state.position.turn] < cost) return ordinary
  const ready = ordinary.filter(move => Math.abs(state.position.board[move.from]) === Envoy &&
    gates[state.position.turn].includes(move.to) && state.passes[state.position.turn] >= cost + +usedPass(state.position, move))
  return [...ordinary, ...ready.map(move => ({ ...move, priorityEntry: true as const }))]
}

export function playTrial(state: TrialState, choice: Choice, profile: Profile): TrialState {
  const { priorityEntry, ...move } = choice
  const actor = state.position.turn
  const passes = priorityEntry ? { ...state.passes, [actor]: state.passes[actor] - cost } : state.passes
  const extraState = profile === 'permit' || profile === 'reserve'
  const base = advance(extraState ? { ...state, passes, repetition: {} } : state, move)
  const movedEnvoy = Math.abs(state.position.board[move.from]) === Envoy
  const entry = profile === 'reserve' && movedEnvoy ? {
    ...state.entry, [actor]: state.ply >= reserveOpensAfter && move.to === reserveAt[actor],
  } : state.entry
  const candidate: TrialState = {
    ...base, entry, permit: priorityEntry ? actor : null, victory: base.end?.reason === 'gate' ? 'gate' : null,
  }
  const side = candidate.position.turn
  if (profile === 'current' || profile === 'engine') return candidate

  const at = envoySquare(candidate.position, side)
  const reserveEligible = profile === 'reserve' && entry[side] && at === reserveAt[side]
  if (gates[side].includes(at) || reserveEligible) {
    const covered = threats(candidate, at, side, profile)
    if (!covered.length || (profile === 'permit' && state.permit === side && covered.length === 1)) {
      candidate.end = { winner: side, reason: 'gate' }
      candidate.victory = reserveEligible ? 'reserve' : covered.length ? 'permit'
        : profile === 'nearby' && base.end?.reason !== 'gate' ? 'nearby' : 'gate'
    }
  }

  if (extraState) {
    const key = repetitionKey(candidate, profile)
    const previous = candidate.position.quiet === 0 ? {} : state.repetition
    const count = (previous[key] ?? 0) + 1
    candidate.repetition = { ...previous, [key]: count }
    if (!candidate.victory && count >= 3) candidate.end = { winner: null, reason: 'repetition' }
  }
  return candidate
}

function route(state: TrialState, side: Side, profile: Profile) {
  const from = envoySquare(state.position, side)
  return Math.max(...exits(state, side, profile).map(to => {
    const cover = threats(state, to, side, profile)
    const possibleEntry = profile === 'permit' && state.passes[side] >= cost && cover.length <= 1
    if (from === to) {
      if (profile === 'reserve' && to === reserveAt[side] && !state.entry[side]) return 340
      if (!cover.length || (state.permit === side && cover.length === 1)) return 8_000
      if (profile === 'engine') return 325 + 34 * cover.filter(at => attackers(state.position, at, side).length).length
      // An envoy may step out and come back with a priority entry.
      return possibleEntry ? 365 : 480
    }
    const blocked = state.position.board[to] !== 0
    const attackCost = cover.length ? 60 : 0
    const entryValue = possibleEntry && !blocked && cover.length === 1 && distance(from, to) === 1 ? 75 : 0
    return (7 - distance(from, to)) * 70 - (blocked ? 85 : 0) - attackCost + entryValue
  }))
}

const deterministic = [{ chance: undefined, weight: 1 }] as const
export function evaluateChoice(state: TrialState, profile: Profile, strategy: Strategy, nodes: number, seed: number) {
  const budget = { maxDepth: nodes === 768 ? 4 : 5, maxNodes: nodes, maxTimeMs: 1_000, temperature: 29 }
  if (profile === 'current') return searchPassage(state, budget, seed, strategy, { now: () => 0 })
  const adapter: GameAdapter<TrialState, Choice, Side> = {
    id: 'diplomat-exit-study', version: profile + '/' + strategy, information: 'perfect',
    player: current => current.position.turn,
    legalActions: current => choices(current, profile),
    outcomes: () => deterministic,
    apply: (current, choice) => playTrial(current, choice, profile),
    terminal: current => current.end,
    evaluate: (current, side) => evaluatePassage(current, side, strategy, (_position, player) => route(current, player, profile)),
    actionKey: choice => notation(choice) + (choice.priorityEntry ? '!' : ''),
    orderActions: (current, actions) => actions.map(action => ({
      action, priority: passageMovePriority(current, action, exits(current, current.position.turn, profile))
        + (action.priorityEntry ? 2 : 0),
    })),
    turnsElapsed: () => 1,
    canEvaluate: () => true,
    cacheIdentity: current => ({
      position: repetitionKey(current, profile) + '/' + current.position.quiet, history: current.repetition,
    }),
  }
  return searchGame(adapter, state, budget, { now: () => 0, random: () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  } })
}

export function sameChoice(left: Choice, right: Choice) {
  return sameMove(left, right) && left.priorityEntry === right.priorityEntry
}

/** Use the exact announced refill and charge any experimental entry separately. */
export function verifyTransition(before: TrialState, after: TrialState, move: Choice) {
  const actor = before.position.turn
  const refill = after.ply % (2 * REFILL_ROUNDS) === 0
  if (after.ply !== before.ply + 1 || after.position.turn !== opposite(actor) ||
      after.history.at(-1)?.refill !== refill || after.position.quiet > quietLimit) {
    throw Error('Mismatched turn or refill')
  }
  for (const side of ['white', 'black'] as const) {
    const spent = side === actor ? +usedPass(before.position, move) + (move.priorityEntry ? cost : 0) : 0
    if (after.passes[side] !== before.passes[side] - spent + +refill || after.passes[side] < 0) {
      throw Error('Changed pass income or charged an invalid pass')
    }
  }
}
