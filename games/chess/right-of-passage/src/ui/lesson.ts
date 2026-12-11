import { Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { Envoy, apply, create, positionFrom } from '../core/rules'
import type { State } from '../core/rules'

type Text = readonly [ru: string, en: string]
const move = (from: string, to: string): Move => ({ from: square(from), to: square(to) })
type Exercise = {
  title: Text
  prompt: Text
  retry: Text
  consequence?: Text
  result: Text
  start(): State
  player: Move
  reply?: Move
}

export const exercises: readonly Exercise[] = [
  {
    title: ['Перепрыгните заставу', 'Jump the blockade'],
    prompt: [
      'Выберите посла на g6, затем выход g8. Метка ↟ обозначает прыжок через пешку g7 за один пропуск.',
      'Select the envoy on g6, then the g8 exit. The ↟ marker shows a jump over the g7 pawn for one pass.',
    ],
    retry: ['Выберите посла на g6 и отмеченную цель g8.', 'Choose the envoy on g6 and the marked g8 exit.'],
    consequence: [
      'Пропуск потрачен. Пешка осталась на g7, посол на g8. Теперь ход чёрных.',
      'You spent a pass. The pawn stays on g7 and the envoy is on g8. Black moves now.',
    ],
    result: [
      'Ладья h8 взяла g8 под бой. Посол остаётся на выходе, но белым нужно снять угрозу или сменить маршрут.',
      'The rook on h8 now controls g8. The envoy stays there. White must remove the threat or change route.',
    ],
    start: () => create(positionFrom({ g6: Envoy, e8: -Envoy, g7: -Pawn, h6: -Rook })),
    player: move('g6', 'g8'),
    reply: move('h6', 'h8'),
  },
  {
    title: ['Перекройте выход', 'Cover the exit'],
    prompt: [
      'Чёрный посол уже на b1. Белыми опустите ладью с a3 на первую горизонталь, чтобы взять b1 под бой.',
      'Black’s envoy is already on b1. Bring White’s rook from a3 to the first rank to cover b1.',
    ],
    retry: ['Выберите ладью на a3 и клетку a1.', 'Choose the rook on a3 and the a1 square.'],
    result: [
      'Ладья на a1 атакует b1. Чёрные начинают свой ход на выходе под боем и пока не выигрывают.',
      'The rook on a1 attacks b1. Black begins its turn on a contested exit and has to keep playing.',
    ],
    start: () => create(positionFrom({ e4: Envoy, b1: -Envoy, a3: Rook, h7: -Pawn })),
    player: move('a3', 'a1'),
  },
  {
    title: ['Получите новый пропуск', 'Earn a new pass'],
    prompt: [
      'Идёт десятый ход чёрных. Потратьте их последний пропуск, чтобы прыгнуть с e4 на e2 через белую пешку.',
      'It is Black’s tenth turn. Spend its last pass to jump from e4 to e2 over the white pawn.',
    ],
    retry: ['Выберите чёрного посла на e4 и клетку e2.', 'Choose the black envoy on e4 and the e2 square.'],
    result: [
      'После прыжка у чёрных осталось ноль пропусков. Десятая пара завершилась, и обе стороны получили по одному.',
      'Black spent its last pass on the jump. The tenth pair of turns then ended, and both sides gained one.',
    ],
    start: () => create(positionFrom({ b3: Envoy, e4: -Envoy, e3: Pawn, h7: -Pawn }, 'black'), {
      ply: 19, passes: { white: 0, black: 1 },
    }),
    player: move('e4', 'e2'),
  },
  {
    title: ['Удержите выход', 'Hold the exit'],
    prompt: [
      'Выход g8 свободен. Пройдите на него белым послом с f7 за один обычный ход.',
      'The g8 exit is open. Walk White’s envoy from f7 to g8 in one ordinary move.',
    ],
    retry: ['Выберите белого посла на f7 и выход g8.', 'Choose the white envoy on f7 and the g8 exit.'],
    consequence: [
      'Посол на g8 вне боя. Посмотрим, изменится ли это после ответа чёрных.',
      'The envoy on g8 is safe. See whether Black’s reply changes that.',
    ],
    result: [
      'В начале хода белых выход g8 вне боя. Белые выиграли.',
      'The g8 exit is safe at the start of White’s turn. White wins.',
    ],
    start: () => create(positionFrom({ f7: Envoy, e4: -Envoy, a7: -Pawn })),
    player: move('f7', 'g8'),
    reply: move('a7', 'a6'),
  },
]

export type Progress = { index: number; phase: 'move' | 'reply' | 'done' }
export const first: Progress = { index: 0, phase: 'move' }
export const progressKey = 'iva-table.right-of-passage.lesson.v1'

export function restoreProgress(value: unknown): Progress | null {
  if (!value || typeof value !== 'object') return null
  const { index, phase } = value as Partial<Progress>
  if (typeof index !== 'number' || !Number.isInteger(index) || !exercises[index]) return null
  if (phase === 'move' || phase === 'done' || (phase === 'reply' && exercises[index].reply)) return { index, phase }
  return null
}

export function lessonState(progress: Progress) {
  const exercise = exercises[progress.index]
  let state = exercise.start()
  if (progress.phase !== 'move') state = apply(state, { kind: 'move', move: exercise.player }, state.position.turn)
  if (progress.phase === 'done' && exercise.reply) {
    state = apply(state, { kind: 'move', move: exercise.reply }, state.position.turn)
  }
  return state
}
