import { King, Knight, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Position } from '@chess-2/engine-sdk/geometry'
import { apply, areas, create, moves, view } from '../core/veil'
import type { Command, State } from '../core/veil'

function position(pieces: Record<string, number>): Position {
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) board[square(at)] = piece
  return { board, turn: 'white', ep: -1, castle: 0, quiet: 0 }
}

export type Frame = {
  step: number
  recon?: boolean
  center?: number
  selected?: number
  flip?: boolean
  hint?: boolean
  compare?: 'blind' | 'miss' | 'escape' | 'short'
  landed?: number
}
export const first: Frame = { step: 0 }
const path = [square('e3'),square('e4')]
const move = (from: string, to: string) => ({ kind: 'move' as const, move: { from: square(from), to: square(to) } })
const route = (center: number) => path.every(at => areas[center]?.includes(at))
const start = () => create(position({ a1: King, e2: Pawn, h8: -King, e4: -Knight }), false)
const finish = () => create(position({ a1: King, g1: Rook, g7: -King }), false)

export function lessonBoard(frame: Frame): State {
  if (frame.step >= 4) {
    const state = finish()
    if (frame.landed !== undefined) return apply(state, {kind:'move',move:{from:square('g1'),to:frame.landed}})
    return frame.step === 5 ? apply(state, move('g1','g7')) : state
  }
  let state = start()
  if (frame.compare === 'blind') return apply(state,move('e2','e4'))
  if (frame.center !== undefined) state = apply(state, { kind:'scout', center:frame.center })
  if (frame.step >= 2) state = apply(state,move('e2','e3'))
  if (frame.step === 3) state = apply(state,frame.compare === 'escape' ? move('e4','f6') : move('h8','g8'))
  return state
}

export function lessonMove(frame: Frame, command: Command): Frame | undefined {
  const {step,flip} = frame
  if (frame.compare) return
  if (step === 0 && command.kind === 'scout' && frame.recon) {
    const center = command.center
    return route(center) ? { step:1,center,flip } : { step:0,center,flip,compare:'miss' }
  }
  if (command.kind !== 'move') return
  const {from,to} = command.move
  if (step === 1 && from === square('e2') && to === square('e3')) return {step:2,center:frame.center,flip}
  if (step === 4 && from === square('g1')) {
    if (to === square('g7')) return {step:5,flip}
    if (moves(view(finish(),'white')).some(m => m.from === from && m.to === to)) return {step:4,flip,compare:'short',landed:to}
  }
}

export function restore(raw: unknown): Frame | null {
  if (!raw || typeof raw !== 'object') return null
  const frame = raw as Frame
  const {step,center,selected,flip,hint,recon,compare,landed} = frame
  if (!Number.isInteger(step) || step < 0 || step > 5 || [flip,hint,recon].some(v=>v!==undefined && typeof v!=='boolean')) return null
  if (compare !== undefined && ({blind:0,miss:0,escape:3,short:4})[compare] !== step) return null
  if (recon && (step !== 0 || compare)) return null
  if (selected !== undefined && (compare || selected !== lessonHint[step] || step !== 1 && step !== 4)) return null
  if (step >= 1 && step <= 3 || compare === 'miss') {
    if (center === undefined || !Number.isInteger(center) || !areas[center] || route(center) === (compare === 'miss')) return null
  } else if (center !== undefined) return null
  if (compare === 'short') {
    if (landed === undefined || landed === square('g7') || !moves(view(finish(),'white')).some(m => m.from === square('g1') && m.to === landed)) return null
  } else if (landed !== undefined) return null
  return frame
}
export const lessonHint = [square('e4'), square('e2'), null, null, square('g1'), null]
