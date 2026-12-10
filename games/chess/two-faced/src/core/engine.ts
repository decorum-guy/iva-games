import { createSearchHandler, searchGame } from '@chess-2/engine-sdk'
import type {
  EngineSearchRequest, GameAdapter, SearchBudget, SearchIdentity, SearchOptions,
} from '@chess-2/engine-sdk'
import { King, Pawn, file, notation, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import {
  VERSION, advance, isLight, moves, play, positionKey, pseudoFrom, reach, valid,
} from './rules'
import type { State } from './rules'

export const ENGINE_VERSION = 'two-faced-search@1'
export const PRESET_VERSION = 'two-faced-levels@1'
export type Policy = 'balanced' | 'activity'

interface Preset extends SearchBudget {
  id: number
}

export const presets: readonly Preset[] = [
  { id: 1, maxDepth: 1, maxNodes: 64, maxTimeMs: 180, temperature: 95 },
  { id: 2, maxDepth: 1, maxNodes: 128, maxTimeMs: 240, temperature: 64 },
  { id: 3, maxDepth: 2, maxNodes: 240, maxTimeMs: 350, temperature: 42 },
  { id: 4, maxDepth: 2, maxNodes: 480, maxTimeMs: 500, temperature: 30 },
  { id: 5, maxDepth: 3, maxNodes: 900, maxTimeMs: 680, temperature: 22 },
  { id: 6, maxDepth: 3, maxNodes: 1600, maxTimeMs: 820, temperature: 15 },
  { id: 7, maxDepth: 4, maxNodes: 2800, maxTimeMs: 1050, temperature: 10 },
  { id: 8, maxDepth: 4, maxNodes: 4600, maxTimeMs: 1350, temperature: 6 },
  { id: 9, maxDepth: 5, maxNodes: 7500, maxTimeMs: 1750, temperature: 3 },
  { id: 10, maxDepth: 6, maxNodes: 12000, maxTimeMs: 2200, temperature: 0 },
]

// Centipawns. Base type survives a move, so a mobile piece retains some value
// from its other form even when its present rays are blocked.
const lightValue = [0, 100, 363, 340, 475, 880, 0]
const darkValue = [0, 104, 416, 318, 353, 725, 0]
const formValue = (type: number, at: number) => (isLight(at) ? lightValue : darkValue)[type]
const centerDistance = (at: number) => Math.abs(file(at) - 3.5) + Math.abs(rank(at) - 3.5)
const distance = (a: number, b: number) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))

export function evaluate(state: State, perspective: Side, policy: Policy = 'balanced'): number {
  const pos = state.position
  const { board } = pos
  const activity = policy === 'activity'
  const attackedBy = [new Uint8Array(64), new Uint8Array(64)]
  const cheapest = [new Uint16Array(64).fill(65535), new Uint16Array(64).fill(65535)]
  const kings = [board.indexOf(-King), board.indexOf(King)]
  const material = [0, 0]
  let score = 0

  for (let from = 0; from < board.length; from++) {
    const piece = board[from]
    if (!piece) continue
    const type = Math.abs(piece)
    const color = Math.sign(piece)
    const army = Number(color > 0)
    const value = formValue(type, from)
    const enemyKing = kings[1 - army]
    let pressure = 0
    for (const to of reach(board, from)) {
      attackedBy[army][to]++
      cheapest[army][to] = Math.min(cheapest[army][to], type === King ? 2000 : value)
      if (distance(to, enemyKing) <= 1) pressure++
    }
    if (type === King) continue

    material[army] += value
    const choices = pseudoFrom(pos, from)
    const accessibleForms = choices.some(move => isLight(move.to) !== isLight(from))
    const advancement = color > 0 ? rank(from) : 7 - rank(from)
    const progress = type === Pawn ? advancement * advancement * 2 : 0
    const center = type === Pawn ? 0 : (7 - centerDistance(from)) * 2
    const alternative = isLight(from) ? darkValue[type] : lightValue[type]
    const flexibility = accessibleForms ? 5 + Math.max(0, alternative - value) * 0.18 : 0
    score += color * (value + progress + center + flexibility
      + choices.length * (activity ? 3.2 : 1.75) + pressure * (activity ? 14 : 8))
  }

  for (let at = 0; at < board.length; at++) {
    const piece = board[at]
    if (!piece || Math.abs(piece) === King) continue
    const army = Number(piece > 0)
    if (!attackedBy[1 - army][at]) continue
    const value = formValue(Math.abs(piece), at)
    const exposure = attackedBy[army][at] ? Math.max(0, value - cheapest[1 - army][at]) : value
    const immediate = (sign(pos.turn) * piece) < 0
    score -= Math.sign(piece) * exposure * (immediate ? 0.71 : 0.22)
  }

  // With little material, bring the stronger king closer and drive the other
  // toward an edge. In the opening, do not coax a king out of its shelter.
  if (material[0] + material[1] < 1800) {
    const advantage = Math.max(-1, Math.min(1, (material[1] - material[0]) / 400))
    const losingKing = kings[Number(advantage < 0)]
    score += advantage * (7 * centerDistance(losingKing) - 9 * distance(kings[0], kings[1]))
  }
  return score * sign(perspective)
}

function movePriority(state: State, move: Move): number {
  const { position } = state
  const moving = Math.abs(position.board[move.from])
  const arriving = move.promotion ?? moving
  const victim = Math.abs(position.board[move.to])
  const after = play(position, move)
  const king = after.board.indexOf(sign(after.turn) * King)
  const check = reach(after.board, move.to).includes(king)
  const capture = victim ? 2 * formValue(victim, move.to) - formValue(arriving, move.to) / 8 : 0
  return capture + formValue(arriving, move.to) - formValue(moving, move.from)
    + (check ? 90 : 0) + centerDistance(move.from) - centerDistance(move.to)
}

const deterministic = [{ chance: undefined, weight: 1 }] as const

export function createAdapter(policy: Policy): GameAdapter<State, Move, Side> {
  return {
    id: 'two-faced',
    version: VERSION + '/' + ENGINE_VERSION + '/' + policy,
    information: 'perfect',
    player: state => state.position.turn,
    legalActions: state => moves(state),
    outcomes: () => deterministic,
    apply: (state, move) => advance(state, move),
    terminal: state => state.end,
    evaluate: (state, perspective) => evaluate(state, perspective, policy),
    actionKey: notation,
    orderActions: (state, legal) => legal.map(action => ({ action, priority: movePriority(state, action) })),
    turnsElapsed: () => 1,
    canEvaluate: () => true,
    cacheIdentity: state => ({
      position: JSON.stringify([state.version, positionKey(state.position), state.position.quiet, state.drawOffer]),
      history: state.repetition,
    }),
  }
}

interface TwoFacedSearchOptions extends SearchOptions {
  seed?: number
  policy?: Policy
  maxDepth?: number
}

function seeded(seed: number) {
  let n = seed >>> 0
  return () => {
    // Mix the first draw too: adjacent player seeds should yield distinct openings.
    n = (n + 0x9e3779b9) >>> 0
    let bits = Math.imul(n ^ (n >>> 16), 0x21f0aaad)
    bits = Math.imul(bits ^ (bits >>> 15), 0x735a2d97)
    return ((bits ^ (bits >>> 15)) >>> 0) / 4294967296
  }
}

export function searchTwoFaced(state: State, level: number, options: TwoFacedSearchOptions = {}) {
  const preset = presets.find(p => p.id === level)
  if (!preset) throw new RangeError('Unknown Two-Faced level')
  const { policy = 'balanced', maxDepth = preset.maxDepth, seed, ...searchOptions } = options
  return searchGame(createAdapter(policy), state, { ...preset, maxDepth }, {
    ...searchOptions, random: seed === undefined ? searchOptions.random : seeded(seed),
  })
}

type RequestFields = Pick<SearchIdentity, 'requestId' | 'gameId' | 'gameRevision' | 'sessionGeneration' | 'presetId'>

export function requestSearch(publicState: State, identity: RequestFields): EngineSearchRequest<State> {
  return {
    ...identity, type: 'search', rulesVersion: VERSION, engineVersion: ENGINE_VERSION,
    presetVersion: PRESET_VERSION, publicState,
  }
}

export const handleSearch = createSearchHandler<State, Move, Preset>({
  rulesVersion: VERSION,
  engineVersion: ENGINE_VERSION,
  presetVersion: PRESET_VERSION,
  getPreset: id => presets.find(preset => preset.id === id),
  decodeState(value) {
    if (!valid(value)) throw new TypeError('Invalid Two-Faced position')
    return value
  },
  search(state, preset) {
    const { action, diagnostics } = searchTwoFaced(state, preset.id)
    return { command: action, diagnostics }
  },
})
