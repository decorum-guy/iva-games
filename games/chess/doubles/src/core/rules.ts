import {
  King, Knight, Pawn, Queen, Rook, checked, file, initialPosition,
  opposite, play as ordinaryMove, pseudo, rank, sameMove, sign, square,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position as BoardPosition, Side } from '@chess-2/engine-sdk/geometry'

export { checked, reach, attacked } from '@chess-2/engine-sdk/geometry'
export type { Move, Side }
export const VERSION = 'doubles@1'
export const stakes = ['queen-pawn', 'rook-pawn', 'queen-knight'] as const
export type Stake = (typeof stakes)[number]
export type Pair = { id: number; white: number; black: number }
export interface Position extends BoardPosition { pairs: Pair[] }
export type Command = { kind: 'move'; move: Move } | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type End = {
  reason: 'checkmate' | 'stalemate' | 'bare-kings' | 'repetition' | 'quiet' | 'resign' | 'agreement'
  winner: Side | null
}
type Located = { at: number; piece: number }
export type Loss = Located & { reason: 'capture' | 'twin' }
export type Preview = { victim: Located | null; twin: Located | null; mutual: boolean }
export type Entry = {
  ply: number; side: Side; move: Move; piece: number; captured: number; check: boolean; losses: Loss[]
}
export type State = {
  version: typeof VERSION; position: Position; initialPairs: Pair[]; ply: number; log: Entry[]
  end: End | null; drawOffer: Side | null; repetition: Record<string, number>
}
type DrawIndex = (upper: number) => number

function boundedDraw(next: () => number): DrawIndex {
  return upper => {
    const limit = 0x100000000 - 0x100000000 % upper
    let value: number
    do { value = next() } while (value >= limit)
    return value % upper
  }
}
function seededDraw(seed: number): DrawIndex {
  let n = seed >>> 0
  return boundedDraw(() => {
    n = (n + 0x6d2b79f5) >>> 0
    let t = Math.imul(n ^ (n >>> 15), n | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return (t ^ (t >>> 14)) >>> 0
  })
}
const secureDraw = boundedDraw(() => crypto.getRandomValues(new Uint32Array(1))[0])
const costs = [0, 1, 3, 3, 5, 9]
const stakeKinds: Record<Stake, [number, number]> = {
  'queen-pawn': [Queen, Pawn], 'rook-pawn': [Rook, Pawn], 'queen-knight': [Queen, Knight],
}
export function startPosition(source: number | DrawIndex = secureDraw, stake?: Stake): Position {
  const pos = initialPosition()
  const draw = typeof source === 'number' ? seededDraw(source) : source
  const choose = <T>(items: T[]): T => {
    const at = draw(items.length)
    if (!Number.isInteger(at) || at < 0 || at >= items.length) throw new RangeError('invalidDraw')
    return items[at]
  }
  const [expensive, cheap] = stakeKinds[stake ?? choose([...stakes])]
  const free = new Set(pos.board.flatMap((piece, at) => piece && Math.abs(piece) !== King ? [at] : []))
  const take = (piece: number) => choose([...free].filter(at => pos.board[at] === piece))
  const pairs: Pair[] = []
  function link(white: number, black: number) {
    pairs.push({ id: pairs.length + 1, white, black })
    free.delete(white)
    free.delete(black)
  }
  link(take(expensive), take(-cheap))
  link(take(cheap), take(-expensive))
  let pawnPairs = 0
  while (pairs.length < 6) {
    const eligible: [number, number][] = []
    for (const white of free) {
      const kind = pos.board[white]
      if (kind < 0 || (kind === Pawn && pawnPairs === 2)) continue
      for (const black of free) if (costs[kind] === costs[-pos.board[black]]) eligible.push([white, black])
    }
    const [white, black] = choose(eligible)
    if (pos.board[white] === Pawn) pawnPairs++
    link(white, black)
  }
  return { ...pos, pairs }
}

export function positionFrom(pieces: Record<string, number>, turn: Side = 'white', castle = 0,
  pairs: ReadonlyArray<readonly [string, string]> = [], ep = -1): Position {
  const board = new Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) {
    if (!/^[a-h][1-8]$/.test(at) || !Number.isInteger(piece) || Math.abs(piece) > King) throw new Error('invalidSquareOrPiece')
    board[square(at)] = piece
  }
  return { board, turn, castle, ep, quiet: 0, pairs: pairs.map(([white, black], index) =>
    ({ id: index + 1, white: square(white), black: square(black) })) }
}

/** Before-move locations let the UI highlight both real pieces, including an en-passant victim. */
export function preview(pos: Position, move: Move): Preview {
  const mover = pos.board[move.from]
  const passing = Math.abs(mover) === Pawn && pos.ep === move.to && !pos.board[move.to] && file(move.from) !== file(move.to)
  const at = passing ? move.to - 8 * Math.sign(mover) : move.to
  const piece = pos.board[at]
  if (!piece) return { victim: null, twin: null, mutual: false }
  const side = piece > 0 ? 'white' : 'black'
  const pair = pos.pairs.find(p => p[side] === at)
  const partner = pair?.[opposite(side)]
  const twin = partner === undefined ? null : { at: partner, piece: pos.board[partner] }
  return { victim: { at, piece }, twin, mutual: twin?.at === move.from }
}

const rights: Record<number, number> = { 0: 2, 7: 1, 56: 8, 63: 4 }
function transition(pos: Position, move: Move, effects: Preview): Position {
  const next = ordinaryMove(pos, move)
  const side = pos.turn, enemy = opposite(side)
  const { victim, twin, mutual } = effects
  if (twin) {
    next.board[mutual ? move.to : twin.at] = 0
    if (Math.abs(twin.piece) === Rook) next.castle &= ~(rights[twin.at] ?? 0)
  }
  const castle = Math.abs(pos.board[move.from]) === King && Math.abs(move.from - move.to) === 2
  const rookFrom = castle ? (move.to > move.from ? move.from + 3 : move.from - 4) : -1
  const rookTo = (move.from + move.to) / 2
  const pairs = pos.pairs.flatMap(pair => {
    if (victim && pair[enemy] === victim.at) return []
    if (pair[side] === move.from) return [{ ...pair, [side]: move.to }]
    if (pair[side] === rookFrom) return [{ ...pair, [side]: rookTo }]
    return [pair]
  })
  return { ...next, pairs }
}
export const play = (pos: Position, move: Move) => transition(pos, move, preview(pos, move))

// Suppress the normal four promotion choices if the moving pawn will disappear.
export function pseudoMoves(pos: Position): Move[] {
  return pseudo(pos).flatMap(move => {
    if (!move.promotion || !preview(pos, move).mutual) return [move]
    return move.promotion === Queen ? [{ from: move.from, to: move.to }] : []
  })
}
export function legalMoves(pos: Position): Move[] {
  return pseudoMoves(pos).filter(move => !checked(play(pos, move), pos.turn))
}
export function hasLegalMove(pos: Position): boolean {
  return pseudoMoves(pos).some(move => !checked(play(pos, move), pos.turn))
}
export const moves = (state: State): Move[] => state.end ? [] : legalMoves(state.position)
export const actions = (state: State): Command[] => moves(state).map(move => ({ kind: 'move', move }))

function epKey(pos: Position): number {
  const { ep, board, turn } = pos
  if (ep === -1) return -1
  const dir = sign(turn)
  const victim = ep - dir * 8
  if (board[ep] || board[victim] !== -dir * Pawn) return -1
  for (const from of [victim - 1, victim + 1]) {
    if (rank(from) === rank(victim) && board[from] === dir * Pawn && !checked(play(pos, { from, to: ep }), turn)) return ep
  }
  return -1
}
export function positionKey(pos: Position): string {
  const links = pos.pairs.map(pair => pair.white * 64 + pair.black).sort((a, b) => a - b)
  return [VERSION, pos.board.map(piece => 'kqrbnp.PNBRQK'[piece + King]).join(''), pos.turn[0],
    pos.castle, epKey(pos), links.join(',')].join('/')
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

export function create(input: number | Position = startPosition()): State {
  const position = typeof input === 'number' ? startPosition(input) : input
  if (!validPosition(position)) throw new Error('invalidPosition')
  const pairs = position.pairs.map(pair => ({ ...pair }))
  const pos = { ...position, board: position.board.slice(), pairs }
  return {
    version: VERSION, position: pos, initialPairs: pairs.map(pair => ({ ...pair })), ply: 0, log: [], drawOffer: null,
    end: adjudicate(pos, 1), repetition: { [positionKey(pos)]: 1 },
  }
}
/** Trusted caller must pass a move from moves(state) on this same state. */
export function advance(state: State, move: Move): State {
  const before = state.position
  const effects = preview(before, move)
  const position = transition(before, move, effects)
  const key = positionKey(position)
  const ply = state.ply + 1
  const losses: Loss[] = []
  if (effects.victim) losses.push({ ...effects.victim, reason: 'capture' })
  if (effects.twin) losses.push({ ...effects.twin, at: effects.mutual ? move.to : effects.twin.at, reason: 'twin' })
  const entry: Entry = { ply, side: before.turn, move: { ...move }, piece: before.board[move.from],
    captured: effects.victim?.piece ?? 0, losses, check: checked(position) }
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

function validPairs(data: unknown, board?: number[]): data is Pair[] {
  if (!Array.isArray(data) || data.length > 6) return false
  const used = new Set<number>(), ids = new Set<number>()
  for (const pair of data) {
    if (!record(pair) || !boundedInt(pair.id, 1, 6) || !boundedInt(pair.white, 0, 63) || !boundedInt(pair.black, 0, 63)) return false
    const { id, white, black } = pair as Pair
    if (ids.has(id) || white === black || used.has(white) || used.has(black)) return false
    if (board && (board[white] <= 0 || board[white] >= King || board[black] >= 0 || board[black] <= -King)) return false
    ids.add(id)
    used.add(white)
    used.add(black)
  }
  return true
}
function validPosition(pos: unknown): pos is Position {
  if (!record(pos) || !sideValue(pos.turn) || !Array.isArray(pos.board) || pos.board.length !== 64
    || !pos.board.every(piece => boundedInt(piece, -King, King)) || !boundedInt(pos.castle, 0, 15) || !boundedInt(pos.ep, -1, 63)
    || !boundedInt(pos.quiet, 0, Number.MAX_SAFE_INTEGER) || !validPairs(pos.pairs, pos.board)) return false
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
    || !validPairs(value.initialPairs) || !boundedInt(value.ply, 0, Number.MAX_SAFE_INTEGER)
    || (value.drawOffer !== null && !sideValue(value.drawOffer)) || !Array.isArray(value.log) || value.log.length !== value.ply) return false
  const end = value.end
  if (end !== null && (!record(end) || !endings.includes(end.reason as End['reason']) ||
    (['checkmate', 'resign'].includes(String(end.reason)) ? !sideValue(end.winner) : end.winner !== null))) return false
  return boundedInt(value.repetition[positionKey(value.position)], 1, 3)
    && Object.values(value.repetition).every(count => boundedInt(count, 1, 3))
    && value.log.every((entry, i) => record(entry) && entry.ply === i + 1 && sideValue(entry.side)
      && moveShape(entry.move) && boundedInt(entry.piece, -King, King) && entry.piece !== 0
      && boundedInt(entry.captured, -Queen, Queen) && typeof entry.check === 'boolean'
      && Array.isArray(entry.losses) && entry.losses.length <= 2 && entry.losses.every((loss, n) =>
        record(loss) && loss.reason === (n === 0 ? 'capture' : 'twin') && boundedInt(loss.at, 0, 63)
        && boundedInt(loss.piece, -Queen, Queen) && loss.piece !== 0))
}
