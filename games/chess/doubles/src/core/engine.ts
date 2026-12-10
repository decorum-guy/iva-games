import { createSearchHandler, searchGame } from '@chess-2/engine-sdk'
import type {
  EngineSearchRequest, GameAdapter, SearchBudget, SearchIdentity, SearchOptions,
} from '@chess-2/engine-sdk'
import { King, Pawn, file, notation, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import {
  VERSION, advance, checked, moves, play, positionKey, preview, reach, valid,
} from './rules'
import type { State } from './rules'

export const ENGINE_VERSION = 'doubles-search@1'
export const PRESET_VERSION = 'doubles-levels@1'
export type Policy = 'balanced' | 'activity'

interface Preset extends SearchBudget {
  id: number
}

export const presets: readonly Preset[] = [
  { id: 1, maxDepth: 1, maxNodes: 64, maxTimeMs: 180, temperature: 87 },
  { id: 2, maxDepth: 1, maxNodes: 128, maxTimeMs: 240, temperature: 58 },
  { id: 3, maxDepth: 2, maxNodes: 240, maxTimeMs: 350, temperature: 39 },
  { id: 4, maxDepth: 2, maxNodes: 480, maxTimeMs: 500, temperature: 27 },
  { id: 5, maxDepth: 3, maxNodes: 900, maxTimeMs: 680, temperature: 20 },
  { id: 6, maxDepth: 3, maxNodes: 1600, maxTimeMs: 820, temperature: 14 },
  { id: 7, maxDepth: 4, maxNodes: 2800, maxTimeMs: 1050, temperature: 9 },
  { id: 8, maxDepth: 4, maxNodes: 4600, maxTimeMs: 1350, temperature: 5 },
  { id: 9, maxDepth: 5, maxNodes: 7500, maxTimeMs: 1750, temperature: 2 },
  { id: 10, maxDepth: 6, maxNodes: 12000, maxTimeMs: 2200, temperature: 0 },
]

const value = [0, 100, 320, 330, 510, 935, 2000]
const centerDistance = (at: number) => Math.abs(file(at) - 3.5) + Math.abs(rank(at) - 3.5)
const distance = (a: number, b: number) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))

/** Every capture is evaluated against the current public deal, including a
 * promoted twin's current material value. Search never samples a new deal. */
export function evaluate(state: State, perspective: Side, policy: Policy = 'balanced'): number {
  const pos = state.position, board = pos.board
  const activity = policy === 'activity'
  const partner = new Int8Array(64).fill(-1)
  for (const pair of pos.pairs) {
    partner[pair.white] = pair.black
    partner[pair.black] = pair.white
  }
  const attacks = [new Uint8Array(64), new Uint8Array(64)]
  const cheapest = [new Uint16Array(64).fill(65535), new Uint16Array(64).fill(65535)]
  const kings = [board.indexOf(-King), board.indexOf(King)]
  const material = [0, 0]
  let score = 0

  for (let from = 0; from < board.length; from++) {
    const piece = board[from]
    if (!piece) continue
    const type = Math.abs(piece), color = Math.sign(piece), army = Number(color > 0)
    const enemyKing = kings[1 - army]
    let threats = 0, mobility = 0
    for (const to of reach(board, from)) {
      attacks[army][to]++
      cheapest[army][to] = Math.min(cheapest[army][to], value[type])
      if (distance(to, enemyKing) <= 1) threats++
      if (board[to] * piece <= 0) mobility++
    }
    if (type === King) continue
    const advanceRank = color > 0 ? rank(from) : 7 - rank(from)
    const center = 7 - centerDistance(from)
    const development = type === Pawn ? advanceRank * advanceRank * 2.8 : center * 1.8
    const twinAt = partner[from]
    const insurance = twinAt < 0 ? 0 : Math.max(0, value[Math.abs(board[twinAt])] - value[type])
    // Insurance matters more when a piece actually occupies space or approaches
    // promotion. It cannot turn a home-rank pawn into a second queen.
    const premium = Math.min(100, insurance * .12) * (center + (type === Pawn ? advanceRank : 0)) / 9
    material[army] += value[type]
    score += color * (value[type] + development + premium
      + mobility * (activity ? 3.4 : 1.7) + threats * (activity ? 18 : 10))
  }

  for (let at = 0; at < board.length; at++) {
    const piece = board[at]
    if (!piece || Math.abs(piece) === King) continue
    const army = Number(piece > 0), other = 1 - army
    if (!attacks[other][at]) continue
    const twinAt = partner[at]
    const payment = twinAt < 0 ? 0 : value[Math.abs(board[twinAt])]
    // When the attacker itself is the twin, no attacker remains to recapture.
    // Other attackers still cost material when the victim is defended.
    const defended = attacks[army][at] > 0
    let recapture = defended ? cheapest[other][at] : 0
    if (defended && twinAt >= 0 && reach(board, twinAt).includes(at)) recapture = 0
    const netGain = Math.max(0, value[Math.abs(piece)] - payment - recapture)
    const immediate = sign(pos.turn) * piece < 0
    score -= Math.sign(piece) * netGain * (immediate ? .72 : .24)
  }
  if (material[0] + material[1] < 1800) {
    const advantage = Math.max(-1, Math.min(1, (material[1] - material[0]) / 400))
    score += advantage * (7 * centerDistance(kings[Number(advantage < 0)]) - 10 * distance(kings[0], kings[1]))
  }
  return score * sign(perspective)
}

function movePriority(state: State, move: Move): number {
  const before = state.position
  const { victim, twin, mutual } = preview(before, move)
  const gain = (victim ? value[Math.abs(victim.piece)] : 0) - (twin ? value[Math.abs(twin.piece)] : 0)
  const after = play(before, move)
  const givesCheck = checked(after)
  const promotion = move.promotion ? value[move.promotion] - value[Pawn] : 0
  const mover = Math.abs(before.board[move.from])
  const exchangeOrder = victim && !mutual ? value[mover] / 24 : 0
  return gain * 2 + promotion + (givesCheck ? 100 : 0) - exchangeOrder
    + centerDistance(move.from) - centerDistance(move.to)
}

const deterministic = [{ chance: undefined, weight: 1 }] as const

export function createAdapter(policy: Policy): GameAdapter<State, Move, Side> {
  return {
    id: 'doubles',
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

interface DoublesSearchOptions extends SearchOptions {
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

export function searchDoubles(state: State, level: number, options: DoublesSearchOptions = {}) {
  const preset = presets.find(p => p.id === level)
  if (!preset) throw new RangeError('Unknown Doubles level')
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
    if (!valid(value)) throw new TypeError('Invalid Doubles position')
    return value
  },
  search(state, preset) {
    const { action, diagnostics } = searchDoubles(state, preset.id)
    return { command: action, diagnostics }
  },
})
