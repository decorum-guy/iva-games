import { King, Knight, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Position } from '@chess-2/engine-sdk/geometry'
import { apply, create } from '../core/veil'
import type { Command, State } from '../core/veil'

function position(pieces: Record<string, number>): Position {
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) board[square(at)] = piece
  return { board, turn: 'white', ep: -1, castle: 0, quiet: 0 }
}
export type Lesson = { step: number; state: State }
export const beginLesson = (): Lesson => ({
  step: 0, state: create(position({ a1: King, e2: Pawn, h8: -King, e4: -Knight }), false),
})
export function lessonMove(lesson: Lesson, command: Command): Lesson {
  const { step, state } = lesson
  if (step === 0 && command.kind === 'scout' && command.center === square('e4')) return { step: 1, state: apply(state, command) }
  if (step === 1 && command.kind === 'move' && command.move.from === square('e2') && command.move.to === square('e3')) {
    return { step: 2, state: apply(state, command) }
  }
  if (step === 4 && command.kind === 'move' && command.move.from === square('g1') && command.move.to === square('g7')) {
    return { step: 5, state: apply(state, command) }
  }
  return lesson
}
export function proceed(lesson: Lesson): Lesson {
  if (lesson.step === 2) return {
    step: 3, state: apply(lesson.state, { kind: 'move', move: { from: square('h8'), to: square('g8') } }),
  }
  if (lesson.step === 3) return {
    step: 4, state: create(position({ a1: King, g1: Rook, g7: -King }), false),
  }
  return lesson
}
export const lessonHint = [square('e4'), square('e2'), null, null, square('g1'), null]
