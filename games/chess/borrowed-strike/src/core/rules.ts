import {
  Bishop, King, Knight, Pawn, Queen, Rook, boardKey, checked, file, initialPosition,
  opposite, play, pseudo, rank, reach, sameMove, sign, square,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export { checked, play, reach, attacked } from '@chess-2/engine-sdk/geometry'
export type { Move, Position, Side }
export const VERSION = 'borrowed-strike@1'
export type Command = { kind: 'move'; move: Move } | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type End = {
  reason: 'checkmate' | 'stalemate' | 'bare-kings' | 'repetition' | 'quiet' | 'resign' | 'agreement'
  winner: Side | null
}
export type Entry = {
  ply: number; side: Side; move: Move; piece: number; captured: number; check: boolean; borrowed: boolean
}
export type State = {
  version: typeof VERSION; position: Position; ply: number; log: Entry[]
  end: End | null; drawOffer: Side | null; repetition: Record<string, number>
}

export const isOfficer = (piece: number) => Math.abs(piece) >= Knight && Math.abs(piece) <= Queen
export function borrowed(pos: Position, move: Move): boolean {
  const attacker = pos.board[move.from], victim = pos.board[move.to]
  return attacker * victim < 0 && isOfficer(attacker) && isOfficer(victim)
}

// With fixed geometry a target can be attacked along one unobstructed ray or a
// single jump. This also handles hypothetical replacement pieces for evaluation.
function geometricCapture(board: number[], from: number, to: number, targetType: number): boolean {
  const piece = board[from]
  if (!piece || from === to) return false
  const dx = file(to) - file(from), dy = rank(to) - rank(from)
  const x = Math.abs(dx), y = Math.abs(dy)
  const kind = isOfficer(piece) && isOfficer(targetType) ? Math.abs(targetType) : Math.abs(piece)
  if (kind === Pawn) return x === 1 && dy === Math.sign(piece)
  if (kind === King) return Math.max(x,y) === 1
  if (kind === Knight) return x * y === 2
  const diagonal = x === y, straight = x === 0 || y === 0
  if ((!diagonal && !straight) || (kind === Bishop && !diagonal) || (kind === Rook && !straight)) return false
  const delta = Math.sign(dx) + 8 * Math.sign(dy)
  for (let at = from + delta; at !== to; at += delta) if (board[at]) return false
  return true
}
export function canCapture(pos: Position, from: number, to: number): boolean {
  const piece = pos.board[from], victim = pos.board[to]
  if (!victim) {
    return to === pos.ep && piece === sign(pos.turn) * Pawn && pos.board[to - Math.sign(piece) * 8] === -piece
      && geometricCapture(pos.board, from, to, Pawn)
  }
  return piece * victim < 0 && Math.abs(victim) !== King && geometricCapture(pos.board, from, to, victim)
}
const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1],
  [1,2],[-1,2],[1,-2],[-1,-2],[2,1],[-2,1],[2,-1],[-2,-1]]
// A query starts at the hypothetical victim. Only the first piece on a ray
// can reach it. Knight jumps have a one-square list and skip all blockers.
const incoming = Array.from({ length: 64 }, (_, target) => directions.map(([dx,dy]) => {
  const jump = Math.abs(dx * dy) === 2, diagonal = Boolean(dx && dy)
  const cells: number[] = []
  for (let distance = 1; distance <= (jump ? 1 : 7); distance++) {
    const x = file(target) + dx * distance, y = rank(target) + dy * distance
    if (x < 0 || x >= 8 || y < 0 || y >= 8) break
    cells.push(y * 8 + x)
  }
  return { cells, jump, diagonal, pawnColor: diagonal && !jump ? -dy : 0 }
}))
export function attackersTo(board: number[], target: number, targetType: number, by: Side): number[] {
  const result: number[] = [], color = sign(by), victim = Math.abs(targetType)
  for (const ray of incoming[target]) {
    for (let i = 0; i < ray.cells.length; i++) {
      const from = ray.cells[i], piece = board[from]
      if (!piece) continue
      if (piece * color > 0) {
        const kind = isOfficer(piece) && isOfficer(victim) ? victim : Math.abs(piece)
        if (ray.jump ? kind === Knight : kind === Queen || kind === (ray.diagonal ? Bishop : Rook)
          || (i === 0 && (kind === King || (kind === Pawn && ray.pawnColor === color)))) result.push(from)
      }
      break
    }
  }
  return result
}
/** Squares crossed by an ordinary or borrowed ray. A jump has just two endpoints. */
export function capturePath(pos: Position, move: Move): number[] {
  const { from, to } = move
  const dx = file(to) - file(from), dy = rank(to) - rank(from)
  const kind = Math.abs(borrowed(pos, move) ? pos.board[to] : pos.board[from])
  if (kind === Knight || from === to || (dx && dy && Math.abs(dx) !== Math.abs(dy))) return [from, to]
  const step = Math.sign(dx) + 8 * Math.sign(dy)
  const result: number[] = [from]
  for (let at = from + step; at !== to; at += step) result.push(at)
  return [...result, to]
}
export function pseudoMoves(pos: Position): Move[] {
  // Retain every ordinary quiet move, castle, promotion and pawn/king capture.
  const result = pseudo(pos).filter(move => !borrowed(pos, move))
  const color = sign(pos.turn)
  for (let to = 0; to < 64; to++) {
    const victim = pos.board[to]
    if (victim * color >= 0 || !isOfficer(victim)) continue
    // Officers' capture geometries are symmetric. Search outwards from the
    // victim using its own type. Blockers are evaluated on the original board.
    for (const from of reach(pos.board, to)) {
      const attacker = pos.board[from]
      if (attacker * color > 0 && isOfficer(attacker)) result.push({ from, to })
    }
  }
  return result
}
export const legalMoves = (pos: Position) => pseudoMoves(pos).filter(move => !checked(play(pos, move), pos.turn))
export const hasLegalMove = (pos: Position) => pseudoMoves(pos).some(move => !checked(play(pos, move), pos.turn))
export const moves = (state: State): Move[] => state.end ? [] : legalMoves(state.position)
export const actions = (state: State): Command[] => moves(state).map(move => ({ kind: 'move', move }))
// An en-passant move uses ordinary pawn geometry and ordinary king safety in this game.
export const positionKey = (pos: Position) => VERSION + '/' + boardKey(pos)

export function searchKey(state: State): string {
  return JSON.stringify([positionKey(state.position), state.position.quiet, state.drawOffer, state.end,
    Object.entries(state.repetition).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)])
}
function adjudicate(pos: Position, repetitions: number): End | null {
  if (!hasLegalMove(pos)) {
    if (checked(pos)) return { winner: opposite(pos.turn), reason: 'checkmate' }
    return { winner: null, reason: 'stalemate' }
  }
  if (pos.board.every(piece => !piece || Math.abs(piece) === King)) return { winner: null, reason: 'bare-kings' }
  if (repetitions >= 3) return { winner: null, reason: 'repetition' }
  if (pos.quiet >= 100) return { winner: null, reason: 'quiet' }
  return null
}


export const startPosition = initialPosition
export function positionFrom(pieces: Record<string, number>, turn: Side = 'white', castle = 0, ep = -1): Position {
  const board = new Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) {
    if (!/^[a-h][1-8]$/.test(at) || !Number.isInteger(piece) || Math.abs(piece) > King) throw new Error('invalidSquareOrPiece')
    board[square(at)] = piece
  }
  return { board, turn, castle, ep, quiet: 0 }
}
export function create(position: Position = startPosition()): State {
  if (!validPosition(position)) throw new Error('invalidPosition')
  const pos = { ...position, board: position.board.slice() }
  return { version: VERSION, position: pos, ply: 0, log: [], drawOffer: null,
    end: adjudicate(pos, 1), repetition: { [positionKey(pos)]: 1 } }
}
export function capturedAt(pos: Position, move: Move): number {
  const piece = pos.board[move.from]
  return Math.abs(piece) === Pawn && pos.ep === move.to && file(move.from) !== file(move.to) && !pos.board[move.to]
    ? move.to - Math.sign(piece) * 8 : move.to
}
/** Trusted caller must pass a move from moves(state) on this same state. */
export function advance(state: State, move: Move): State {
  const before = state.position, position = play(before, move)
  const ply = state.ply + 1, key = positionKey(position)
  const entry: Entry = { ply, side: before.turn, move: { ...move }, piece: before.board[move.from],
    captured: before.board[capturedAt(before,move)], borrowed: borrowed(before,move), check: checked(position) }
  const irreversible = position.quiet === 0 || position.castle !== before.castle
  const count = irreversible ? 1 : (state.repetition[key] ?? 0) + 1
  const repetition = irreversible ? { [key]: 1 } : { ...state.repetition, [key]: count }
  const end = adjudicate(position, count)
  const drawOffer = !end && state.drawOffer === before.turn ? state.drawOffer : null
  return { ...state, position, ply, log: [...state.log, entry], repetition, drawOffer, end }
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const sideValue = (value: unknown): value is Side => value === 'white' || value === 'black'
const boundedInt = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const moveShape = (move: unknown): move is Move => record(move) && boundedInt(move.from, 0, 63) && boundedInt(move.to, 0, 63)
  && Object.keys(move).every(key => ['from', 'to', 'promotion'].includes(key))
  && (!('promotion' in move) || boundedInt(move.promotion, Knight, Queen))

export function accepts(state: State, command: unknown, actor: Side = state.position.turn): command is Command {
  if (state.end || !sideValue(actor) || !record(command)) return false
  if (command.kind === 'move') {
    const { move } = command
    if (actor !== state.position.turn || Object.keys(command).length !== 2 || !moveShape(move)) return false
    return pseudoMoves(state.position).some(candidate => sameMove(candidate, move)) && !checked(play(state.position, move), actor)
  }
  if (Object.keys(command).length !== 1) return false
  if (command.kind === 'offer-draw') return state.drawOffer === null
  if (command.kind === 'accept-draw') return state.drawOffer === opposite(actor)
  return command.kind === 'resign'
}
export function apply(state: State, command: Command, actor: Side = state.position.turn): State {
  if (!accepts(state, command, actor)) throw new Error('illegalCommand')
  switch (command.kind) {
    case 'move': return advance(state, command.move)
    case 'offer-draw': return { ...state, drawOffer: actor }
    case 'accept-draw': return { ...state, drawOffer: null, end: { reason: 'agreement', winner: null } }
    case 'resign': return { ...state, drawOffer: null, end: { reason: 'resign', winner: opposite(actor) } }
  }
}

const rights: Record<number, number> = { 0: 2, 7: 1, 56: 8, 63: 4 }
function validPosition(pos: unknown): pos is Position {
  if (!record(pos) || !sideValue(pos.turn) || !Array.isArray(pos.board) || pos.board.length !== 64
    || !pos.board.every(piece => boundedInt(piece, -King, King)) || !boundedInt(pos.castle, 0, 15) || !boundedInt(pos.ep, -1, 63)
    || !boundedInt(pos.quiet, 0, Number.MAX_SAFE_INTEGER)) return false
  const board = pos.board, dir = sign(pos.turn), ep = pos.ep as number
  if (ep >= 0 && (board[ep] || rank(ep) !== (dir === 1 ? 5 : 2) || board[ep - 8 * dir] !== -dir * Pawn)) return false
  if (board.filter(piece => piece === King).length !== 1 || board.filter(piece => piece === -King).length !== 1) return false
  return Object.entries(rights).every(([corner, mask]) => {
    if (!((pos.castle as number) & mask)) return true
    const white = Number(corner) < 8
    return board[white ? 4 : 60] === (white ? King : -King) && board[Number(corner)] === (white ? Rook : -Rook)
  })
}
const endings: End['reason'][] = ['checkmate', 'stalemate', 'bare-kings', 'repetition', 'quiet', 'resign', 'agreement']
export function valid(value: unknown): value is State {
  if (!record(value) || value.version !== VERSION || !validPosition(value.position) || !record(value.repetition)
    || !boundedInt(value.ply, 0, Number.MAX_SAFE_INTEGER)
    || (value.drawOffer !== null && !sideValue(value.drawOffer)) || !Array.isArray(value.log) || value.log.length !== value.ply) return false
  const end = value.end
  if (end !== null && (!record(end) || !endings.includes(end.reason as End['reason']) ||
    (['checkmate', 'resign'].includes(String(end.reason)) ? !sideValue(end.winner) : end.winner !== null))) return false
  return boundedInt(value.repetition[positionKey(value.position)], 1, 3)
    && Object.values(value.repetition).every(count => boundedInt(count, 1, 3))
    && value.log.every((entry, i) => record(entry) && entry.ply === i + 1 && sideValue(entry.side)
      && moveShape(entry.move) && boundedInt(entry.piece, -King, King) && entry.piece !== 0
      && boundedInt(entry.captured, -Queen, Queen) && typeof entry.check === 'boolean'
      && typeof entry.borrowed === 'boolean')
}
