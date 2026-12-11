import {
  Bishop, King, Knight, Pawn, Rook, file, initialPosition, opposite, play, pseudo, rank,
  reach, sameMove, sign, square,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position as ChessPosition, Side } from '@chess-2/engine-sdk/geometry'

export const VERSION = 'right-of-passage@1'
export const Envoy = King
export const REFILL_ROUNDS = 10
const refillPlies = 2 * REFILL_ROUNDS
const quietLimit = 100
export const gates: Record<Side, readonly number[]> = {
  white: [square('b8'), square('g8')],
  black: [square('b1'), square('g1')],
}
type Supply = Record<Side, number>
type Reason = 'gate' | 'stalemate' | 'repetition' | 'quiet' | 'agreement' | 'resign'
export type End = { winner: Side | null; reason: Reason }
export type Position = Omit<ChessPosition, 'castle'>
export type Command = { kind: 'move'; move: Move } | { kind: 'offer-draw' | 'accept-draw' | 'resign' }
export type Entry = {
  side: Side
  move: Move
  piece: number
  captured: number
  pass: boolean
  refill: boolean
}
export type State = {
  version: typeof VERSION
  position: Position
  passes: Supply
  ply: number
  history: Entry[]
  repetition: Record<string, number>
  drawOffer: Side | null
  end: End | null
}

const isSide = (input: unknown): input is Side => input === 'white' || input === 'black'
const record = (input: unknown): input is Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input)
const integer = (input: unknown, min: number, max = Number.MAX_SAFE_INTEGER): input is number =>
  typeof input === 'number' && Number.isSafeInteger(input) && input >= min && input <= max
const isPiece = (input: unknown): input is number =>
  integer(input, -Envoy, Envoy) && Math.abs(input) !== 5
const isOrdinary = (piece: number) => piece !== 0 && Math.abs(piece) !== Envoy
const isPromotion = (kind: unknown) => kind === Rook || kind === Bishop || kind === Knight
function validMove(input: unknown): input is Move {
  return record(input) && Object.keys(input).every(key => key === 'from' || key === 'to' || key === 'promotion') &&
    integer(input.from, 0, 63) && integer(input.to, 0, 63) && input.from !== input.to &&
    (input.promotion === undefined || isPromotion(input.promotion))
}

export function startPosition(): Position {
  const { board, turn, ep, quiet } = initialPosition()
  board[square('d1')] = 0
  board[square('d8')] = 0
  return { board, turn, ep, quiet }
}

export function positionFrom(pieces: Record<string, number>, turn: Side = 'white'): Position {
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) {
    if (!/^[a-h][1-8]$/.test(at) || !isPiece(piece)) throw new Error('invalidSquareOrPiece')
    board[square(at)] = piece
  }
  return { board, turn, ep: -1, quiet: 0 }
}

function validPosition(input: unknown): input is Position {
  if (!record(input) || !isSide(input.turn) || !integer(input.ep, -1, 63) || !integer(input.quiet, 0, quietLimit) ||
    !Array.isArray(input.board) || input.board.length !== 64) return false
  const { board, ep, turn } = input
  if (![...board].every((piece, at) => isPiece(piece) &&
    (Math.abs(piece) !== Pawn || (rank(at) > 0 && rank(at) < 7)))) return false
  if (board.filter(piece => piece === Envoy).length !== 1 || board.filter(piece => piece === -Envoy).length !== 1) return false
  if (board.filter(piece => piece > 0).length > 15 || board.filter(piece => piece < 0).length > 15) return false
  return ep === -1 || (input.quiet === 0 && !board[ep] &&
    rank(ep) === (turn === 'white' ? 5 : 2) && board[ep - 8 * sign(turn)] === -Pawn * sign(turn))
}

export function envoySquare(position: Position, side: Side) {
  return position.board.indexOf(sign(side) * Envoy)
}

export function gateControlled(position: Position, at: number, attacker: Side) {
  const color = sign(attacker)
  // The shared geometry stops a ray at the first piece, including either envoy.
  return position.board.some((piece, from) => piece * color > 0 && isOrdinary(piece) &&
    reach(position.board, from).includes(at))
}

export function usedPass(position: Position, move: Move) {
  return Math.abs(position.board[move.from]) === Envoy &&
    (Math.abs(file(move.from) - file(move.to)) === 2 || Math.abs(rank(move.from) - rank(move.to)) === 2)
}

export function moves(state: Pick<State, 'position' | 'passes' | 'end'>): Move[] {
  if (state.end) return []
  const { position, passes } = state
  const { board, turn } = position
  // Use classic movement and obstruction, then remove royal captures and queen promotion.
  const available = pseudo({ ...position, castle: 0 }, false).filter(({ from, to, promotion }) =>
    (promotion === undefined || isPromotion(promotion)) &&
    (Math.abs(board[from]) === Envoy ? !board[to] : Math.abs(board[to]) !== Envoy))
  if (!passes[turn]) return available
  const from = envoySquare(position, turn)
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = file(from) + 2 * dx
    const y = rank(from) + 2 * dy
    if (x < 0 || x > 7 || y < 0 || y > 7) continue
    const to = y * 8 + x
    const across = board[(from + to) / 2]
    if (!board[to] && across * sign(turn) < 0 && isOrdinary(across)) available.push({ from, to })
  }
  return available
}

function effectiveEp({ board, turn, ep }: Position) {
  if (ep === -1) return -1
  const onRank = ep - sign(turn) * 8
  const pawn = Pawn * sign(turn)
  const neighbor = (offset: number) => file(onRank) + offset >= 0 && file(onRank) + offset <= 7 &&
    board[onRank + offset] === pawn
  return neighbor(-1) || neighbor(1) ? ep : -1
}

export function positionKey({ position, passes, ply }: Pick<State, 'position' | 'passes' | 'ply'>) {
  const pieces = position.board.map(piece => 'kqrbnp.PNBRQK'[piece + 6]).join('')
  return [pieces, position.turn, effectiveEp(position), passes.white, passes.black, ply % refillPlies].join('/')
}

export function completedRefillRounds(ply: number) {
  return Math.floor((ply % refillPlies) / 2)
}

function adjudicate(state: State, occurrences: number): End | null {
  const { position } = state
  const { turn } = position
  const at = envoySquare(position, turn)
  if (gates[turn].includes(at) && !gateControlled(position, at, opposite(turn))) {
    return { winner: turn, reason: 'gate' }
  }
  if (occurrences >= 3) return { winner: null, reason: 'repetition' }
  if (position.quiet >= quietLimit) return { winner: null, reason: 'quiet' }
  if (!moves(state).length) return { winner: null, reason: 'stalemate' }
  return null
}

export function create(position: Position = startPosition(), options: { passes?: Supply; ply?: number } = {}): State {
  if (!validPosition(position)) throw new Error('invalidPosition')
  const ply = options.ply ?? (position.turn === 'white' ? 0 : 1)
  const passes = options.passes ?? { white: 1, black: 1 }
  if (!validTurn(ply, position.turn) || !validSupply(passes, ply)) throw new Error('invalidPassSupply')
  const state: State = {
    version: VERSION, position: { ...position, board: position.board.slice() }, ply, passes: { ...passes },
    history: [], drawOffer: null, end: null, repetition: {},
  }
  state.repetition[positionKey(state)] = 1
  state.end = adjudicate(state, 1)
  return state
}

export function actions(state: State): Command[] {
  return moves(state).map(move => ({ kind: 'move', move }))
}

function capturedPiece(position: Position, move: Move) {
  const piece = position.board[move.from]
  return Math.abs(piece) === Pawn && move.to === position.ep && file(move.from) !== file(move.to)
    ? position.board[move.to - sign(position.turn) * 8] : position.board[move.to]
}

/** Advance with a move produced by moves(state). Player commands go through apply. */
export function advance(state: State, move: Move): State {
  const before = state.position
  const side = before.turn
  const pass = usedPass(before, move)
  const captured = capturedPiece(before, move)
  let position: Position
  if (pass) {
    // The horizontal jump uses the king's geometry code, which would otherwise move a rook.
    const board = before.board.slice()
    board[move.to] = board[move.from]
    board[move.from] = 0
    position = { board, turn: opposite(side), ep: -1, quiet: before.quiet + 1 }
  } else {
    const { board, turn, ep, quiet } = play({ ...before, castle: 0 }, move)
    position = { board, turn, ep, quiet }
  }
  const ply = state.ply + 1
  const refill = ply % refillPlies === 0
  const passes = { ...state.passes }
  if (pass) passes[side]--
  if (refill) {
    passes.white++
    passes.black++
  }
  const history = [...state.history, { side, move, piece: before.board[move.from], captured, pass, refill }]
  const next = {
    ...state, position, ply, history, passes, drawOffer: state.drawOffer === side ? side : null,
    repetition: position.quiet === 0 ? {} : { ...state.repetition },
  }
  const key = positionKey(next)
  const count = (next.repetition[key] ?? 0) + 1
  next.repetition[key] = count
  next.end = adjudicate(next, count)
  return next
}

export function accepts(state: State, input: unknown, actor: Side): input is Command {
  if (state.end || !record(input) || !isSide(actor)) return false
  if (input.kind === 'move') {
    const move = input.move
    return Object.keys(input).every(key => key === 'kind' || key === 'move') &&
      actor === state.position.turn && validMove(move) && moves(state).some(candidate => sameMove(candidate, move))
  }
  if (Object.keys(input).some(key => key !== 'kind')) return false
  if (input.kind === 'offer-draw') return state.drawOffer === null
  if (input.kind === 'accept-draw') return state.drawOffer === opposite(actor)
  return input.kind === 'resign'
}

export function apply(state: State, command: Command, actor: Side): State {
  if (!accepts(state, command, actor)) return state
  if (command.kind === 'offer-draw') return { ...state, drawOffer: actor }
  if (command.kind === 'accept-draw') return { ...state, drawOffer: null, end: { winner: null, reason: 'agreement' } }
  if (command.kind === 'resign') return { ...state, drawOffer: null, end: { winner: opposite(actor), reason: 'resign' } }
  if (command.kind !== 'move') return state
  const { from, to, promotion } = command.move
  return advance(state, promotion === undefined ? { from, to } : { from, to, promotion })
}

function validTurn(ply: unknown, turn: Side): ply is number {
  return integer(ply, 0) && ply % 2 === (turn === 'white' ? 0 : 1)
}
function validSupply(input: unknown, ply: number): input is Supply {
  const max = 1 + Math.floor(ply / refillPlies)
  return record(input) && integer(input.white, 0, max) && integer(input.black, 0, max)
}
function validEnd(input: unknown) {
  return input === null || (record(input) &&
    ((isSide(input.winner) && (input.reason === 'gate' || input.reason === 'resign')) ||
    (input.winner === null && ['stalemate', 'repetition', 'quiet', 'agreement'].some(reason => reason === input.reason))))
}
function validEntry(input: unknown): input is Entry {
  return record(input) && isSide(input.side) && validMove(input.move) && isPiece(input.piece) &&
    input.piece * sign(input.side) > 0 && isPiece(input.captured) && Math.abs(input.captured) !== Envoy &&
    input.captured * sign(input.side) <= 0 && typeof input.pass === 'boolean' && typeof input.refill === 'boolean'
}

export function valid(input: unknown): input is State {
  if (!record(input) || input.version !== VERSION || !validPosition(input.position) ||
    !validTurn(input.ply, input.position.turn) || !validSupply(input.passes, input.ply) ||
    !Array.isArray(input.history) || input.history.length > input.ply || ![...input.history].every(validEntry) ||
    (input.drawOffer !== null && !isSide(input.drawOffer)) || !validEnd(input.end) || !record(input.repetition)) return false
  const ply = input.ply
  const history: Entry[] = input.history
  if (!history.every((entry, index) => {
    const moveNumber = ply - history.length + index + 1
    return entry.side === (moveNumber % 2 === 1 ? 'white' : 'black') && entry.refill === (moveNumber % refillPlies === 0)
  })) return false
  const counts = Object.values(input.repetition)
  return counts.length <= input.position.quiet + 1 && counts.every(count => integer(count, 1, 3)) &&
    Object.hasOwn(input.repetition, positionKey({ position: input.position, passes: input.passes, ply }))
}
