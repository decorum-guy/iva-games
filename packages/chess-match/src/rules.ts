import {
  attacked, checked, file, initialPosition, King, notation, opposite, Pawn, play, pseudo, Queen, rank, Rook, sign,
} from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'
import { agentSquare, origins, recruitable, recruitState, reveals, trackOfficers, visibleRecruitment } from './impostor'
import { rowAfter, safeSeamMove, seamCandidates, seamCheck, seamPath } from './seam'
import type { Action, Command, Event, Game, Market, Result, Special, State, Step, View } from './types'
export type * from './types'
export { games } from './types'
export { agentSquare, origins, recruitable } from './impostor'
export { rowAfter, seamPath } from './seam'

export function initial(game: Game): State {
  const special: Special = game === 'market'
    ? { game, prices: [0, 1, 3, 3, 5, 9], score: { white: 0, black: 0 }, lead: null }
    : game === 'seam' ? { game, row: null } : recruitState()
  return startingAt(initialPosition(), special)
}

export function recruiting(state: Pick<State, 'special'>) {
  const data = state.special
  return data.game === 'impostor' && !(data.ready.white && data.ready.black)
}

export function actor(state: Pick<State, 'special' | 'position'>): Side {
  if (state.special.game === 'impostor' && recruiting(state)) return state.special.ready.white ? 'black' : 'white'
  return state.position.turn
}

export function inCheck(pos: Position, special: Special, side: Side = pos.turn) {
  return special.game === 'seam' ? seamCheck(pos, special.row, side) : checked(pos, side)
}

export function capture(pos: Position, move: Move) {
  if (Math.abs(pos.board[move.from]) === Pawn && pos.ep === move.to && file(move.from) !== file(move.to) && !pos.board[move.to])
    return pos.board[move.to - sign(pos.turn) * 8]
  return pos.board[move.to]
}

export function key(action: Action) {
  return action.kind === 'recruit' ? 'r' + action.origin : action.kind + notation(action)
}

function* candidates(pos: Position, special: Special): Generator<Step> {
  const ordinary = pseudo(pos)
  if (special.game === 'seam') {
    const seen = new Set<number>()
    for (const move of [...ordinary, ...seamCandidates(pos, special.row)]) {
      const id = (move.from * 64 + move.to) * 8 + (move.promotion ?? 0)
      if (seen.has(id)) continue
      seen.add(id)
      if (safeSeamMove(pos, move, special.row)) yield { ...move, kind: 'move' }
    }
  } else {
    for (const move of ordinary) {
      if (!checked(play(pos, move), pos.turn)) yield { ...move, kind: 'move' }
    }
    if (special.game === 'impostor') yield* reveals(pos, special)
  }
}

export function actions(state: Pick<State, 'position' | 'special' | 'result'>): Action[] {
  if (state.result) return []
  if (recruiting(state)) return recruitable(actor(state)).map(origin => ({ kind: 'recruit', origin }))
  return [...candidates(state.position, state.special)]
}

export function positionKey(pos: Position, data: Special): string {
  let ep = -1
  if (pos.ep !== -1) {
    const dir = sign(pos.turn)
    for (const offset of [-1, 1]) {
      const from = pos.ep - 8 * dir + offset
      if (Math.abs(file(pos.ep) - file(from)) !== 1 || pos.board[from] !== dir * Pawn ||
          pos.board[pos.ep] || pos.board[pos.ep - 8 * dir] !== -dir * Pawn) continue
      if (!inCheck(play(pos, { from, to: pos.ep }), data, pos.turn)) { ep = pos.ep; break }
    }
  }
  const base = pos.board.map(p => 'kqrbnp.PNBRQK'[p + 6]).join('') + '/' + pos.turn[0] + pos.castle + '/' + ep
  switch (data.game) {
    case 'market': return base + '/m/' + data.prices.join(',') + '/' + data.score.white + '/' + data.score.black + '/' + data.lead
    case 'seam': return base + '/s/' + data.row
    case 'impostor': return base + '/i/' + agentSquare(data, 'white') + '/' + agentSquare(data, 'black')
  }
}

export function startingAt(position: Position, special: Special): State {
  const state: State = { version: 1, position, special, history: [], repetitions: {}, offer: null, result: null }
  if (!recruiting(state)) state.repetitions[positionKey(position, special)] = 1
  return state
}

export const margin = (market: Market, side: Side) => market.score[side] - market.score[opposite(side)]
function trade(data: Market, victim: number, side: Side): Market {
  const prices = [...data.prices], score = { ...data.score }
  if (victim) score[side] += prices[Math.abs(victim)]++
  const next = { ...data, prices, score }
  next.lead = margin(next, side) >= 8 ? side : null
  return next
}

export function ending(pos: Position, data: Special, previousLead: Side | null, repetitions: number): Result | null {
  const noMove = candidates(pos, data).next().done
  if (noMove && inCheck(pos, data)) return { winner: opposite(pos.turn), reason: 'mate' }
  if (data.game === 'market' && previousLead && margin(data, previousLead) >= 8)
    return { winner: previousLead, reason: 'lead' }
  if (noMove) return { winner: null, reason: 'stalemate' }
  if ((data.game !== 'market' || Math.abs(margin(data, 'white')) < 8) &&
      pos.board.every(piece => !piece || Math.abs(piece) === King)) return { winner: null, reason: 'kings' }
  if (repetitions >= 3) return { winner: null, reason: 'repeat' }
  if (pos.quiet >= 100) return { winner: null, reason: 'fifty' }
  return null
}

/** Apply a previously generated legal action. The search omits the human-readable move log. */
export function advance(state: State, action: Action, log = true): State {
  const side = actor(state), before = state.special
  if (action.kind === 'recruit') {
    if (before.game !== 'impostor') throw Error('illegalAction')
    const special = { ...before, picks: { ...before.picks, [side]: action.origin }, ready: { ...before.ready, [side]: true } }
    return { ...state, special, repetitions: recruiting({ special }) ? {} : { [positionKey(state.position, special)]: 1 } }
  }
  const pos = state.position, victim = capture(pos, action)
  let movingPosition = pos
  if (action.kind === 'reveal') {
    const board = pos.board.slice()
    board[action.from] *= -1
    movingPosition = { ...pos, board }
  }
  const position = play(movingPosition, action)
  let special: Special
  switch (before.game) {
    case 'market': special = trade(before, victim, side); break
    case 'seam': special = { game: 'seam', row: rowAfter(pos, action, before.row) }; break
    case 'impostor': special = trackOfficers(before, action, side); break
  }
  const hash = positionKey(position, special)
  const count = (state.repetitions[hash] ?? 0) + 1
  const irreversible = !!victim || Math.abs(pos.board[action.from]) === Pawn || action.kind === 'reveal' || pos.castle !== position.castle
  const repetitions = irreversible ? { [hash]: 1 } : { ...state.repetitions, [hash]: count }
  const result = ending(position, special, before.game === 'market' ? before.lead : null, repetitions[hash])
  let history = state.history
  if (log) {
    const event: Event = { side, move: action, piece: pos.board[action.from], captured: victim, irreversible, previousEp: pos.ep, check: inCheck(position, special) }
    if (before.game === 'market' && victim) event.price = before.prices[Math.abs(victim)]
    if (before.game === 'seam' && special.game === 'seam') {
      event.previousRow = before.row; event.row = special.row
      if (before.row === rank(action.from) && before.row === rank(action.to) && [Rook, Queen].includes(Math.abs(event.piece)))
        event.path = seamPath(pos.board, action.from, action.to)
    }
    history = [...history, event]
  }
  return { ...state, position, special, history, repetitions, result, offer: state.offer === side ? state.offer : null }
}

export function apply(state: State, cmd: Command, side: Side): State {
  if (state.result) throw Error('finished')
  if (cmd.kind === 'resign') return { ...state, result: { winner: opposite(side), reason: 'resignation' } }
  if (cmd.kind === 'offer-draw' && !state.offer) return { ...state, offer: side }
  if (cmd.kind === 'accept-draw' && state.offer === opposite(side))
    return { ...state, result: { winner: null, reason: 'agreement' } }
  if (side !== actor(state)) throw Error('notYourTurn')
  if (cmd.kind === 'move' || cmd.kind === 'reveal' || cmd.kind === 'recruit') {
    const legal = actions(state).find(option => key(option) === key(cmd))
    if (legal) return advance(state, legal)
  }
  throw Error('illegalAction')
}

export function view(state: State, side: Side): View {
  const { repetitions, ...common } = state
  if (common.special.game !== 'impostor') return { ...common, publicCounts: repetitions }
  return { ...common, special: visibleRecruitment(common.special, side, !!state.result) }
}

export function validView(value: unknown): value is View {
  if (!value || typeof value !== 'object') return false
  const s = value as View
  const p = s.position
  if (s.version !== 1 || !Array.isArray(p?.board) || p.board.length !== 64 ||
    !p.board.every(n => Number.isInteger(n) && Math.abs(n) <= King) ||
    !p.board.includes(King) || !p.board.includes(-King) || !['white', 'black'].includes(p.turn) ||
    !Number.isInteger(p.castle) || !Number.isInteger(p.ep) || !Number.isInteger(p.quiet) || !Array.isArray(s.history)) return false
  const d = s.special
  if (d?.game === 'market') return d.prices?.length === 6 && d.prices.every(Number.isSafeInteger) &&
    Number.isSafeInteger(d.score?.white) && Number.isSafeInteger(d.score?.black)
  if (d?.game === 'seam') return d.row === null || (Number.isInteger(d.row) && d.row >= 0 && d.row < 8)
  return d?.game === 'impostor' && d.officers?.length === origins.length && !!d.ready && !!d.revealed && !!d.picks
}

export function validState(value: unknown): value is State {
  return validView(value) && 'repetitions' in value && !!value.repetitions && typeof value.repetitions === 'object'
}

export function attacks(pos: Position, special: Special, at: number, by: Side) {
  if (attacked(pos.board, at, by)) return true
  if (special.game !== 'seam' || special.row !== rank(at)) return false
  return pos.board.some((piece, from) => rank(from) === special.row && from !== at &&
    [Rook, Queen].includes(piece * sign(by)) && !!seamPath(pos.board, from, at))
}
