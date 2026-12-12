import { Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { BASE_PERMIT_COST, Envoy, FIRST_DEPORTATION_ROUND, REFILL_ROUNDS, apply, create, currentMatchRules, positionFrom } from '../core/rules'
import type { PassageMove, State } from '../core/rules'

type Text = readonly [ru: string, en: string]
const move = (from: string, to: string): Move => ({ from: square(from), to: square(to) })
type Exercise = {
  title: Text
  prompt: Text
  retry: Text
  consequence?: Text
  result: Text
  start(): State
  answers: readonly [PassageMove, ...PassageMove[]]
  discover?: boolean
  reply?: Move
}

export const exercises: readonly Exercise[] = [
  {
    title: ['Перепрыгните заставу', 'Jump the blockade'],
    prompt: [
      'Пешка g7 закрыла дорогу к выходу. За один пропуск посол может её перепрыгнуть. Выберите посла на g6 и выход g8 с меткой ↟.',
      'The g7 pawn blocks the road to the exit. A pass lets your envoy jump it. Select the envoy on g6 and the g8 exit marked ↟.',
    ],
    retry: ['Выберите посла на g6 и отмеченную цель g8.', 'Choose the envoy on g6 and the marked g8 exit.'],
    consequence: [
      'Пропуск потрачен. Пешка осталась на g7, посол на g8. Теперь ход чёрных.',
      'You spent a pass. The pawn stays on g7 and the envoy is on g8. Black moves now.',
    ],
    result: [
      'Ладья h8 взяла g8 под бой. Иммунитет защищает посла. Чтобы выиграть, белым нужно снять угрозу или сменить маршрут.',
      'The rook on h8 now controls g8. Immunity protects the envoy. To win, White must remove the threat or change routes.',
    ],
    start: () => create(positionFrom({ g6: Envoy, e8: -Envoy, g7: -Pawn, h6: -Rook })),
    answers: [move('g6', 'g8')],
    reply: move('h6', 'h8'),
  },
  {
    title: ['Перекройте выход', 'Cover the exit'],
    prompt: [
      'Чёрные выиграют, если к их ходу выход b1 останется вне боя. Найдите ход ладьи с a3, после которого она атакует b1.',
      'Black will win if the b1 exit stays safe until their turn. Find a move for the a3 rook that puts b1 under attack.',
    ],
    retry: [
      'Если ладья не атакует b1, чёрные сразу выиграют. Попробуйте a1 по горизонтали или b3 по вертикали.',
      'Black wins if the rook leaves b1 safe. Try a1 to cover it along the rank or b3 to cover it along the file.',
    ],
    result: [
      'Теперь ладья атакует b1. Чёрный посол остаётся на клетке благодаря иммунитету, а партия продолжается.',
      'The rook now attacks b1. Diplomatic immunity keeps Black’s envoy on its square and the game continues.',
    ],
    start: () => create(positionFrom({ e4: Envoy, b1: -Envoy, a3: Rook, h7: -Pawn })),
    answers: [move('a3', 'a1'), move('a3', 'b3')],
    discover: true,
  },
  {
    title: ['Получите новый пропуск', 'Earn a new pass'],
    prompt: [
      'У чёрных последний пропуск. Прыжок с e4 на e2 сокращает путь к их выходам. В конце этого хода обе стороны получат по новому пропуску.',
      'Black has one pass left. Jump from e4 to e2 to get closer to Black’s exits. Both sides gain a pass when this turn ends.',
    ],
    retry: ['Выберите чёрного посла на e4 и клетку e2.', 'Choose the black envoy on e4 and the e2 square.'],
    result: [
      'После прыжка у чёрных осталось ноль пропусков. Десятая пара завершилась, и обе стороны получили по одному.',
      'Black spent its last pass on the jump. The tenth pair of turns then ended, and both sides gained one.',
    ],
    start: () => create(positionFrom({ b3: Envoy, e4: -Envoy, e3: Pawn, h7: -Pawn }, 'black'), {
      ply: 19, passes: { white: 0, black: 1 },
    }),
    answers: [move('e4', 'e2')],
  },
  {
    title: ['Удержите выход', 'Hold the exit'],
    prompt: [
      'На этот раз оборона далеко от g8. Проведите посла с f7 на выход обычным шагом и проверьте, сможет ли соперник его перекрыть.',
      'This time the defenders are far from g8. Walk the envoy from f7 to the exit and check whether Black can close it.',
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
    answers: [move('f7', 'g8')],
    reply: move('a7', 'a6'),
  },
  {
    title: ['Оформите допуск', 'Claim a permit'],
    prompt: [
      `Ладья может перекрыть g8 одним ходом. Выберите посла на g7 и включите допуск за ${BASE_PERMIT_COST} пропуска. Он позволит удержать выход под одной атакой.`,
      `The rook can cover g8 in one move. Select the envoy on g7 and arm the permit for ${BASE_PERMIT_COST} passes so the exit can withstand one attacker.`,
    ],
    retry: [
      'Выберите посла на g7, включите допуск и коснитесь g8.',
      'Choose the envoy on g7, arm the permit and tap g8.',
    ],
    consequence: [
      `Посол на g8. Потрачено ${BASE_PERMIT_COST} пропуска. Чтобы сорвать проход, чёрным нужно атаковать выход двумя фигурами.`,
      `You spent ${BASE_PERMIT_COST} passes. Black can still stop the exit by covering it with two pieces.`,
    ],
    result: [
      'Ладья h8 атакует g8 одна. Допуск действует, и белые выигрывают.',
      'The rook on h8 attacks g8 alone. The permit holds and White wins.',
    ],
    start: () => create(positionFrom({ g7: Envoy, a8: -Envoy, a7: -Pawn, h6: -Rook }), {
      permitCost: BASE_PERMIT_COST, ply: (BASE_PERMIT_COST - 1) * REFILL_ROUNDS * 2,
      passes: { white: BASE_PERMIT_COST, black: BASE_PERMIT_COST },
    }),
    answers: [{ ...move('g7', 'g8'), priorityEntry: true }],
    reply: move('h6', 'h8'),
  },
  {
    title: ['Найдите запасной выход', 'Find the reserve exit'],
    prompt: [
      'Ладья на h8 держит оба выхода на восьмой горизонтали. После двадцатой пары открылся запасной выход на d7. Сверните на него с c7.',
      'The rook on h8 covers both eighth-rank exits. After twenty pairs of turns, d7 opened as a reserve exit. Step across from c7.',
    ],
    retry: ['Выберите посла c7 и новый выход d7 с меткой ◇.', 'Choose the envoy on c7 and the new d7 exit marked ◇.'],
    consequence: [
      'Посол вошёл на запасной выход. Теперь чёрным нужно атаковать d7. Посмотрите, что будет, если они оставят клетку без угроз.',
      'Your envoy took the reserve exit. Black needs to cover d7. See what happens if they leave the square safe.',
    ],
    result: [
      'Ладья по-прежнему держит восьмую горизонталь. Посол удержал запасной выход на d7, и белые выиграли.',
      'Black did not cover d7. The envoy held the reserve exit and White wins.',
    ],
    start: () => create(positionFrom({ c7: Envoy, e4: -Envoy, h8: -Rook, h7: -Pawn }), {
      profile: 'reserve', ply: 40, passes: { white: 3, black: 3 },
    }),
    answers: [move('c7', 'd7')],
    reply: move('h7', 'h6'),
  },
  {
    title: ['Депортируйте охрану', 'Expel a guard'],
    prompt: [
      'Ладья заняла выход g8. Выберите посла на g7 и оформите депортацию за пять пропусков. Займите клетку ладьи, чтобы открыть себе проход.',
      'A rook sits on the g8 exit. Select the g7 envoy and arm deportation for five passes. Take the rook’s square to open your route.',
    ],
    retry: [
      'Для победы нужна клетка g8. Включите депортацию и выберите ладью на выходе.',
      'To win you need g8. Arm deportation and choose the rook on the exit.',
    ],
    consequence: [
      'Ладья снята с доски, посол занял g8. Потрачено пять пропусков. Проверьте, смогут ли чёрные перекрыть выход своим ответом.',
      'The rook is removed and your envoy takes g8. Five passes are spent. Check whether Black can cover the exit with their reply.',
    ],
    result: [
      'Чёрные не смогли перекрыть g8. Посол удержал выход и выиграл. Депортация сняла охрану за один ход.',
      'Black could not cover g8. Your envoy held the exit and won. Deportation removed the guard in one turn.',
    ],
    start: () => create(positionFrom({ g7: Envoy, g8: -Rook, a8: -Envoy, a7: -Pawn, h6: -Pawn }), {
      rules: currentMatchRules, ply: 2 * FIRST_DEPORTATION_ROUND, passes: { white: 5, black: 3 },
    }),
    answers: [{ ...move('g7', 'g8'), deportation: true }],
    discover: true,
    reply: move('a7', 'a6'),
  },
]

export type Progress = { index: number; phase: 'move' | 'reply' | 'done'; answer?: number }
export const first: Progress = { index: 0, phase: 'move' }
export const progressKey = 'iva-table.right-of-passage.lesson.v1'

export function restoreProgress(value: unknown): Progress | null {
  if (!value || typeof value !== 'object') return null
  const { index, phase, answer } = value as Partial<Progress>
  if (typeof index !== 'number' || !Number.isInteger(index) || !exercises[index]) return null
  if (answer !== undefined && (!Number.isInteger(answer) || !exercises[index].answers[answer])) return null
  if (phase === 'move' || phase === 'done' || (phase === 'reply' && exercises[index].reply)) return { index, phase, answer }
  return null
}

export function lessonState(progress: Progress) {
  const exercise = exercises[progress.index]
  let state = exercise.start()
  if (progress.phase !== 'move') {
    state = apply(state, { kind: 'move', move: exercise.answers[progress.answer ?? 0] }, state.position.turn)
  }
  if (progress.phase === 'done' && exercise.reply) {
    state = apply(state, { kind: 'move', move: exercise.reply }, state.position.turn)
  }
  return state
}
