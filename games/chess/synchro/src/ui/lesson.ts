import { Bishop, King, Knight, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import { apply, create, orders } from '../core/synchro'
import type { Order } from '../core/synchro'

export function lessonStart(exercise: number) {
  const board = Array<number>(64).fill(0)
  board[square('a1')] = King
  board[square('h8')] = -King
  if (exercise === 2) {
    board[square('c4')] = Bishop
    board[square('f6')] = -Knight
  } else {
    board[square('a8')] = -Rook
    if (exercise === 0) board[square('b3')] = Pawn
    else board[square('h7')] = Rook
  }
  return create({ board, turn: 'white', castle: 0, ep: -1, quiet: 0 })
}
export const lessonChoice = (exercise: number) => ({
  from: square(['b3','h7','c4'][exercise]), to: square(['a4','h8','d5'][exercise]),
})
export function lessonOrder(state: ReturnType<typeof create>, order: Order, equal = false) {
  const enemy = equal ? { from:square('f6'),to:square('d5') } : { from:square('a8'),to:square('a1') }
  return apply(apply(state, order, 'white'), { kind: 'order', mode: 'move', move: enemy }, 'black')
}

export type Frame = {
  exercise: 0 | 1 | 2
  selected?: number
  to?: number
  tick?: number
  done?: boolean
  hint?: boolean
  flip?: boolean
}
export const first: Frame = {exercise:0}
export function roundFor({exercise,to,tick}: Frame) {
  const state = lessonStart(exercise)
  const {from} = lessonChoice(exercise)
  const order = to === undefined ? undefined : orders(state.position,'white').find(a => a.move.from === from && a.move.to === to)
  const after = tick !== undefined && order ? lessonOrder(state,order,exercise === 2) : state
  return {order,after}
}
export function restore(raw: unknown): Frame | null {
  if (!raw || typeof raw !== 'object') return null
  const frame = raw as Frame
  const { exercise, selected, to, tick, done, hint, flip } = frame
  if (![0,1,2].includes(exercise) || [done,hint,flip].some(v=>v!==undefined && typeof v!=='boolean')) return null
  const target = lessonChoice(exercise)
  if (selected !== undefined && selected !== target.from || exercise === 2 && to !== target.to) return null
  const {order,after} = roundFor(frame)
  if (to !== undefined && !order) return null
  if (tick !== undefined) {
    if (!order || selected !== undefined || !Number.isInteger(tick) || tick < 0 || tick > after.history[0].ticks.length) return null
  } else if (exercise === 2 || order && selected === undefined) return null
  if (done && (exercise !== 1 || to !== target.to || tick !== after.history[0]?.ticks.length || tick === undefined)) return null
  return frame
}
