import { apply, options, start, type Action, type State } from '../core/echo'
import { notation } from '../core/position'

const phases = ['open', 'reply', 'pair', 'replace', 'preview', 'paid', 'counter',
  'check', 'rescue', 'review', 'test', 'answer'] as const
export type Phase = typeof phases[number]
export interface EchoFrame {
  phase: Phase
  chosen?: string
  selected?: number
  flipped?: boolean
  hint?: boolean
  error?: 'repeat' | 'wrong'
}
export const firstEcho: EchoFrame = { phase: 'open' }

function move(state: State, text: string, kind: Action['kind'] = 'move') {
  return apply(state, options(state, kind).find(a => notation(a) === text)!)
}
const initial = start()
const opening = move(initial, 'e2e4')
const pair = move(opening, 'e7e5')
const paid = move(pair, 'd2d4', 'echo')
const counter = move(paid, 'd7d5')
const check = ['f1c4','b8c6','d1h5','g8f6','h5f7'].reduce((s, m) => move(s, m), pair)

export function echoLesson({phase, chosen}: EchoFrame) {
  const replacing = ['replace','preview','rescue','review'].includes(phase)
  const state = phase === 'open' ? initial : phase === 'reply' ? opening :
    phase === 'paid' ? paid : phase === 'counter' ? counter :
    phases.indexOf(phase) < phases.indexOf('check') ? pair : check
  const alternative = chosen ? options(state, 'echo').find(a => notation(a) === chosen) : undefined
  const confirmed = phase === 'test' || phase === 'answer'
  const replaced = confirmed ? apply(state, alternative!) : state
  const attack = confirmed && options(replaced, 'move').find(a => notation(a) === 'h5f7')
  const board = phase === 'answer' && attack ? apply(replaced, attack) : replaced
  return {board, replacing, pending: replacing ? alternative ?? null : null, attack: !!attack,
    escaped: phase === 'answer' && options(board, 'move').length > 0}
}

export function readEchoFrame(value: unknown): EchoFrame | null {
  if (!value || typeof value !== 'object') return null
  const frame = value as EchoFrame
  const {phase, chosen, selected, flipped, hint, error} = frame
  if (!phases.includes(phase) || (flipped !== undefined && typeof flipped !== 'boolean') ||
    (hint !== undefined && typeof hint !== 'boolean') ||
    (error !== undefined && error !== 'repeat' && error !== 'wrong')) return null
  if (phase === 'preview' || (phase === 'paid' && chosen !== undefined) ? chosen !== 'd2d4' : ['review','test','answer'].includes(phase)
    ? !options(check, 'echo').some(a => notation(a) === chosen) : chosen !== undefined) return null
  const {board, replacing, attack} = echoLesson(frame)
  if (phase === 'answer' && !attack) return null
  if (selected !== undefined && (!['open','replace','rescue'].includes(phase) ||
      !options(board, replacing ? 'echo' : 'move').some(a => a.from === selected))) return null
  return {phase, chosen, selected, flipped, hint, error}
}
