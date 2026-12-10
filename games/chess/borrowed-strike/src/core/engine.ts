import { createSearchHandler, searchGame } from '@chess-2/engine-sdk'
import type {
  EngineSearchRequest, GameAdapter, SearchBudget, SearchIdentity, SearchOptions,
} from '@chess-2/engine-sdk'
import { King, Pawn, file, notation, opposite, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'
import {
  VERSION, advance, attackersTo, checked, moves, play, positionKey, reach, valid,
} from './rules'
import type { State } from './rules'

export const ENGINE_VERSION = 'borrowed-strike-search@1'
export const PRESET_VERSION = 'borrowed-strike-levels@1'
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

const materialValue = [0, 100, 335, 330, 510, 900, 2000]
const activityValue = [0, 100, 350, 325, 505, 860, 2000]
const centerDistance = (at: number) => Math.abs(file(at) - 3.5) + Math.abs(rank(at) - 3.5)
const distance = (a: number, b: number) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))

/** Immediate exchange estimate. For recapture, the occupant has changed:
 * after a knight takes a queen, defenders must reach a knight on that square. */
function exchangeGain(pos: Position, target: number, type: number, by: Side, values: number[]) {
  const sources = attackersTo(pos.board, target, type, by)
  let gain = 0
  for (const source of sources) {
    const next = pos.board.slice()
    const attacker = next[source], attackerType = Math.abs(attacker)
    next[source] = 0
    next[target] = attacker
    const defenders = attackersTo(next, target, attackerType, opposite(by))
    if (attackerType === King && defenders.length) continue
    const net = values[type] - (defenders.length ? values[attackerType] : 0)
    gain = Math.max(gain, net)
    if (gain === values[type]) break
  }
  return gain
}

export function evaluate(state: State, perspective: Side, policy: Policy = 'balanced'): number {
  const pos = state.position, board = pos.board
  const activity = policy === 'activity'
  const values = activity ? activityValue : materialValue
  const kings = [board.indexOf(-King), board.indexOf(King)]
  const material = [0, 0]
  let score = 0
  for (let from = 0; from < board.length; from++) {
    const piece = board[from]
    if (!piece) continue
    const type = Math.abs(piece), color = Math.sign(piece), army = Number(color > 0)
    if (type === King) continue
    const enemy = color > 0 ? 'black' : 'white'
    const enemyKing = kings[1 - army]
    const advanceRank = color > 0 ? rank(from) : 7 - rank(from)
    const center = 7 - centerDistance(from)
    let mobility = 0, kingPressure = 0
    // Empty squares and threats to a king use only this piece's own geometry.
    for (const at of reach(board, from)) {
      if (!board[at] && type !== Pawn) mobility++
      if (distance(at, enemyKing) <= 1) kingPressure++
    }
    const loss = exchangeGain(pos, from, type, enemy, values)
    const advance = type === Pawn ? advanceRank * advanceRank * 2.4 : center * 1.8
    const exposure = enemy === pos.turn ? .76 : .24
    material[army] += values[type]
    score += color * (values[type] + advance - exposure * loss
      + mobility * (activity ? 3.1 : 1.45) + kingPressure * (activity ? 15 : 8))
  }
  if (material[0] + material[1] < 1800) {
    const advantage = Math.max(-1, Math.min(1, (material[1] - material[0]) / 400))
    score += advantage * (8 * centerDistance(kings[Number(advantage < 0)]) - 10 * distance(kings[0], kings[1]))
  }
  return score * sign(perspective)
}

function movePriority(state: State, move: Move): number {
  const before = state.position, after = play(before, move)
  const type = Math.abs(before.board[move.from])
  const epCapture = type === Pawn && move.to === before.ep && !before.board[move.to]
  const target = epCapture ? Pawn : Math.abs(before.board[move.to])
  const arriving = move.promotion ?? type
  const promotion = move.promotion ? materialValue[move.promotion] - materialValue[Pawn] : 0
  // Check uses the attacker's preserved type; replacement determines which
  // enemies can capture it. A straight knight rescue can therefore rank first.
  const exposed = arriving === King ? 0 : exchangeGain(after, move.to, arriving, after.turn, materialValue)
  return 2 * materialValue[target] + promotion + (checked(after) ? 96 : 0) - exposed * .62
    + centerDistance(move.from) - centerDistance(move.to)
}

const deterministic = [{ chance: undefined, weight: 1 }] as const

export function createAdapter(policy: Policy): GameAdapter<State, Move, Side> {
  return {
    id: 'borrowed-strike',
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

interface BorrowedStrikeSearchOptions extends SearchOptions {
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

export function searchBorrowedStrike(state: State, level: number, options: BorrowedStrikeSearchOptions = {}) {
  const preset = presets.find(p => p.id === level)
  if (!preset) throw new RangeError('Unknown Borrowed Strike level')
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
    if (!valid(value)) throw new TypeError('Invalid Borrowed Strike position')
    return value
  },
  search(state, preset) {
    const { action, diagnostics } = searchBorrowedStrike(state, preset.id)
    return { command: action, diagnostics }
  },
})
