import {
  King, Pawn, file, initialPosition, opposite, play, pseudo, rank, reach, sameMove, sign,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export const VERSION = 'veil@1'
export const LIMIT = 240
export type Command = { kind: 'move'; move: Move } | { kind: 'scout'; center: number }
  | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type End = { winner: Side | null; reason: 'king' | 'limit' | 'blocked' | 'agreement' | 'resign' }
type CellMemory = { piece: number; ply: number }
type Intel = {
  memory: CellMemory[]
  charges: number
  progress: number
  center: number | null
  ep: number
  privateRevisions: number
}
export type Entry = {
  ply: number
  side: Side
  from?: number
  to?: number
  arrived?: number
  loss?: { piece: number; at: number }
  attempted?: number
  rook?: { from?: number; to?: number }
}
export type View = {
  version: typeof VERSION
  viewer: Side
  turn: Side
  ply: number
  board: (number | null)[]
  memory: (CellMemory | null)[]
  scout: number | null
  charges: number
  progress: number
  castle: number
  ep: number
  log: Entry[]
  drawOffer: Side | null
  end: End | null
}
export type State = {
  version: typeof VERSION
  position: Position
  ply: number
  intel: Record<Side, Intel>
  logs: Record<Side, Entry[]>
  drawOffer: Side | null
  end: End | null
}
const sides = ['white', 'black'] as const
const onBoard = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0 && Number(n) < 64
const pieceNumber = (n: unknown): n is number => Number.isInteger(n) && Math.abs(Number(n)) <= King
const enemy = (piece: number, side: Side) => piece * sign(side) < 0

export const areas = Array.from({ length: 64 }, (_, center) =>
  Array.from({ length: 64 }, (_, at) => at)
    .filter(at => Math.max(Math.abs(file(at) - file(center)), Math.abs(rank(at) - rank(center))) <= 1),
)
function visible(board: number[], side: Side, center: number | null): Set<number> {
  const cells = new Set<number>(center === null ? [] : areas[center])
  for (let at = 0; at < 64; at++) {
    if (board[at] * sign(side) <= 0) continue
    cells.add(at)
    for (const cell of reach(board, at)) cells.add(cell)
  }
  return cells
}
function observe(state: State, side: Side, cells: Set<number>) {
  for (const at of cells) state.intel[side].memory[at] = { piece: state.position.board[at], ply: state.ply }
}

export function create(position = initialPosition(), known = true): State {
  const memory = () => position.board.map(piece => ({
    piece: known ? piece : 0, ply: known ? 0 : -1,
  }))
  const intel = (): Intel => ({ memory: memory(), charges: 2, progress: 0, center: null, ep: -1, privateRevisions: 0 })
  const state: State = {
    version: VERSION, position, ply: 0, intel: { white: intel(), black: intel() },
    logs: { white: [], black: [] }, drawOffer: null, end: null,
  }
  for (const side of sides) observe(state, side, visible(position.board, side, null))
  return state
}

export function view(state: State, viewer: Side): View {
  const intel = state.intel[viewer], pos = state.position
  const cells = visible(pos.board, viewer, intel.center)
  return {
    version: VERSION, viewer, turn: pos.turn, ply: state.ply,
    board: pos.board.map((piece, at) => cells.has(at) ? piece : null),
    memory: intel.memory.map((seen, at) => !cells.has(at) && enemy(seen.piece, viewer) ? seen : null),
    scout: intel.center, charges: intel.charges, progress: intel.progress,
    castle: pos.castle & (viewer === 'white' ? 3 : 12), ep: intel.ep,
    log: state.logs[viewer], drawOffer: state.drawOffer, end: state.end,
  }
}
export function mapPosition(map: View): Position {
  const board = map.board.map(piece => piece ?? 0)
  // Seeing both ends of a double step establishes the pawn's location for this reply.
  if (map.ep >= 0) board[map.ep - 8 * sign(map.viewer)] = -sign(map.viewer) * Pawn
  return { board, turn: map.viewer, castle: map.castle, ep: map.ep, quiet: 0 }
}
export function moves(map: View): Move[] {
  return map.viewer === map.turn && !map.end ? pseudo(mapPosition(map), false) : []
}
export function actions(map: View): Command[] {
  if (map.viewer !== map.turn || map.end) return []
  const result: Command[] = moves(map).map(move => ({ kind: 'move', move }))
  if (map.charges > 0 && map.scout === null) {
    for (let center = 0; center < 64; center++) result.push({ kind: 'scout', center })
  }
  return result
}
function appendEntry(state: State, side: Side, actor: Side, before: Set<number>, after: Set<number>, move?: Move, actual?: Move) {
  const own = side === actor
  const log: Entry = { side: actor, ply: state.ply + 1 }
  if (actual && before.has(actual.from)) log.from = actual.from
  if (actual && after.has(actual.to)) {
    log.to = actual.to
    log.arrived = state.position.board[actual.from]
    if (actual.promotion) log.arrived = sign(actor) * actual.promotion
  }
  if (own && move && actual?.to !== move.to) log.attempted = move.to
  if (own && move && !actual) {
    log.from = move.from
    log.to = move.from
  }
  if (actual) {
    const mover = Math.abs(state.position.board[actual.from])
    const passed = mover === Pawn && actual.to === state.position.ep && file(actual.from) !== file(actual.to)
    const at = passed ? actual.to - 8 * sign(actor) : actual.to
    const piece = state.position.board[at]
    if (piece && (!own || before.has(at) || passed)) log.loss = { piece, at }
    if (mover === King && Math.abs(actual.to - actual.from) === 2) {
      const rookFrom = actual.from + (actual.to > actual.from ? 3 : -4)
      const rookTo = (actual.from + actual.to) / 2
      if (before.has(rookFrom) || after.has(rookTo)) log.rook = {
        ...(before.has(rookFrom) ? { from: rookFrom } : {}),
        ...(after.has(rookTo) ? { to: rookTo } : {}),
      }
    }
  }
  state.logs[side].push(log)
}
function finishTurn(state: State, ordered?: Move): State {
  const pos = state.position, me = pos.turn, them = opposite(me)
  const intel = state.intel[me], theirs = state.intel[them]
  const before = {
    [me]: visible(pos.board, me, intel.center),
    [them]: visible(pos.board, them, theirs.center),
  } as Record<Side, Set<number>>
  let actual = ordered
  if (ordered && Math.abs(pos.board[ordered.from]) === Pawn && file(ordered.from) === file(ordered.to)) {
    const one = ordered.from + 8 * sign(me)
    if (pos.board[one]) actual = undefined
    else if (pos.board[ordered.to]) actual = { from: ordered.from, to: one }
  }
  const next = actual ? play(pos, actual) : { ...pos, turn: them, ep: -1 }
  const after = {
    [me]: visible(next.board, me, intel.center),
    [them]: visible(next.board, them, theirs.center),
  } as Record<Side, Set<number>>
  for (const side of sides) appendEntry(state, side, me, before[side], after[side], ordered, actual)
  if (actual && intel.center === null && intel.charges < 2 && ++intel.progress === 4) {
    intel.charges++
    intel.progress = 0
  }
  theirs.ep = actual && next.ep >= 0 && before[them].has(actual.from) && after[them].has(actual.to) ? next.ep : -1
  intel.ep = -1
  state.position = next
  state.ply++
  for (const side of sides) observe(state, side, after[side])
  theirs.center = null
  if (state.drawOffer === them) state.drawOffer = null
  if (!next.board.includes(sign(them) * King)) state.end = { winner: me, reason: 'king' }
  else if (state.ply >= LIMIT) state.end = { winner: null, reason: 'limit' }
  else if (!theirs.charges && !moves(view(state, them)).length) state.end = { winner: null, reason: 'blocked' }
  return state
}

export function apply(state: State, command: Command, actor = state.position.turn): State {
  if (state.end) throw new Error('finished')
  if (command.kind === 'resign') return { ...state, end: { winner: opposite(actor), reason: 'resign' } }
  if (command.kind === 'offer-draw') {
    if (state.drawOffer) throw new Error('unavailable')
    return { ...state, drawOffer: actor }
  }
  if (command.kind === 'accept-draw') {
    if (state.drawOffer !== opposite(actor)) throw new Error('unavailable')
    return { ...state, end: { winner: null, reason: 'agreement' } }
  }
  if (actor !== state.position.turn) throw new Error('wrong turn')
  const map = view(state, actor)
  if (command.kind === 'move') {
    if (!moves(map).some(move => sameMove(move, command.move))) throw new Error('illegal move')
    return finishTurn(structuredClone(state), command.move)
  }
  if (command.kind !== 'scout' || !onBoard(command.center) || map.charges < 1 || map.scout !== null) throw new Error('illegal scout')
  const next = structuredClone(state), intel = next.intel[actor]
  intel.charges--
  intel.center = command.center
  observe(next, actor, visible(next.position.board, actor, command.center))
  if (!moves(view(next, actor)).length) return finishTurn(next)
  intel.privateRevisions++
  return next
}
export function revision(state: State, side: Side, overall: number) {
  return overall - state.intel[opposite(side)].privateRevisions
}
export function valid(value: unknown): value is State {
  if (!value || typeof value !== 'object') return false
  const s = value as State
  return s.version === VERSION && !!s.position && sides.includes(s.position.turn)
    && Array.isArray(s.position.board) && s.position.board.length === 64 && s.position.board.every(pieceNumber)
    && Number.isInteger(s.ply) && s.ply >= 0 && s.ply <= LIMIT && !!s.intel && !!s.logs
    && sides.every(side => {
      const info = s.intel[side]
      return !!info && [0, 1, 2].includes(info.charges) && [0, 1, 2, 3].includes(info.progress)
        && (info.center === null || onBoard(info.center)) && (info.ep === -1 || onBoard(info.ep))
        && Number.isSafeInteger(info.privateRevisions) && info.privateRevisions >= 0
        && Array.isArray(info.memory) && info.memory.length === 64 && Array.isArray(s.logs[side]) && s.logs[side].length === s.ply
    })
}
export function validView(value: unknown): value is View {
  if (!value || typeof value !== 'object') return false
  const map = value as View
  return map.version === VERSION && sides.includes(map.viewer) && sides.includes(map.turn)
    && Array.isArray(map.board) && map.board.length === 64 && map.board.every(p => p === null || pieceNumber(p))
    && Array.isArray(map.memory) && map.memory.length === 64 && Array.isArray(map.log)
}
