import {
  Bishop, King, Knight, Pawn, Queen, Rook, file, initialPosition, opposite, play, pseudo, rank,
  reach, sameMove, sign, square,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position as ChessPosition, Side } from '@chess-2/engine-sdk/geometry'

export const VERSION = 'right-of-passage@1'
const VARIANT_VERSION = 'right-of-passage@2'
export const MATCH_VERSION = 'right-of-passage@3'
export const BASE_PERMIT_VERSION = 'right-of-passage@4'
export const profiles = ['standard', 'permit', 'reserve'] as const
export type Profile = typeof profiles[number]
export const PERMIT_COST = 2
export type BasePermitCost = 3 | 4
export const BASE_PERMIT_COST: BasePermitCost = 3
export const DEPORTATION_COST = 5
export type MatchRules = { queens: boolean; deportationAfter: 20 | 40 | null }
export const currentMatchRules: Readonly<MatchRules> = { queens: true, deportationAfter: 40 }
export const RESERVE_OPENS_AT = 40
export const reserveGate: Record<Side, number> = { white: square('d7'), black: square('d2') }
export const Envoy = King
export const REFILL_ROUNDS = 10
const refillPlies = 2 * REFILL_ROUNDS
export const FIRST_DEPORTATION_ROUND = (DEPORTATION_COST - 1) * REFILL_ROUNDS
const quietLimit = 100
export const gates: Record<Side, readonly number[]> = {
  white: [square('b8'), square('g8')],
  black: [square('b1'), square('g1')],
}
type Supply = Record<Side, number>
type Reason = 'gate' | 'permit-exit' | 'reserve-exit' | 'stalemate' | 'repetition' | 'quiet' | 'agreement' | 'resign'
export type End = { winner: Side | null; reason: Reason }
export type Position = Omit<ChessPosition, 'castle'>
export type PassageMove = Move & { priorityEntry?: true; deportation?: true }
type Variant =
  | { profile: 'standard'; permitCost: BasePermitCost; pending: Side | null }
  | { profile: 'permit'; pending: Side | null }
  | { profile: 'reserve'; entered: Record<Side, boolean> }
export type Command = { kind: 'move'; move: PassageMove } | { kind: 'offer-draw' | 'accept-draw' | 'resign' }
export type Entry = {
  side: Side
  move: PassageMove
  piece: number
  captured: number
  pass: boolean
  refill: boolean
}
export type State = {
  version: typeof VERSION | typeof VARIANT_VERSION | typeof MATCH_VERSION | typeof BASE_PERMIT_VERSION
  rules?: MatchRules
  variant?: Variant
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
const isPiece = (input: unknown, queens: boolean): input is number =>
  integer(input, -Envoy, Envoy) && (queens || Math.abs(input) !== Queen)
const isOrdinary = (piece: number) => piece !== 0 && Math.abs(piece) !== Envoy
const isPromotion = (kind: unknown, queens: boolean) =>
  kind === Rook || kind === Bishop || kind === Knight || (queens && kind === Queen)
export const isProfile = (input: unknown): input is Profile => profiles.some(profile => profile === input)
export const profileOf = (state: Pick<State, 'variant'>): Profile => state.variant?.profile ?? 'standard'
export const permitPrice = ({ variant }: Pick<State, 'variant'>) =>
  variant?.profile === 'standard' ? variant.permitCost : variant?.profile === 'permit' ? PERMIT_COST : undefined
export const pendingPermit = ({ variant }: Pick<State, 'variant'>) => variant && 'pending' in variant ? variant.pending : null
export const reserveOpen = (state: Pick<State, 'variant' | 'ply'>) =>
  state.variant?.profile === 'reserve' && state.ply >= RESERVE_OPENS_AT
export const openGates = (state: Pick<State, 'variant' | 'ply'>, side: Side): readonly number[] =>
  reserveOpen(state) ? [...gates[side], reserveGate[side]] : gates[side]
export const enteredReserve = (state: Pick<State, 'variant'>, side: Side) =>
  state.variant?.profile === 'reserve' && state.variant.entered[side]
export const deportationOpen = ({ rules, ply }: Pick<State, 'rules' | 'ply'>) =>
  typeof rules?.deportationAfter === 'number' && ply >= rules.deportationAfter
export const samePassageMove = (a: PassageMove, b: PassageMove) =>
  sameMove(a, b) && a.priorityEntry === b.priorityEntry && a.deportation === b.deportation

function validMove(input: unknown, queens: boolean): input is PassageMove {
  return record(input) && Object.keys(input).every(key => ['from', 'to', 'promotion', 'priorityEntry', 'deportation'].includes(key)) &&
    (input.priorityEntry === undefined || input.priorityEntry === true) &&
    (input.deportation === undefined || (input.deportation === true && !input.priorityEntry && input.promotion === undefined)) &&
    integer(input.from, 0, 63) && integer(input.to, 0, 63) && input.from !== input.to &&
    (input.promotion === undefined || isPromotion(input.promotion, queens))
}

export function startPosition(queens = false): Position {
  const { board, turn, ep, quiet } = initialPosition()
  if (!queens) {
    board[square('d1')] = 0
    board[square('d8')] = 0
  }
  return { board, turn, ep, quiet }
}

export function positionFrom(pieces: Record<string, number>, turn: Side = 'white'): Position {
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) {
    if (!/^[a-h][1-8]$/.test(at) || !isPiece(piece, true)) throw new Error('invalidSquareOrPiece')
    board[square(at)] = piece
  }
  return { board, turn, ep: -1, quiet: 0 }
}

function validPosition(input: unknown, queens: boolean): input is Position {
  if (!record(input) || !isSide(input.turn) || !integer(input.ep, -1, 63) || !integer(input.quiet, 0, quietLimit) ||
    !Array.isArray(input.board) || input.board.length !== 64) return false
  const { board, ep, turn } = input
  if (![...board].every((piece, at) => isPiece(piece, queens) &&
    (Math.abs(piece) !== Pawn || (rank(at) > 0 && rank(at) < 7)))) return false
  if (board.filter(piece => piece === Envoy).length !== 1 || board.filter(piece => piece === -Envoy).length !== 1) return false
  const maxPieces = queens ? 16 : 15
  if (board.filter(piece => piece > 0).length > maxPieces || board.filter(piece => piece < 0).length > maxPieces) return false
  return ep === -1 || (input.quiet === 0 && !board[ep] &&
    rank(ep) === (turn === 'white' ? 5 : 2) && board[ep - 8 * sign(turn)] === -Pawn * sign(turn))
}

export function envoySquare(position: Position, side: Side) {
  return position.board.indexOf(sign(side) * Envoy)
}

export function gateThreats(position: Position, at: number, attacker: Side, limit = 2) {
  const color = sign(attacker)
  let count = 0
  // The shared geometry stops a ray at the first piece, including either envoy.
  for (const [from, piece] of position.board.entries()) {
    if (piece * color > 0 && isOrdinary(piece) && reach(position.board, from).includes(at) && ++count === limit) break
  }
  return count
}
export function gateControlled(position: Position, at: number, attacker: Side) {
  return gateThreats(position, at, attacker, 1) !== 0
}

export function usedPass(position: Position, move: Move) {
  return Math.abs(position.board[move.from]) === Envoy &&
    (Math.abs(file(move.from) - file(move.to)) === 2 || Math.abs(rank(move.from) - rank(move.to)) === 2)
}

export function moveCost(state: Pick<State, 'position' | 'variant'>, move: PassageMove) {
  return move.deportation ? DEPORTATION_COST
    : Number(usedPass(state.position, move)) + (move.priorityEntry ? permitPrice(state) ?? 0 : 0)
}
export function moves(state: Pick<State, 'position' | 'passes' | 'end' | 'variant' | 'rules' | 'ply'>): PassageMove[] {
  if (state.end) return []
  const { position, passes } = state
  const { board, turn } = position
  const queens = state.rules?.queens ?? false
  const canDeport = passes[turn] >= DEPORTATION_COST && deportationOpen(state)
  const available: PassageMove[] = []
  for (const move of pseudo({ ...position, castle: 0 }, false)) {
    const { from, to, promotion } = move
    const target = board[to]
    if (Math.abs(target) === Envoy || (promotion !== undefined && !isPromotion(promotion, queens))) continue
    if (Math.abs(board[from]) !== Envoy || !target) available.push(move)
    else if (canDeport) available.push({ ...move, deportation: true })
  }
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
  const price = permitPrice(state)
  if (price !== undefined && passes[turn] >= price) {
    const paid = available.filter(move => move.from === from && !move.deportation && gates[turn].includes(move.to) &&
      passes[turn] >= price + Number(usedPass(position, move)))
    available.push(...paid.map(move => ({ ...move, priorityEntry: true as const })))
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

export function positionKey({ position, passes, ply, variant, rules }: Pick<State, 'position' | 'passes' | 'ply' | 'variant' | 'rules'>) {
  const pieces = position.board.map(piece => 'kqrbnp.PNBRQK'[piece + 6]).join('')
  const key = [pieces, position.turn, effectiveEp(position), passes.white, passes.black, ply % refillPlies,
    ...(rules ? [Number(rules.queens), rules.deportationAfter ?? '-'] : [])].join('/')
  if (variant?.profile === 'standard') return key + '/permit/' + variant.permitCost + '/' + (variant.pending ?? '-')
  if (variant?.profile === 'permit') return key + '/permit/' + (variant.pending ?? '-')
  if (variant?.profile === 'reserve') {
    return key + '/reserve/' + [Math.max(0, RESERVE_OPENS_AT - ply), +variant.entered.white, +variant.entered.black].join('/')
  }
  return key
}

export function completedRefillRounds(ply: number) {
  return Math.floor((ply % refillPlies) / 2)
}

function adjudicate(state: State, occurrences: number, previousPermit: Side | null = null): End | null {
  const { position } = state
  const { turn } = position
  const at = envoySquare(position, turn)
  const reserve = enteredReserve(state, turn) && at === reserveGate[turn]
  if (gates[turn].includes(at) || reserve) {
    const threats = gateThreats(position, at, opposite(turn))
    if (threats === 0) return { winner: turn, reason: reserve ? 'reserve-exit' : 'gate' }
    if (threats === 1 && previousPermit === turn) return { winner: turn, reason: 'permit-exit' }
  }
  if (occurrences >= 3) return { winner: null, reason: 'repetition' }
  if (position.quiet >= quietLimit) return { winner: null, reason: 'quiet' }
  if (!moves(state).length) return { winner: null, reason: 'stalemate' }
  return null
}

export function create(position?: Position, options: {
  passes?: Supply; ply?: number; profile?: Profile; rules?: MatchRules; permitCost?: BasePermitCost
} = {}): State {
  const variant: Variant | undefined = options.profile === 'permit' ? { profile: 'permit', pending: null }
    : options.profile === 'reserve' ? { profile: 'reserve', entered: { white: false, black: false } }
    : options.permitCost ? { profile: 'standard', permitCost: options.permitCost, pending: null } : undefined
  const basePermit = variant?.profile === 'standard'
  const rules = options.rules ?? (basePermit ? currentMatchRules : undefined)
  position ??= startPosition(rules?.queens)
  if (!validPosition(position, rules?.queens ?? false)) throw new Error('invalidPosition')
  const ply = options.ply ?? (position.turn === 'white' ? 0 : 1)
  const passes = options.passes ?? { white: 1, black: 1 }
  if (!validTurn(ply, position.turn) || !validSupply(passes, ply)) throw new Error('invalidPassSupply')
  const state: State = {
    version: basePermit ? BASE_PERMIT_VERSION : rules ? MATCH_VERSION : variant ? VARIANT_VERSION : VERSION,
    ...(variant ? { variant } : {}),
    ...(rules ? { rules: { ...rules } } : {}),
    position: { ...position, board: position.board.slice() }, ply, passes: { ...passes },
    history: [], drawOffer: null, end: null, repetition: {},
  }
  state.repetition[positionKey(state)] = 1
  state.end = adjudicate(state, 1)
  return state
}

export function createMatch(profile: Profile = 'standard', previous?: State) {
  const permitCost = previous
    ? previous.variant?.profile === 'standard' ? previous.variant.permitCost : undefined
    : profile === 'standard' ? BASE_PERMIT_COST : undefined
  return create(undefined, { profile, rules: previous ? previous.rules : currentMatchRules, permitCost })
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
export function advance(state: State, move: PassageMove): State {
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
  passes[side] -= moveCost(state, move)
  if (refill) {
    passes.white++
    passes.black++
  }
  const history = [...state.history, { side, move, piece: before.board[move.from], captured, pass, refill }]
  let variant = state.variant
  const previousPermit = pendingPermit(state)
  if (variant && 'pending' in variant) variant = { ...variant, pending: move.priorityEntry ? side : null }
  if (variant?.profile === 'reserve' && Math.abs(before.board[move.from]) === Envoy) {
    variant = { profile: 'reserve', entered: { ...variant.entered,
      [side]: state.ply >= RESERVE_OPENS_AT && move.to === reserveGate[side] } }
  }
  const next: State = {
    ...state, ...(variant ? { variant } : {}), position, ply, history, passes, drawOffer: state.drawOffer === side ? side : null,
    repetition: position.quiet === 0 ? {} : { ...state.repetition },
  }
  const key = positionKey(next)
  const count = (next.repetition[key] ?? 0) + 1
  next.repetition[key] = count
  next.end = adjudicate(next, count, previousPermit)
  return next
}

export function accepts(state: State, input: unknown, actor: Side): input is Command {
  if (state.end || !record(input) || !isSide(actor)) return false
  if (input.kind === 'move') {
    const move = input.move
    return Object.keys(input).every(key => key === 'kind' || key === 'move') &&
      actor === state.position.turn && validMove(move, state.rules?.queens ?? false) &&
      moves(state).some(candidate => samePassageMove(candidate, move))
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
  const { from, to, promotion, priorityEntry, deportation } = command.move
  return advance(state, {
    from, to, ...(promotion === undefined ? {} : { promotion }),
    ...(priorityEntry ? { priorityEntry } : {}), ...(deportation ? { deportation } : {}),
  })
}

function validTurn(ply: unknown, turn: Side): ply is number {
  return integer(ply, 0) && ply % 2 === (turn === 'white' ? 0 : 1)
}
function validSupply(input: unknown, ply: number): input is Supply {
  const max = 1 + Math.floor(ply / refillPlies)
  return record(input) && integer(input.white, 0, max) && integer(input.black, 0, max)
}
function validEnd(input: unknown, variant: Variant | undefined) {
  if (input === null) return true
  if (!record(input)) return false
  if (isSide(input.winner)) return input.reason === 'gate' || input.reason === 'resign' ||
    (input.reason === 'permit-exit' && permitPrice({ variant }) !== undefined) ||
    (input.reason === 'reserve-exit' && variant?.profile === 'reserve')
  return input.winner === null && ['stalemate', 'repetition', 'quiet', 'agreement'].some(reason => reason === input.reason)
}
function validEntry(input: unknown, queens: boolean): input is Entry {
  return record(input) && isSide(input.side) && validMove(input.move, queens) && isPiece(input.piece, queens) &&
    input.piece * sign(input.side) > 0 && isPiece(input.captured, queens) && Math.abs(input.captured) !== Envoy &&
    input.captured * sign(input.side) <= 0 && typeof input.pass === 'boolean' && typeof input.refill === 'boolean' &&
    (!input.move.deportation || (Math.abs(input.piece) === Envoy && input.captured !== 0 && !input.pass &&
      Math.abs(file(input.move.from) - file(input.move.to)) <= 1 && Math.abs(rank(input.move.from) - rank(input.move.to)) <= 1))
}

function validRules(input: unknown): input is MatchRules {
  return record(input) && typeof input.queens === 'boolean' &&
    (input.deportationAfter === null || input.deportationAfter === 20 || input.deportationAfter === 40)
}

function validVariant(version: unknown, variant: unknown, position: Position, ply: number) {
  if (variant === undefined) return version === VERSION || version === MATCH_VERSION
  if (!record(variant)) return false
  if (version === BASE_PERMIT_VERSION) {
    if (variant.profile !== 'standard' || (variant.permitCost !== 3 && variant.permitCost !== 4)) return false
  } else if (version !== VARIANT_VERSION && version !== MATCH_VERSION) return false
  else if (variant.profile !== 'permit' && variant.profile !== 'reserve') return false
  if (variant.profile === 'permit' || variant.profile === 'standard') {
    const previous = opposite(position.turn)
    return variant.pending === null || (variant.pending === previous && gates[previous].includes(envoySquare(position, previous)))
  }
  if (variant.profile !== 'reserve' || !record(variant.entered)) return false
  const entered = variant.entered
  return (['white', 'black'] as const).every(side =>
    entered[side] === false || (entered[side] === true && ply > RESERVE_OPENS_AT &&
      envoySquare(position, side) === reserveGate[side]))
}

export function valid(input: unknown): input is State {
  if (!record(input)) return false
  const rules = validRules(input.rules) ? input.rules : undefined
  const hasRules = input.version === MATCH_VERSION || input.version === BASE_PERMIT_VERSION
  if (hasRules ? !rules : input.rules !== undefined) return false
  const queens = rules?.queens ?? false
  if (!validPosition(input.position, queens) ||
    !validTurn(input.ply, input.position.turn) || !validSupply(input.passes, input.ply) ||
    !validVariant(input.version, input.variant, input.position, input.ply) ||
    !Array.isArray(input.history) || input.history.length > input.ply || ![...input.history].every(entry => validEntry(entry, queens)) ||
    (input.drawOffer !== null && !isSide(input.drawOffer)) || !record(input.repetition)) return false
  const ply = input.ply
  const history: Entry[] = input.history
  const variant = input.variant as Variant | undefined
  const price = permitPrice({ variant })
  if (!validEnd(input.end, variant)) return false
  if (!history.every((entry, index) => {
    const moveNumber = ply - history.length + index + 1
    return entry.side === (moveNumber % 2 === 1 ? 'white' : 'black') && entry.refill === (moveNumber % refillPlies === 0) &&
      (!entry.move.priorityEntry || (price !== undefined && Math.abs(entry.piece) === Envoy &&
        price + Number(entry.pass) <= 1 + Math.floor((moveNumber - 1) / refillPlies))) &&
      (!entry.move.deportation || (deportationOpen({ rules, ply: moveNumber - 1 }) &&
        moveNumber > 2 * FIRST_DEPORTATION_ROUND))
  })) return false
  const counts = Object.values(input.repetition)
  return counts.length <= input.position.quiet + 1 && counts.every(count => integer(count, 1, 3)) &&
    Object.hasOwn(input.repetition, positionKey({ position: input.position, passes: input.passes, ply, variant, rules }))
}
