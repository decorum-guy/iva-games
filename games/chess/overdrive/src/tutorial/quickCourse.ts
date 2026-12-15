import {
  commandKey, createPosition, isInCheck, legalCommands, RuleError, transition,
  type Action, type GameState,
} from '../core'
import { ABILITY_PRACTICE, BASIC_LESSON_COUNT, QUICK_LESSONS, abilityExercise, type PracticeMode, type QuickLesson } from './quickTeaching'

export type Track = 'quick' | 'abilities' | 'challenge'
export type Power = 'normal' | 'impulse' | 'activate'
export interface QuickFrame {
  track: Track
  index: number
  practiceMode: PracticeMode
  selected: string | null
  power: Power
  action?: Action
  reply?: boolean
  weak?: boolean
  miss?: boolean
  hint?: boolean
  view?: '2d' | '3d'
  flipped?: boolean
}
export const practiceModes: readonly PracticeMode[] = ['impulse', 'activate', 'form']

// The last puzzle has no scripted winning move. A capture can fund an attack
// by another piece on this very turn. Let the engine decide whether it mates.
export function lastPosition(energy = 1) {
  return createPosition({ pieces: [
    { id: 'wk', side: 'white', type: 'king', square: 'f7' },
    { id: 'wr', side: 'white', type: 'rook', square: 'a1' },
    { id: 'wb', side: 'white', type: 'bishop', square: 'b2' },
    { id: 'wp', side: 'white', type: 'pawn', square: 'c3' },
    { id: 'bk', side: 'black', type: 'king', square: 'h8' },
    { id: 'bn', side: 'black', type: 'knight', square: 'a4' },
    { id: 'bp', side: 'black', type: 'pawn', square: 'h7' },
  ], energy: { white: energy } })
}
export type Exercise = Omit<QuickLesson, 'id'> & { id: QuickLesson['id'] | typeof ABILITY_PRACTICE[number]['id'] }
export function stepFor(track: Track, index: number, mode: PracticeMode): Exercise | null {
  if (track === 'challenge') return null
  if (track === 'quick') return QUICK_LESSONS[index]
  return abilityExercise(index, mode)
}
export function quickFrame(track: Track = 'quick', index = BASIC_LESSON_COUNT, practiceMode: PracticeMode = 'impulse'): QuickFrame {
  const step = stepFor(track, index, practiceMode)
  return { track, index, practiceMode, selected: step?.expected.pieceId ?? null,
    power: track !== 'abilities' ? 'normal' : practiceMode === 'activate' ? 'activate' : 'impulse' }
}
export function destination(action: Action, state: GameState) {
  return action.to ?? state.pieces.find(piece => piece.id === action.targetId)!.square
}
export function actionsFor(state: GameState) {
  return legalCommands(state).filter((command): command is Action => command.type === 'move' || command.type === 'ability')
}

export function accepts(frame: QuickFrame, step: Exercise | null, action: Action) {
  if (!step) return true
  if (frame.track === 'abilities') return action.type === 'ability' &&
    action.pieceId === step.expected.pieceId && action.targetId === step.expected.targetId && action.mode === frame.practiceMode
  if (frame.index < BASIC_LESSON_COUNT && action.pieceId === step.expected.pieceId && action.mode === 'normal') {
    if (step.id === 'king' || step.id === 'knight') return true
    if (step.id === 'bishop') return true
    if (step.id === 'queen') return action.to !== undefined && action.to[0] !== 'd' && action.to[1] !== '3'
      && !step.state.pieces.some(piece => piece.square === action.to)
  }
  return commandKey(step.expected) === commandKey(action)
}
export function comparison(step: Exercise | null): Action | null {
  if (!step) return null
  if (step.id === 'impulse' || step.id === 'ram-edge') {
    return { type: 'move', pieceId: step.expected.pieceId, mode: 'normal', to: destination(step.expected, step.state) }
  }
  if (step.id === 'activate') return { ...step.expected, mode: 'impulse' }
  return null
}

export function quickScene(frame: QuickFrame) {
  const { track, index, practiceMode, action, weak, reply } = frame
  const step = stepFor(track, index, practiceMode)
  const initial = step?.state ?? lastPosition(weak ? 0 : 1)
  let state = initial
  let response = step?.reply
  if (weak && step?.id === 'battery-check') {
    state = createPosition({ ...initial, energy: { white: 0, black: 2 }, repetition: undefined })
  }
  const alternative = action && step && comparison(step)
  const compare = Boolean(alternative && commandKey(action!) === commandKey(alternative))
  if (action) {
    if (step?.blockedAttempt && !compare) {
      try { transition(initial, action); throw Error('Expected the edge to block Ram') }
      catch (error) {
        if (!(error instanceof RuleError) || error.code !== 'illegalMovement') throw error
      }
    } else {
      state = transition(state, action).state
      if (track === 'challenge' && !state.outcome && isInCheck(state)) {
        response = actionsFor(state).find(a => a.pieceId === 'bn' && a.to === 'b2')
      }
      if (reply && response) state = transition(state, response).state
    }
  }
  const won = track === 'challenge' && state.outcome?.winner === 'white'
  const status = compare || weak ? 'alternative' : !action ? 'ready'
    : !reply && response ? 'opponent'
      : track === 'challenge' && !won ? 'retry'
        : won || track === 'abilities' ? 'complete' : 'review'
  return { initial, state, step, response, status, won }
}

export function readQuick(value: unknown): QuickFrame | null {
  if (!value || typeof value !== 'object') return null
  const f = value as QuickFrame
  const count = f.track === 'abilities' ? ABILITY_PRACTICE.length : f.track === 'quick' ? QUICK_LESSONS.length : f.track === 'challenge' ? 1 : 0
  if (!Number.isInteger(f.index) || f.index < 0 || f.index >= count ||
    !practiceModes.includes(f.practiceMode) || !['normal', 'impulse', 'activate'].includes(f.power) ||
    (f.view !== undefined && f.view !== '2d' && f.view !== '3d') ||
    [f.flipped, f.hint, f.miss, f.weak, f.reply].some(flag => flag !== undefined && typeof flag !== 'boolean')) return null
  try {
    const { initial, step, response, status } = quickScene(f)
    if (f.weak && (step ? step.id !== 'battery-check' || f.action : !f.action)) return null
    if (f.selected !== null && !initial.pieces.some(p => p.side === 'white' && p.id === f.selected)) return null
    if (f.reply && (!f.action || !response || status === 'alternative')) return null
    if (f.action) {
      if (!['move', 'ability'].includes(f.action.type)) return null
      const other = comparison(step)
      if (!accepts(f, step, f.action) && (!other || commandKey(other) !== commandKey(f.action))) return null
    }
    return f
  } catch { return null }
}
