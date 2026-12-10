import {
  Bishop, King, Knight, Pawn, Queen, Rook, file, initialPosition,
  opposite, promotions, rank, sameMove, sign, square,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export type { Move, Position, Side }
export const VERSION = 'two-faced@1'
export type Command = { kind: 'move'; move: Move } | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type End = {
  reason: 'checkmate' | 'stalemate' | 'bare-kings' | 'repetition' | 'quiet' | 'resign' | 'agreement'
  winner: Side | null
}
export type Entry = { ply: number; side: Side; move: Move; piece: number; captured: number; check: boolean }
export type State = {
  version: typeof VERSION; position: Position; ply: number; log: Entry[]
  end: End | null; drawOffer: Side | null; repetition: Record<string, number>
}

export const isLight = (at: number) => (file(at) + rank(at)) % 2 === 1
const orthogonal = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const diagonal = [[1, 1], [-1, -1], [1, -1], [-1, 1]]
const radial = [...orthogonal, ...diagonal]
const leaps = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]]

function paths(at: number, directions: number[][], limit: number): number[][] {
  const result: number[][] = []
  for (const [dx, dy] of directions) {
    const ray: number[] = []
    let x = file(at), y = rank(at)
    for (let distance = 1; distance <= limit; distance++) {
      x += dx
      y += dy
      if (x < 0 || x >= 8 || y < 0 || y >= 8) break
      ray.push(y * 8 + x)
    }
    if (ray.length) result.push(ray)
  }
  return result
}

// Each subarray is one line of sight. A blocker only stops its own line.
function attackPaths(at: number, piece: number): number[][] {
  const light = isLight(at)
  switch (Math.abs(piece)) {
    case Pawn: {
      const dy = Math.sign(piece)
      return paths(at, light ? [[-1, dy], [1, dy]] : [[0, dy]], 1)
    }
    case Knight: return light ? paths(at, leaps, 1) : paths(at, orthogonal, 7)
    case Bishop: return light ? paths(at, diagonal, 7) : paths(at, leaps, 1)
    case Rook: return light ? paths(at, orthogonal, 7) : [...paths(at, orthogonal, 1), ...paths(at, diagonal, 2)]
    case Queen: return light ? paths(at, radial, 7) : [...paths(at, radial, 2), ...paths(at, leaps, 1)]
    case King: return paths(at, radial, 1)
    default: return []
  }
}

const pattern = Array.from({ length: 64 }, (_, at) =>
  Array.from({ length: 13 }, (_, index) => {
    const piece = index - King
    const attacks = attackPaths(at, piece)
    const attackMask = new Uint8Array(64)
    for (const ray of attacks) for (const to of ray) attackMask[to] = 1
    let quietOnly: number[] = []
    if (Math.abs(piece) === Pawn) {
      const dy = Math.sign(piece)
      quietOnly = paths(at, isLight(at) ? [[0, dy]] : [[-1, dy], [1, dy]], 1).flat()
    } else if (Math.abs(piece) === Bishop && isLight(at)) {
      quietOnly = paths(at, orthogonal, 1).flat()
    }
    return { attacks, attackMask, quietOnly }
  }),
)
const incoming = Array.from({ length: 64 }, (_, target) =>
  [...paths(target, radial, 7), ...paths(target, leaps, 1)],
)

/** Geometric attacks include the first occupied square, even if defended or pinned. */
export function reach(board: number[], from: number): number[] {
  const cells: number[] = []
  for (const ray of pattern[from][board[from] + King].attacks) {
    for (const to of ray) {
      cells.push(to)
      if (board[to]) break
    }
  }
  return cells
}

export function attacked(board: number[], target: number, by: Side): boolean {
  const color = sign(by)
  for (const line of incoming[target]) {
    for (const from of line) {
      const piece = board[from]
      if (!piece) continue
      if (piece * color > 0 && pattern[from][piece + King].attackMask[target]) return true
      break
    }
  }
  return false
}

export function checked(pos: Position, side: Side = pos.turn): boolean {
  const king = pos.board.indexOf(sign(side) * King)
  return king < 0 || attacked(pos.board, king, opposite(side))
}

const castles = [
  { king: 4, rook: 7, through: 5, to: 6, right: 1, empty: [5, 6] },
  { king: 4, rook: 0, through: 3, to: 2, right: 2, empty: [1, 2, 3] },
  { king: 60, rook: 63, through: 61, to: 62, right: 4, empty: [61, 62] },
  { king: 60, rook: 56, through: 59, to: 58, right: 8, empty: [57, 58, 59] },
  // Existing saves keep their original king on d8 and its original castle routes.
  { king: 59, rook: 63, through: 60, to: 61, right: 4, empty: [60, 61, 62] },
  { king: 59, rook: 56, through: 58, to: 57, right: 8, empty: [57, 58] },
]
const cornerRight = new Uint8Array(64)
for (const castle of castles) cornerRight[castle.rook] = castle.right

function appendMove(moves: Move[], from: number, to: number, kind: number) {
  if (kind === Pawn && (rank(to) === 0 || rank(to) === 7)) {
    for (const promotion of promotions) moves.push({ from, to, promotion })
  } else moves.push({ from, to })
}

export function pseudoFrom(pos: Position, from: number): Move[] {
  const { board } = pos
  const piece = board[from], kind = Math.abs(piece)
  const { attacks, quietOnly } = pattern[from][piece + King]
  const moves: Move[] = []
  for (const ray of attacks) {
    for (const to of ray) {
      const target = board[to]
      if (target * piece <= 0 && Math.abs(target) !== King && (target || kind !== Pawn)) {
        appendMove(moves, from, to, kind)
      }
      if (target) break
    }
  }
  for (const to of quietOnly) if (!board[to]) appendMove(moves, from, to, kind)
  if (kind === King && pos.castle) {
    const side = piece > 0 ? 'white' : 'black'
    for (const route of castles) {
      if (route.king !== from || !(route.right & pos.castle) || board[route.rook] !== Math.sign(piece) * Rook) continue
      if (route.empty.some(at => board[at]) || checked(pos, side)) continue
      const transit = board.slice()
      transit[from] = 0
      transit[route.through] = piece
      if (!attacked(transit, route.through, opposite(side))) moves.push({ from, to: route.to })
    }
  }
  return moves
}

/** Apply a previously generated move, including both pieces of a castle. */
export function play(pos: Position, move: Move): Position {
  const { from, to, promotion } = move
  const board = pos.board.slice(), piece = board[from], target = board[to]
  board[from] = 0
  board[to] = promotion ? Math.sign(piece) * promotion : piece
  let castle = pos.castle
  if (Math.abs(piece) === King) {
    castle &= piece > 0 ? ~3 : ~12
    if (Math.abs(from - to) === 2) {
      const route = castles.find(candidate => candidate.king === from && candidate.to === to)!
      board[route.through] = board[route.rook]
      board[route.rook] = 0
    }
  }
  if (Math.abs(piece) === Rook) castle &= ~cornerRight[from]
  if (Math.abs(target) === Rook) castle &= ~cornerRight[to]
  return { board, turn: opposite(pos.turn), ep: -1, castle, quiet: Math.abs(piece) === Pawn || target ? 0 : pos.quiet + 1 }
}

function* generate(pos: Position): Generator<Move> {
  const color = sign(pos.turn)
  for (let from = 0; from < 64; from++) {
    if (pos.board[from] * color <= 0) continue
    for (const move of pseudoFrom(pos, from)) {
      if (!checked(play(pos, move), pos.turn)) yield move
    }
  }
}
export const legalMoves = (pos: Position) => Array.from(generate(pos))
export const hasLegalMove = (pos: Position) => !generate(pos).next().done
export const moves = (state: State): Move[] => state.end ? [] : legalMoves(state.position)
export const actions = (state: State): Command[] => moves(state).map(move => ({ kind: 'move', move }))

export function positionKey(pos: Position): string {
  return VERSION + '/' + pos.board.map(piece => 'kqrbnp.PNBRQK'[piece + King]).join('') + '/' + pos.turn[0] + '/' + pos.castle
}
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

export function positionFrom(pieces: Record<string, number>, turn: Side = 'white', castle = 0): Position {
  const board = new Array<number>(64).fill(0)
  for (const [key, piece] of Object.entries(pieces)) {
    if (!/^[a-h][1-8]$/.test(key) || !Number.isInteger(piece) || Math.abs(piece) > King) throw new Error('invalidSquareOrPiece')
    board[square(key)] = piece
  }
  return { board, turn, castle, ep: -1, quiet: 0 }
}
export const startPosition = initialPosition
export function create(position: Position = startPosition()): State {
  const pos = { ...position, board: position.board.slice() }
  if (!validPosition(pos)) throw new Error('invalidPosition')
  return {
    version: VERSION, position: pos, ply: 0, log: [], drawOffer: null,
    end: adjudicate(pos, 1), repetition: { [positionKey(pos)]: 1 },
  }
}
/** Trusted caller must pass a move from moves(state) on this same state. */
export function advance(state: State, move: Move): State {
  const { position: before } = state, position = play(before, move)
  const key = positionKey(position)
  const ply = state.ply + 1
  const entry: Entry = { ply, side: before.turn, move: { ...move }, piece: before.board[move.from],
    captured: before.board[move.to], check: checked(position) }
  // An irreversible move makes every earlier position unreachable. Bound the
  // ledger copied into bot branches and durable saves without losing a draw.
  const irreversible = position.quiet === 0 || position.castle !== before.castle
  const count = irreversible ? 1 : (state.repetition[key] ?? 0) + 1
  const repetition = irreversible ? { [key]: 1 } : { ...state.repetition, [key]: count }
  const end = adjudicate(position, count)
  const drawOffer = !end && state.drawOffer === before.turn ? state.drawOffer : null
  return { version: VERSION, position, ply, log: [...state.log, entry], repetition, drawOffer, end }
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
    const pos = state.position
    if (pos.board[move.from] * sign(actor) <= 0 || !pseudoFrom(pos, move.from).some(candidate => sameMove(candidate, move))) return false
    return !checked(play(pos, move), actor)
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

function validPosition(pos: unknown): pos is Position {
  if (!record(pos) || !sideValue(pos.turn) || !Array.isArray(pos.board) || pos.board.length !== 64
    || !pos.board.every(piece => boundedInt(piece, -King, King)) || !boundedInt(pos.castle, 0, 15) || pos.ep !== -1
    || !boundedInt(pos.quiet, 0, Number.MAX_SAFE_INTEGER)) return false
  const board = pos.board
  if (board.filter(piece => piece === King).length !== 1 || board.filter(piece => piece === -King).length !== 1) return false
  const rights = pos.castle as number
  return [1, 2, 4, 8].every(right => !(rights & right) || castles.some(route => {
    const color = right < 4 ? 1 : -1
    return route.right === right && board[route.king] === color * King && board[route.rook] === color * Rook
  }))
}
const endings: End['reason'][] = ['checkmate', 'stalemate', 'bare-kings', 'repetition', 'quiet', 'resign', 'agreement']
export function valid(value: unknown): value is State {
  if (!record(value) || value.version !== VERSION || !validPosition(value.position) || !record(value.repetition)
    || !boundedInt(value.ply, 0, Number.MAX_SAFE_INTEGER) || (value.drawOffer !== null && !sideValue(value.drawOffer))
    || !Array.isArray(value.log) || value.log.length !== value.ply) return false
  const end = value.end
  if (end !== null && (!record(end) || !endings.includes(end.reason as End['reason']) ||
    (['checkmate', 'resign'].includes(String(end.reason)) ? !sideValue(end.winner) : end.winner !== null))) return false
  return boundedInt(value.repetition[positionKey(value.position)], 1, 3)
    && Object.values(value.repetition).every(count => boundedInt(count, 1, 3))
    && value.log.every((entry, i) => record(entry) && entry.ply === i + 1 && sideValue(entry.side)
      && moveShape(entry.move) && boundedInt(entry.piece, -King, King) && entry.piece !== 0
      && boundedInt(entry.captured, -Queen, Queen) && typeof entry.check === 'boolean')
}
