import { King, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import { apply, create } from '../core/synchro'
import type { Order } from '../core/synchro'

export function lessonStart(exercise: number) {
  const board = Array<number>(64).fill(0)
  board[square('a1')] = King
  board[square('h8')] = -King
  board[square('a8')] = -Rook
  if (exercise === 0) board[square('b3')] = Pawn
  else board[square('h7')] = Rook
  return create({ board, turn: 'white', castle: 0, ep: -1, quiet: 0 })
}
export const lessonChoice = (exercise: number) => ({
  from: square(exercise === 0 ? 'b3' : 'h7'), to: square(exercise === 0 ? 'a4' : 'h8'),
})
export function lessonOrder(state: ReturnType<typeof create>, order: Order) {
  return apply(apply(state, order, 'white'), { kind: 'order', mode: 'move', move: { from: square('a8'), to: square('a1') } }, 'black')
}
