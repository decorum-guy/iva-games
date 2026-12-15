import { King, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import { apply, board, create, slot } from '../core/umbra'
import type { Layer, Order, State } from '../core/umbra'

export const path: (Order | undefined)[] = [
  {kind:'move',layer:0,from:square('a1'),to:square('a4')},
  {kind:'move',layer:1,from:square('a4'),to:square('b4')},
  {kind:'shift',layer:0,from:square('h8')},
  undefined,
  {kind:'shift',layer:1,from:square('e3')},
]
export function exercise(step: number): State {
  if (step === 1) return apply(exercise(0),path[0]!)
  const waking = Array<number>(64).fill(0),
    shadow = Array<number>(64).fill(0)
  if (step === 0) {
    waking[square('h1')] = King
    waking[square('h8')] = -King
    waking[square('a1')] = Rook
    shadow[square('a4')] = -Rook
  } else if (step === 4) {
    waking[square('e1')] = King
    waking[square('a8')] = -King
    waking[square('e8')] = -Rook
    shadow[square('e3')] = Rook
  } else {
    waking[square('f6')] = King
    waking[square('g7')] = Queen
    waking[square('h8')] = -King
  }
  return create(
    { board: waking, turn: step === 0 || step === 4 ? 'white' : 'black', castle: 0, ep: -1, quiet: 0 },
    shadow,
    step === 3 ? [slot(0, square('h8'))] : [],
  )
}

export type MoveChoice = { kind: 'enter-shadow' } | { kind: 'promotion'; to: number }
export type Frame = {
  step: number
  done?: boolean
  retry?: boolean
  filter?: 'both' | Layer
  choice?: number
  sel?: { at: number; layer: Layer }
  decision?: MoveChoice
  flip?: boolean
}
export const first: Frame = { step:0 }
export function lessonBoard(frame: Frame) {
  const state = exercise(frame.step)
  const order = path[frame.step]
  return frame.done && order ? apply(state,order) : state
}
export function restore(raw: unknown): Frame | null {
  if (!raw || typeof raw !== 'object') return null
  const frame = raw as Frame
  const {step,done,retry,filter,choice,sel,decision,flip} = frame
  if (!Number.isInteger(step) || step < 0 || step >= path.length || ![0,1,'both',undefined].includes(filter) ||
      [done,retry,flip].some(v=>v!==undefined && typeof v!=='boolean')) return null
  if (sel !== undefined && (!sel || ![0,1].includes(sel.layer) || !Number.isInteger(sel.at) ||
    !board(lessonBoard(frame),sel.layer)[sel.at])) return null
  if (choice !== undefined && (sel || choice !== square('a4') || step !== 1 || done)) return null
  if (decision !== undefined && (step !== 2 || !decision || decision.kind !== 'enter-shadow' ||
      done || sel?.at !== square('h8') || sel.layer !== 0)) return null
  return frame
}
