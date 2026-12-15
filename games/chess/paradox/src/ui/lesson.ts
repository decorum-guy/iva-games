import { King, Knight, Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import { apply, create, orders } from '../core/paradox'
import type { Order, Pair } from '../core/paradox'
export function exercise(step: number) {
  const fixtures: Record<string, number>[] = [
    { a1: King, e4: Knight, h8: -King, b7: -Queen, h7: -Rook, g7: -Pawn },
    { a1: King, h8: -King, c3: Knight, f3: Knight, d5: -Rook, g5: -Rook },
    { e1: King, a8: -King, e2: -Rook, h2: -Rook },
  ]
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(fixtures[step])) board[square(at)] = piece
  const pairs: Pair[] =
    step === 0
      ? []
      : step === 1
        ? [
            [square('c3'), square('f3')],
            [square('d5'), square('g5')],
          ]
        : [[square('e2'), square('h2')]]
  return create({ board, turn: 'white', castle: 0, ep: -1, quiet: 0 }, pairs)
}

type Result = 'split' | 'taken' | 'missed' | 'escaped' | 'unsafe' | 'safe'
export type Frame = {
  step: 0 | 1 | 2 | 3
  result?: Result
  from?: number
  first?: number
  split?: boolean
  draft?: boolean
  right?: boolean
  to?: number
  retry?: boolean
  flip?: boolean
}
export const firstFrame: Frame = { step: 0 }
export const trial = (right = false): Order => ({
  kind:'move', from:square(right ? 'f3' : 'c3'), to:square(right ? 'g5' : 'd5'),
})
export function lessonBoard(frame: Frame) {
  const state = exercise(Math.min(frame.step,2))
  const {result} = frame
  if (!result || result === 'unsafe') return state
  const order: Order = result === 'split' ? {kind:'split',from:square('e4'),to:square('d6'),twin:square('f6')}
    : result === 'safe' ? {kind:'move',from:square('e1'),to:frame.to!} : trial(frame.right)
  // Use real coin resolution for each explicitly labelled teaching branch.
  const tape = result === 'taken' ? [true,true] : result === 'escaped' ? [true,false] : [false]
  return apply(state,order,() => tape.shift()!)
}
export function restore(raw: unknown): Frame | null {
  if (!raw || typeof raw !== 'object') return null
  const f = raw as Frame
  const {step,result,from,first,split,draft,right,to,retry,flip} = f
  if (![0,1,2,3].includes(step) || [split,draft,right,retry,flip].some(v=>v!==undefined && typeof v!=='boolean')) return null
  if (result !== undefined && ![['split'],['taken','missed','escaped'],['unsafe'],['safe']][step].includes(result)) return null
  if (from !== undefined && (result || !(step === 1 ? [square('c3'),square('f3')] : [square(step === 0 ? 'e4' : 'e1')]).includes(from))) return null
  if (split && (step !== 0 || from === undefined) || first !== undefined && (!split || ![square('d6'),square('f6')].includes(first))) return null
  if (right !== undefined && step !== 1 || draft && (step !== 1 || from !== trial(right).from)) return null
  if (result === 'safe') {
    if (!orders(exercise(2)).some(o=>o.kind==='move' && o.from===square('e1') && o.to===to)) return null
  } else if (to !== undefined) return null
  return f
}
