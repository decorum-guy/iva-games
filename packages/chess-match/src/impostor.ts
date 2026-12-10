import { attacked, checked, opposite, play, reach, sign, square } from '@chess-2/engine-sdk/geometry'
import type { Position, Side } from '@chess-2/engine-sdk/geometry'
import type { Impostor, Step } from './types'

export const origins = ['b1', 'c1', 'f1', 'g1', 'b8', 'c8', 'f8', 'g8'].map(square)
export const recruitable = (side: Side) => side === 'white' ? origins.slice(4) : origins.slice(0, 4)
export function recruitState(): Impostor {
  return { game: 'impostor', officers: [...origins], picks: { white: null, black: null },
    ready: { white: false, black: false }, revealed: { white: false, black: false } }
}
export function agentSquare(data: Impostor, side: Side) {
  const origin = data.picks[side]
  return origin === null || data.revealed[side] ? -1 : data.officers[origins.indexOf(origin)]
}
export function reveals(pos: Position, data: Impostor): Step[] {
  const from = agentSquare(data, pos.turn)
  if (from < 0 || pos.board[from] * sign(pos.turn) >= 0) return []
  const board = pos.board.slice()
  board[from] *= -1
  const converted = { ...pos, board }
  return reach(board, from).flatMap(to => {
    if (board[to]) return []
    const move: Step = { kind: 'reveal', from, to }
    const next = play(converted, move)
    return attacked(next.board, to, pos.turn) && !checked(next, pos.turn) ? [move] : []
  })
}
export function trackOfficers(data: Impostor, move: Step, side: Side): Impostor {
  return { ...data,
    officers: data.officers.map(at => at === move.from ? move.to : at === move.to ? -1 : at),
    revealed: move.kind === 'reveal' ? { ...data.revealed, [side]: true } : data.revealed }
}
export function visibleRecruitment(data: Impostor, viewer: Side, finished: boolean): Impostor {
  const other = opposite(viewer)
  return finished || data.revealed[other] ? data : { ...data, picks: { ...data.picks, [other]: null } }
}
