import {
  boardKey,
  checked,
  initialPosition,
  legalMoves,
  notation,
  opposite,
  play,
  sameMove,
  sign,
  King,
} from './position.ts'
import type { Move, Position, Side } from './position.ts'

export const version = 'echo-v1'
export interface Supply {
  start: number
  awards: number[]
}
export const standardSupply: Supply = { start: 2, awards: [8, 16] }
export interface Action extends Move {
  kind: 'move' | 'echo'
}
export interface Frame {
  before: Position
  move: Move
}
export interface Result {
  winner: Side | null
  reason: 'mate' | 'stalemate' | 'repetition' | 'quiet' | 'resign' | 'agreement'
}
export interface Entry {
  side: Side
  action: Action
  piece: number
  captured: number
  erased: string[]
}
export interface State {
  version: typeof version
  pos: Position
  window: Frame[]
  spent: Record<Side, number>
  ordinary: Record<Side, number>
  supply: Supply
  keys: string[]
  journal: Entry[]
  result: Result | null
  offer: Side | null
}
export function tokens(state: State, side: Side): number {
  return (
    state.supply.start +
    state.supply.awards.filter((n) => state.ordinary[side] >= n).length -
    state.spent[side]
  )
}
export function echoKey(s: State): string {
  const max = s.supply.awards.at(-1) ?? 0
  const reserve = (['white', 'black'] as const)
    .map((side) => [s.spent[side], Math.min(max, s.ordinary[side])].join(','))
    .join('/')
  const anyFuture = (['white', 'black'] as const).some(
    (side) => s.spent[side] < s.supply.start + s.supply.awards.length,
  )
  const window = anyFuture ? s.window.map((f) => boardKey(f.before) + '=' + notation(f.move)).join(':') : ''
  return boardKey(s.pos) + '|' + reserve + '|' + window
}
export function start(pos = initialPosition(), supply = standardSupply): State {
  const state: State = {
    version,
    pos,
    window: [],
    spent: { white: 0, black: 0 },
    ordinary: { white: 0, black: 0 },
    supply,
    keys: [],
    journal: [],
    result: null,
    offer: null,
  }
  state.keys = [echoKey(state)]
  return state
}
export function origin(s: State, kind: Action['kind']): Position {
  return kind === 'echo' && s.window.length === 2 ? s.window[0].before : s.pos
}
export function options(s: State, kind: Action['kind']): Action[] {
  if (s.result) return []
  if (kind === 'move') return legalMoves(s.pos).map((m) => ({ ...m, kind }))
  if (s.window.length !== 2 || tokens(s, s.pos.turn) <= 0) return []
  return legalMoves(s.window[0].before)
    .filter((m) => !sameMove(m, s.window[0].move))
    .map((m) => ({ ...m, kind }))
}
export function actions(s: State) {
  return [...options(s, 'move'), ...options(s, 'echo')]
}
export function next(s: State, a: Action, adjudicate = true): State {
  const side = s.pos.turn,
    prior = origin(s, a.kind),
    replacing = a.kind === 'echo',
    pos = play(prior, a)
  const move: Move = a.promotion
    ? { from: a.from, to: a.to, promotion: a.promotion }
    : { from: a.from, to: a.to }
  const spent = { ...s.spent },
    ordinary = { ...s.ordinary }
  if (replacing) spent[side]++
  else ordinary[side]++
  const window = replacing ? [] : [...s.window, { before: prior, move }].slice(-2)
  const captured =
    Math.abs(prior.board[a.to]) || (Math.abs(prior.board[a.from]) === 1 && a.to === prior.ep ? 1 : 0)
  const entry: Entry = {
    side,
    action: { ...move, kind: a.kind },
    piece: prior.board[a.from],
    captured,
    erased: replacing ? s.window.map((f) => notation(f.move)) : [],
  }
  const state: State = {
    ...s,
    pos,
    spent,
    ordinary,
    window,
    keys: replacing ? s.keys.slice(0, -2) : s.keys,
    journal: adjudicate ? [...s.journal, entry] : s.journal,
    result: null,
    offer: s.offer === side ? s.offer : null,
  }
  if (!adjudicate) return state
  const key = echoKey(state)
  state.keys = [...state.keys, key]
  if (!options(state, 'move').length && !options(state, 'echo').length) {
    const mate = checked(pos)
    state.result = { winner: mate ? opposite(pos.turn) : null, reason: mate ? 'mate' : 'stalemate' }
  } else if (state.keys.filter((k) => k === key).length >= 3)
    state.result = { winner: null, reason: 'repetition' }
  else if (pos.quiet >= 100) state.result = { winner: null, reason: 'quiet' }
  return state
}
export function apply(s: State, a: Action): State {
  if (!a || !['move', 'echo'].includes(a.kind) || !options(s, a.kind).some((m) => sameMove(a, m)))
    throw new Error('illegalAction')
  return next(s, a)
}
export function activeCaptures(s: State): Record<Side, number[]> {
  const line: Entry[] = []
  for (const entry of s.journal) {
    if (entry.action.kind === 'echo') line.splice(-2, 2)
    line.push(entry)
  }
  const collected: Record<Side, number[]> = { white: [], black: [] }
  for (const entry of line) if (entry.captured) collected[entry.side].push(entry.captured)
  return collected
}
export function material(p: Position): number {
  const values = [0, 1, 3, 3, 5, 9, 0]
  return p.board.reduce((total, piece) => total + Math.sign(piece) * values[Math.abs(piece)], 0)
}
export function offerDraw(s: State, viewer: Side): State {
  if (s.result || s.offer) throw Error('illegalDrawOffer')
  return { ...s, offer: viewer }
}
export function acceptDraw(s: State, viewer: Side): State {
  if (s.result || s.offer !== opposite(viewer)) throw Error('illegalDrawAcceptance')
  return { ...s, offer: null, result: { winner: null, reason: 'agreement' } }
}
export function resign(s: State, viewer: Side): State {
  if (s.result) throw Error('finished')
  return { ...s, offer: null, result: { winner: opposite(viewer), reason: 'resign' } }
}
export function valid(value: unknown): value is State {
  if (!value || typeof value !== 'object') return false
  const s = value as State
  const position = (p: Position) =>
    p &&
    Array.isArray(p.board) &&
    p.board.length === 64 &&
    p.board.every((n) => Number.isInteger(n) && Math.abs(n) <= King) &&
    (['white', 'black'] as const).every(
      (side) => p.board.filter((n) => n === King * sign(side)).length === 1,
    ) &&
    ['white', 'black'].includes(p.turn) &&
    Number.isInteger(p.castle) &&
    p.castle >= 0 &&
    p.castle <= 15 &&
    Number.isInteger(p.ep) &&
    p.ep >= -1 &&
    p.ep < 64 &&
    Number.isInteger(p.quiet) &&
    p.quiet >= 0
  if (
    s.version !== version ||
    !position(s.pos) ||
    !Array.isArray(s.window) ||
    s.window.length > 2 ||
    !s.window.every(
      (f) =>
        f && position(f.before) && f.move && Number.isInteger(f.move.from) && Number.isInteger(f.move.to),
    )
  )
    return false
  if (
    s.supply?.start !== standardSupply.start ||
    JSON.stringify(s.supply.awards) !== JSON.stringify(standardSupply.awards)
  )
    return false
  return (
    Array.isArray(s.keys) &&
    s.keys.every((k) => typeof k === 'string') &&
    Array.isArray(s.journal) &&
    s.journal.every(
      (e) => e && e.action && ['move', 'echo'].includes(e.action.kind) && Array.isArray(e.erased),
    ) &&
    (s.result === null ||
      Boolean(
        s.result &&
        ['mate', 'stalemate', 'quiet', 'repetition', 'resign', 'agreement'].includes(s.result.reason) &&
        [null, 'white', 'black'].includes(s.result.winner),
      )) &&
    [null, 'white', 'black'].includes(s.offer) &&
    (['white', 'black'] as const).every(
      (side) =>
        Number.isInteger(s.ordinary?.[side]) &&
        s.ordinary[side] >= 0 &&
        Number.isInteger(s.spent?.[side]) &&
        s.spent[side] >= 0 &&
        tokens(s, side) >= 0,
    )
  )
}
