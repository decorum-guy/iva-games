import { King, Pawn, Rook, file, initialPosition, legalMoves, opposite, promotions, pseudo, rank, sameMove, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export const VERSION = 'synchro@1'
const sides = ['white', 'black'] as const
const rookRights: Readonly<Record<number, number>> = { 0: 2, 7: 1, 56: 8, 63: 4 }
export const weight = [0, 1, 3, 3, 5, 9, 2]
export type Order = { kind: 'order'; mode: 'move' | 'ambush'; move: Move }
export type Command = Order | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type End = { winner: Side | null; reason: 'king' | 'both-kings' | 'bare' | 'blocked' | 'repeat' | 'quiet' | 'resign' | 'agreement' }
export type Mark = { at: number; pieces: readonly [number, number]; winner: Side | null }
type Paths = Record<Side, number[][]>
export type Tick = {
  board: number[]
  steps: { from: number; to: number; piece: number }[]
  clashes: Mark[]
  captures: { at: number; piece: number }[]
  remaining: Paths
}
export type Round = {
  no: number
  orders: Record<Side, Order | null>
  initial: number[]
  paths: Paths
  ticks: Tick[]
}
export type View = {
  version: typeof VERSION; position: Position; viewer: Side; round: number
  pending: Order | null; canOrder: boolean; history: Round[]; drawOffer: Side | null; end: End | null
}
export type State = {
  version: typeof VERSION; position: Position; round: number; pending: Record<Side, Order | null>
  privateRevisions: Record<Side, number>; history: Round[]; counts: Record<string, number>; drawOffer: Side | null; end: End | null
}
type Runner = { at: number; piece: number; side: Side; path: number[]; index: number; alive: boolean; halted: boolean; promotion?: number }

const dirs = [1, -1]
const boardKey = (pos: Position) => pos.board.join(',') + '/' + pos.castle
export function orders(position: Position, side: Side): Order[] {
  const pos = { ...position, turn: side, ep: -1 }
  const color = sign(side), choices = pseudo(pos, false), home = color > 0 ? 4 : 60
  const castles = choices.some(m => m.from === home && Math.abs(pos.board[m.from]) === King && Math.abs(m.to - m.from) === 2)
    ? legalMoves(pos).filter(m => m.from === home && Math.abs(m.to - home) === 2) : []
  const result: Order[] = choices.filter(m => Math.abs(pos.board[m.from]) !== King || Math.abs(m.to - m.from) !== 2
    || castles.some(c => sameMove(c, m))).map(move => ({ kind: 'order', mode: 'move', move }))
  for (let from = 0; from < 64; from++) {
    if (pos.board[from] !== color * Pawn) continue
    for (const dx of dirs) {
      const col = file(from) + dx, row = rank(from) + color, to = row * 8 + col
      if (col < 0 || col > 7 || row < 0 || row > 7 || pos.board[to]) continue
      if (row === 0 || row === 7) for (const promotion of promotions) result.push({ kind: 'order', mode: 'ambush', move: { from, to, promotion } })
      else result.push({ kind: 'order', mode: 'ambush', move: { from, to } })
    }
  }
  return result
}
function straightPath(from: number, to: number) {
  const dx = Math.sign(file(to) - file(from)), dy = Math.sign(rank(to) - rank(from))
  const length = Math.max(Math.abs(file(to) - file(from)), Math.abs(rank(to) - rank(from)))
  return Array.from({ length }, (_, i) => from + (dx + 8 * dy) * (i + 1))
}
function actors(pos: Position, order: Order | null, side: Side): Runner[] {
  if (!order) return []
  const { from, to, promotion } = order.move, piece = pos.board[from], type = Math.abs(piece)
  const runner = (at: number, piece: number, path: number[], promotion?: number): Runner =>
    ({ at, piece, side, path, index: 0, alive: true, halted: false, promotion })
  if (type === King && Math.abs(to - from) === 2) {
    const rook = from + (to > from ? 3 : -4)
    return [runner(from, piece, [to]), runner(rook, pos.board[rook], [(from + to) / 2])]
  }
  return [runner(from, piece, type === 2 ? [to] : straightPath(from, to), promotion)]
}
function remaining(runners: Runner[]): Paths {
  return {
    white: runners.filter(r => r.side === 'white' && r.alive && !r.halted && r.index < r.path.length).map(r => r.path.slice(r.index)),
    black: runners.filter(r => r.side === 'black' && r.alive && !r.halted && r.index < r.path.length).map(r => r.path.slice(r.index)),
  }
}

export function resolve(position: Position, revealed: Record<Side, Order | null>, no: number, record = true) {
  const paths = { white: actors(position, revealed.white, 'white'), black: actors(position, revealed.black, 'black') }
  for (const side of sides) {
    const order = revealed[side], rival = opposite(side)
    if (order?.mode === 'ambush' && (revealed[rival]?.mode !== 'move' || !paths[rival].some(r => r.path.includes(order.move.to)))) {
      paths[side] = []
    }
  }
  const runners = [...paths.white, ...paths.black], board = position.board.slice()
  const round: Round = { no, orders: revealed, initial: position.board, paths: remaining(runners), ticks: [] }
  let castle = position.castle, reset = false
  function revoke(piece: number, at: number) {
    if (Math.abs(piece) === King) castle &= piece > 0 ? ~3 : ~12
    if (Math.abs(piece) === Rook) castle &= ~(rookRights[at] ?? 0)
  }
  for (let tick = 0; tick < 7; tick++) {
    const living = runners.filter(actor => actor.alive)
    const intents = new Map(living.filter(r => !r.halted && r.index < r.path.length).map(r => [r, r.path[r.index]]))
    if (intents.size === 0) break
    const clashes: Mark[] = [], captures: Tick['captures'] = [], steps: Tick['steps'] = []
    const losers = new Set<Runner>(), halted = new Set<Runner>()
    const white = living.filter(r => r.side === 'white'), black = living.filter(r => r.side === 'black')
    for (const w of white) for (const b of black) {
      const nextW = intents.get(w), nextB = intents.get(b)
      const wTo = nextW ?? w.at, bTo = nextB ?? b.at
      if (nextW === undefined && nextB === undefined) continue
      if (wTo !== bTo && !(nextW === b.at && nextB === w.at)) continue
      const diff = weight[Math.abs(w.piece)] - weight[Math.abs(b.piece)]
      const winner = diff > 0 ? w : diff < 0 ? b : null
      if (winner) halted.add(winner)
      if (winner !== w) losers.add(w)
      if (winner !== b) losers.add(b)
      clashes.push({ at: winner === b ? bTo : wTo, pieces: [w.piece, b.piece], winner: winner?.side ?? null })
    }
    for (const r of living) board[r.at] = 0
    for (const r of living) {
      const next = intents.get(r)
      if (next !== undefined || losers.has(r)) revoke(r.piece, r.at)
      if (next !== undefined && Math.abs(r.piece) === Pawn) reset = true
      if (losers.has(r)) {
        r.alive = false
        captures.push({ at: next ?? r.at, piece: r.piece })
        continue
      }
      if (next !== undefined) {
        const target = board[next]
        if (target) { revoke(target, next); captures.push({ at: next, piece: target }) }
        steps.push({ from: r.at, to: next, piece: r.piece })
        r.at = next
        r.index++
      }
      board[r.at] = r.piece
      if (halted.has(r)) r.halted = true
    }
    if (captures.length) reset = true
    if (record) round.ticks.push({ board: board.slice(), clashes, captures, steps, remaining: remaining(runners) })
  }
  for (const r of runners) {
    if (r.alive && r.promotion && Math.abs(r.piece) === Pawn && rank(r.at) === (r.piece > 0 ? 7 : 0)) {
      board[r.at] = sign(r.side) * r.promotion
    }
  }
  if (record && round.ticks.length) round.ticks[round.ticks.length - 1].board = board.slice()
  const next = { board, turn: 'white' as const, castle, ep: -1, quiet: reset ? 0 : position.quiet + 1 }
  return { next, round }
}
export function create(position = initialPosition()): State {
  return {
    version: VERSION, position, round: 0, pending: { white: null, black: null },
    privateRevisions: { white: 0, black: 0 }, history: [], counts: { [boardKey(position)]: 1 },
    drawOffer: null, end: null,
  }
}
function outcome(pos: Position, counts: Record<string, number>): End | null {
  const white = pos.board.includes(King), black = pos.board.includes(-King)
  if (!white && !black) return { winner: null, reason: 'both-kings' }
  if (!white || !black) return { winner: white ? 'white' : 'black', reason: 'king' }
  if (pos.board.filter(Boolean).length === 2) return { winner: null, reason: 'bare' }
  if (pos.quiet >= 50) return { winner: null, reason: 'quiet' }
  if (counts[boardKey(pos)] >= 3) return { winner: null, reason: 'repeat' }
  if (!orders(pos, 'white').length && !orders(pos, 'black').length) return { winner: null, reason: 'blocked' }
  return null
}
export const canOrder = (state: State, side: Side) => !state.end && !state.pending[side] && orders(state.position, side).length > 0
export function view(s: State, viewer: Side): View {
  return { version: VERSION, position: s.position, viewer, round: s.round, pending: s.pending[viewer],
    canOrder: canOrder(s, viewer), history: s.history, drawOffer: s.drawOffer, end: s.end }
}
export const revision = (state: State, side: Side, visible: number) => visible - state.privateRevisions[opposite(side)]
export function apply(state: State, action: Command, side: Side): State {
  if (state.end) throw new Error('finished')
  if (action.kind === 'resign') return { ...state, end: { winner: opposite(side), reason: 'resign' }, pending: { white: null, black: null } }
  if (action.kind === 'offer-draw') {
    if (state.drawOffer) throw new Error('draw already offered')
    return { ...state, drawOffer: side }
  }
  if (action.kind === 'accept-draw') {
    if (state.drawOffer !== opposite(side)) throw new Error('no draw offer')
    return { ...state, end: { winner: null, reason: 'agreement' }, pending: { white: null, black: null } }
  }
  if (action.kind !== 'order' || state.pending[side] || !orders(state.position, side).some(o => o.mode === action.mode && sameMove(o.move, action.move))) throw new Error('invalid order')
  const other = opposite(side)
  const pending = { ...state.pending, [side]: action }
  if (!pending[other] && orders(state.position, other).length > 0) {
    return { ...state, pending, privateRevisions: { ...state.privateRevisions, [side]: state.privateRevisions[side] + 1 } }
  }
  const number = state.round + 1, { next, round } = resolve(state.position, pending, number)
  const key = boardKey(next), counts = { ...state.counts, [key]: (state.counts[key] ?? 0) + 1 }
  return { ...state, position: next, round: number, pending: { white: null, black: null },
    history: [...state.history.slice(-19), round], counts, drawOffer: null, end: outcome(next, counts) }
}

function validPosition(pos: Position) {
  return pos && Array.isArray(pos.board) && pos.board.length === 64 && pos.board.every(piece => Number.isInteger(piece) && Math.abs(piece) <= King)
    && Number.isInteger(pos.castle) && pos.castle >= 0 && pos.castle <= 15 && Number.isInteger(pos.quiet) && pos.quiet >= 0
}
export function valid(value: unknown): value is State {
  const s = value as State
  return !!s && s.version === VERSION && validPosition(s.position) && Number.isSafeInteger(s.round)
    && !!s.pending && !!s.privateRevisions && !!s.counts && Array.isArray(s.history)
}
export function validView(value: unknown): value is View {
  const s = value as View
  return !!s && s.version === VERSION && sides.includes(s.viewer) && validPosition(s.position) && Array.isArray(s.history)
}
