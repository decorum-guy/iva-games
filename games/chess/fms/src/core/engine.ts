import { searchGame } from '@chess-2/engine-sdk'
import type { GameAdapter, SearchBudget, SearchOptions } from '@chess-2/engine-sdk'
import { Bishop, Knight, Pawn, Rook, attacked, checked, file, notation, opposite, play, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { HIRED, MOVED, VERSION, advance, rulesFor, moves, positionKey, score, sees, sideways, sites } from './rules'
import type { Command, Features, State } from './rules'

const material = [0, 100, 310, 340, 530, 920, 0]
const weights = { balanced: 1.15, director: 2.3, classic: .45 }
export type Strategy = keyof typeof weights

function employment(s: State, side: Side) {
  const contracts = score(s, side)
  const { board, turn } = s.position
  const open = sites[side].filter(at => !s.filled.includes(at))
  let value = contracts * 430
  if (side !== turn) value += s.pending.length * (contracts ? 1120 : 295)
  if (side === turn && s.queue !== null && (s.profile === 'sponsor' || sees(board, s.queue, sign(side) * Rook))) {
    const fileAt = file(s.queue)
    for (const step of [-1, 1]) {
      const at = s.queue - sign(side) * 8 + step
      if (Math.abs(file(at) - fileAt) === 1 && board[at] === sign(side) * Pawn &&
        s.files[at] && !(s.files[at] & HIRED)) value += 170
    }
  }
  // A file that can be cleared, and a staggered pair of pawns, are useful several moves
  // before the application. Reward both preparations on each unfilled flank.
  for (const at of open) {
    const color = sign(side)
    const window = sees(board, at, color * Rook)
    if (window) value += 69
    const front = at - color * 8
    if (board[front] === color * Pawn) value += 28
    if (board[at] === color * Pawn && !(s.files[at] & HIRED)) value += 33
    if (s.profile === 'sponsor') {
      for (const dx of [-1,1]) {
        const back = front + dx
        if (board[back] !== color * Pawn || s.files[back] & HIRED) continue
        if (s.files[back]) value += 52 + (board[front] === color * Pawn ? 64 : 0)
      }
    }
  }
  for (const key of Object.keys(s.files)) {
    const at = Number(key)
    if (board[at] !== sign(side) * Pawn || s.files[at] & HIRED) continue
    const mobile = !(s.files[at] & MOVED)
    value += 35 + Number(mobile) * 7
    let best = 0
    for (const site of open) {
      const ahead = (rank(site) - rank(at)) * sign(side)
      const dx = Math.abs(file(at) - file(site))
      if (ahead < 0 || dx > ahead + Number(mobile)) continue
      best = Math.max(best, at === site ? 104 : 68 - ahead * 14 - dx * 10)
    }
    value += best
  }
  return value
}
function evaluate(s: State, side: Side, strategy: Strategy) {
  let total = 0
  const { board, turn } = s.position
  const late = board.filter(Boolean).length < 10
  for (let at = 0; at < 64; at++) {
    const piece = board[at]
    if (!piece) continue
    const kind = Math.abs(piece)
    const forward = piece > 0 ? rank(at) : 7 - rank(at)
    const center = 7 - Math.abs(file(at) - 3.5) - Math.abs(rank(at) - 3.5)
    let value = material[kind]
    if (late && !value) value += center * 13
    if (kind === Pawn) value += forward * 9 + center * 4 + (forward === 6 ? 92 : 0)
    if (kind === Knight || kind === Bishop) value += center * 6 + (forward ? 12 : 0)
    // Static horizon penalty for hanging material. Both sides use exactly the same evaluation.
    if (piece * sign(turn) < 0 && material[kind] && attacked(board, at, turn) && !attacked(board, at, opposite(turn))) {
      value *= .53
    }
    total += Math.sign(piece) * value
  }
  if (checked(s.position)) total -= sign(turn) * 38
  return sign(side) * total + weights[strategy] * (employment(s, side) - employment(s, opposite(side)))
}
export function search(state: State, budget: SearchBudget, seed: number, strategy: Strategy = 'balanced',
  options: SearchOptions = {}, features: Features = rulesFor(state)) {
  // Follow a forcing check past a shallow horizon, but never start another extension
  // inside it. The SDK still counts the evasion and the mating move as full turns.
  const replyPly = state.ply + 2
  const afterEvasion = new WeakSet<State>()
  function mateInOne(s: State) {
    return moves(s, features).some(move => {
      if (!sideways(s.position, move) && !checked(play(s.position, move))) return false
      return advance(s, move, features).end?.reason === 'mate'
    })
  }
  const adapter: GameAdapter<State, Move, Side> = {
    id: 'fms', version: VERSION + '/3/' + strategy + Number(features.queue) + Number(features.swap),
    information: 'perfect', player: s => s.position.turn,
    legalActions: s => moves(s, features), outcomes: () => [{ chance: undefined, weight: 1 }],
    apply: (s, action) => {
      const next = advance(s, action, features)
      if (s.ply === replyPly && checked(s.position)) afterEvasion.add(next)
      return next
    },
    terminal: s => s.end,
    evaluate: (s, side) => evaluate(s, side, strategy),
    actionKey: notation,
    orderActions: (s, choices) => choices.map(action => {
      const { board, turn } = s.position
      const value = sideways(s.position, action) ? 0 : material[Math.abs(board[action.to])]
      const site = sites[turn].includes(action.to) && s.files[action.from] && !s.filled.includes(action.to)
      return { action, priority: (site ? 1200 : 0) + 2 * value + material[action.promotion ?? 0]
        + (s.pending.includes(action.to) ? 1000 : 0) - material[Math.abs(board[action.from])] / 50 }
    }),
    turnsElapsed: () => 1,
    canEvaluate: s => {
      if (s.ply === replyPly && checked(s.position)) return moves(s, features).length > 2
      return !afterEvasion.has(s) || !mateInOne(s)
    },
    cacheIdentity: s => ({ position: positionKey(s) + '/' + s.position.quiet, history: s.repetition }),
  }
  return searchGame(adapter, state, budget, { ...options, random: () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  } })
}
const limits = [120, 240, 450, 750, 1200, 1800, 3000, 4500, 7400, 11000]
export function choose(state: State, level: number, seed: number): Command | null {
  const i = Number.isInteger(level) ? Math.min(9, Math.max(0, level - 1)) : 3
  const { action } = search(state, {
    maxDepth: 1 + Math.floor(i / 2), maxNodes: limits[i], maxTimeMs: 200 + i * 155, temperature: (9 - i) * 7,
  }, seed)
  return action ? { kind: 'move', move: action } : null
}
