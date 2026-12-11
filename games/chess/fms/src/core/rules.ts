import {
  Bishop, King, Knight, Pawn, Rook, boardKey, checked, file, initialPosition,
  legalMoves, opposite, play, rank, sameMove, sign, square,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export const profiles = ['standard','sponsor'] as const
export type Profile = typeof profiles[number]
export const VERSION = 'fms@1'
export const sites: Record<Side, readonly number[]> = {
  white: [square('c5'), square('f5')], black: [square('f4'), square('c4')],
}
export const PERMIT = 1, MOVED = 2, HIRED = 4
export type Files = Record<number, number>
export type End = {
  winner: Side | null
  reason: 'mate' | 'plan' | 'stalemate' | 'material' | 'quiet' | 'repetition' | 'agreement' | 'resign'
}
export type Command = { kind: 'move'; move: Move } | { kind: 'offer-draw' | 'accept-draw' | 'resign' }
export type Entry = {
  side: Side
  move: Move
  captured: number
  transfer: 'step' | 'swap' | null
  issued: boolean
  instant: boolean
  signed: number[]
  filed: number[]
  blocked: number[]
}
export type State = {
  version: typeof VERSION
  profile: Profile
  position: Position
  files: Files
  filled: number[]
  pending: number[]
  queue: number | null
  ply: number
  history: Entry[]
  repetition: Record<string, number>
  drawOffer: Side | null
  end: End | null
}
// Counterfactuals are passed by the offline runner, never by saved or network commands.
export type Features = { swap: boolean; queue: boolean; sponsor?: boolean }
export const full: Features = { swap: true, queue: true }

const enhanced: Features = { ...full, sponsor: true }
export const rulesFor = (s: Pick<State, 'profile'>) => s.profile === 'sponsor' ? enhanced : full
export function diagram(pieces: Record<string, number>, turn: Side = 'white'): Position {
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) {
    if (!/^[a-h][1-8]$/.test(at)) throw Error('Bad square ' + at)
    board[square(at)] = piece
  }
  return { board, turn, castle: 0, ep: -1, quiet: 0 }
}

const diagonal = [[1, 1], [-1, 1], [1, -1], [-1, -1]]
const straight = [[0, 1], [1, 0], [0, -1], [-1, 0]]
export function sees(board: number[], at: number, piece: number) {
  for (const [dx, dy] of Math.abs(piece) === Bishop ? diagonal : straight) {
    for (let x = file(at) + dx, y = rank(at) + dy; x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += dy) {
      const current = board[y * 8 + x]
      if (current === piece) return true
      if (current) break
    }
  }
  return false
}
type Bureau = Pick<State, 'files' | 'filled' | 'position' | 'profile'>
export function office(s: Bureau, at: number, side: Side, rules: Features = rulesFor(s)) {
  const { board } = s.position, color = sign(side)
  if (s.files[at] & PERMIT && sees(board, at, color * Rook)) return 'rook'
  if (rules.sponsor) {
    for (const dx of [-1,1]) {
      const back = at - color * 8 + dx
      if (board[back] === color * Pawn && s.files[back] && !(s.files[back] & HIRED)) return 'team'
    }
  }
  return null
}
export function ready(state: Bureau, at: number, side: Side, rules: Features = rulesFor(state)) {
  const board = state.position.board
  return board[at] === Pawn * sign(side) && !(state.files[at] & HIRED) &&
    !state.filled.includes(at) && sites[side].includes(at) && !!office(state, at, side, rules)
}
export function score(state: Pick<State, 'filled'>, side: Side) {
  return sites[side].filter(at => state.filled.includes(at)).length
}
export function sideways(position: Position, move: Move) {
  return Math.abs(position.board[move.from]) === Pawn && rank(move.from) === rank(move.to)
}
function relocate(position: Position, { from, to }: Move): Position {
  const board = position.board.slice()
  board[from] = position.board[to]
  board[to] = position.board[from]
  return { board, turn: opposite(position.turn), ep: -1, castle: position.castle, quiet: 0 }
}
export function moves(state: State, features: Features = rulesFor(state)): Move[] {
  if (state.end) return []
  const { position, files } = state
  const { board, turn } = position
  const color = sign(turn)
  const result = legalMoves(position)
  for (const key of Object.keys(files)) {
    const from = Number(key)
    if (!(files[from] & PERMIT) || files[from] & MOVED || board[from] !== color * Pawn) continue
    for (const to of [from - 1, from + 1]) {
      if (rank(from) !== rank(to)) continue
      const partner = board[to] * color
      if (partner && !(features.swap && (partner === Knight || partner === Bishop))) continue
      const move = { from, to }
      if (!checked(relocate(position, move), turn)) result.push(move)
    }
  }
  return result
}
export function positionKey(state: State) {
  return [state.profile, boardKey(state.position), JSON.stringify(state.files), state.filled.join('.'),
    state.pending.join('.'), state.queue ?? '-'].join('/')
}

function insufficient(board: number[]) {
  let knights = 0, bishops = 0, color = -1
  for (let at = 0; at < 64; at++) {
    const kind = Math.abs(board[at])
    if (!kind || kind === King) continue
    if (kind === Knight) knights++
    else if (kind === Bishop) {
      const tile = (rank(at) + file(at)) % 2
      if (color !== -1 && color !== tile) return false
      bishops++
      color = tile
    } else return false
  }
  return !knights || knights + bishops === 1
}
function settle(state: State, features: Features) {
  const { position } = state
  const key = positionKey(state)
  const count = state.repetition[key] = (state.repetition[key] ?? 0) + 1
  const noMoves = !moves(state, features).length
  if (noMoves && checked(position)) return { winner: opposite(position.turn), reason: 'mate' } as const
  for (const side of [opposite(position.turn), position.turn]) {
    if (score(state, side) === 2) return { winner: side, reason: 'plan' } as const
  }
  const reason = noMoves ? 'stalemate' : insufficient(position.board) ? 'material' :
    count >= 3 ? 'repetition' : position.quiet >= 100 ? 'quiet' : null
  return reason ? { winner: null, reason } as End : null
}
type Setup = Partial<Pick<State, 'files' | 'filled' | 'pending' | 'queue' | 'profile'>>
export function create(position: Position = initialPosition(), setup: Setup = {}): State {
  const state: State = {
    version: VERSION, profile: setup.profile ?? profiles[0], position, files: { ...setup.files }, filled: [...(setup.filled ?? [])].sort((a,b) => a-b),
    pending: setup.pending?.slice() ?? [], queue: setup.queue ?? null,
    history: [], drawOffer: null, end: null, ply: 0, repetition: {},
  }
  state.end = settle(state, rulesFor(state))
  return state
}

export function advance(state: State, move: Move, features: Features = rulesFor(state)): State {
  const before = state.position, { from, to } = move
  const side = before.turn, color = sign(side)
  const pawn = before.board[from] === Pawn * color
  const lateral = sideways(before, move)
  const position = lateral ? relocate(before, move) : play(before, move)
  const takenAt = !lateral && pawn && to === before.ep ? to - 8 * color : to
  const captured = lateral ? 0 : before.board[takenAt]
  const files = { ...state.files }
  delete files[from]
  delete files[takenAt]
  const issued = pawn && !move.promotion && !(state.files[from] & PERMIT) && sees(position.board, to, Bishop * color)
  if (pawn && !move.promotion && (issued || state.files[from])) {
    files[to] = (state.files[from] | (issued ? PERMIT : 0)) | (lateral ? MOVED : 0)
  }
  const next: State = {
    ...state, position, files, ply: state.ply + 1, filled: state.filled.slice(), pending: [],
    queue: features.queue && captured && state.pending.includes(takenAt) ? takenAt : null,
    drawOffer: state.drawOffer === side ? side : null,
    repetition: !position.quiet ? {} : { ...state.repetition },
  }
  const instant = features.queue && state.queue === to && !!captured && !!(state.files[from] & PERMIT) &&
    !(files[to] & HIRED) && (features.sponsor === true || ready(next, to, side, features))
  const entry: Entry = {
    side, move, captured, issued, instant, signed: [], filed: [], blocked: [],
    transfer: lateral ? before.board[to] ? 'swap' : 'step' : null,
  }
  // Checkmate comes before hiring. Delay adjudication of old applications if the reply wins immediately.
  const mate = checked(position) && !moves(next, features).length
  function hire(at: number) {
    entry.signed.push(at)
    files[at] |= HIRED
    next.filled.push(at)
  }
  if (!mate) {
    if (instant) hire(to)
    if (score(next, side) < 2) {
      for (const at of state.pending) {
        if (ready(next, at, position.turn, features)) hire(at)
        else if (at !== takenAt) entry.blocked.push(at)
      }
    }
    next.filled.sort((a,b) => a-b)
    if (score(next, side) < 2 && score(next, position.turn) < 2) {
      next.pending = sites[side].filter(at => ready(next, at, side, features))
      entry.filed = next.pending
    }
  }
  next.history = [...state.history, entry]
  next.end = settle(next, features)
  return next
}
export function actions(state: State): Command[] {
  return moves(state).map(move => ({ kind: 'move', move }))
}
function record(input: unknown): input is Record<string, unknown> {
  return !!input && typeof input === 'object' && !Array.isArray(input)
}
function cleanMove(input: unknown): input is Move {
  return record(input) && Object.keys(input).every(k => ['from','to','promotion'].includes(k)) &&
    Number.isInteger(input.from) && Number.isInteger(input.to) &&
    (input.promotion === undefined || Number.isInteger(input.promotion))
}
export function accepts(state: State, input: unknown, actor: Side, features: Features = rulesFor(state)): input is Command {
  if (state.end || !record(input) || (actor !== 'white' && actor !== 'black')) return false
  if (input.kind === 'move') {
    const move = input.move
    return state.position.turn === actor && Object.keys(input).length === 2 && cleanMove(move) &&
      moves(state, features).some(m => sameMove(m, move))
  }
  if (Object.keys(input).length !== 1) return false
  if (input.kind === 'offer-draw') return state.drawOffer === null
  if (input.kind === 'accept-draw') return state.drawOffer === opposite(actor)
  return input.kind === 'resign'
}
export function apply(state: State, command: Command, actor: Side, features: Features = rulesFor(state)): State {
  if (!accepts(state, command, actor, features)) return state
  if (command.kind === 'move') return advance(state, command.move, features)
  if (command.kind === 'offer-draw') return { ...state, drawOffer: actor }
  if (command.kind === 'accept-draw') return { ...state, end: { reason: 'agreement', winner: null }, drawOffer: null }
  return { ...state, end: { winner: opposite(actor), reason: 'resign' }, drawOffer: null }
}

// Only games from the normal start can be persisted. Derive every document again on load.
export function valid(input: unknown): input is State {
  if (!record(input) || input.version !== VERSION || !Array.isArray(input.history) ||
      input.history.length !== input.ply || input.history.length > 20000 ||
      ![null, 'white', 'black'].includes(input.drawOffer as Side)) return false
  if (input.profile !== 'standard' && input.profile !== 'sponsor') return false
  let replay = create(undefined, { profile: input.profile })
  for (const item of input.history) {
    if (!record(item) || !cleanMove(item.move)) return false
    const next = apply(replay, {kind: 'move', move: item.move}, replay.position.turn)
    if (next === replay) return false
    replay = next
  }
  replay.drawOffer = input.drawOffer as Side | null
  if (!replay.end && !replay.drawOffer && record(input.end)) {
    const winner = input.end.winner
    if (winner === 'white' || winner === 'black') replay = apply(replay, { kind: 'resign' }, opposite(winner))
    else if (winner === null) replay.end = { reason: 'agreement', winner: null }
  }
  return (Object.keys(replay) as (keyof State)[]).every(k => JSON.stringify(replay[k]) === JSON.stringify(input[k]))
}
