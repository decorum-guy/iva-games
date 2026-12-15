import { Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { BASE_PERMIT_COST, Envoy, FIRST_DEPORTATION_ROUND, REFILL_ROUNDS, apply, create, currentMatchRules, positionFrom } from '../core/rules'
import type { PassageMove, Profile, State } from '../core/rules'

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
      'Посол обычно шагает на соседнее пустое поле. Здесь мешает чужая пешка g7. Перепрыгните её по прямой к выходу. Метка ↟ означает прыжок за один пропуск.',
      'An envoy usually steps to an empty adjacent square. The black pawn on g7 blocks the exit. Jump straight over it. The ↟ marks a jump that costs one pass.',
    ],
    retry: ['Прыжок идёт через чужую фигуру по прямой на пустое поле. Выберите посла на g6 и отмеченную цель g8.', 'Jump straight over an enemy piece to an empty square. Choose the g6 envoy and the g8 exit.'],
    consequence: [
      'Пропуск потрачен. Пешка осталась на g7, посол на g8. Теперь ход чёрных. Если они не атакуют выход, белые выиграют.',
      'You spent a pass. The pawn stays on g7 and the envoy is on g8. Black must attack the exit now or lose.',
    ],
    result: [
      'Ладья h8 взяла g8 под бой. Красная рамка предупреждает об атаке. Иммунитет спас посла, но для победы нужно отогнать ладью или уйти к другому выходу.',
      'The rook on h8 now controls g8. Red marks a contested exit. Your envoy is immune to capture. Drive the rook away or try the other exit.',
    ],
    start: () => create(positionFrom({ g6: Envoy, e8: -Envoy, g7: -Pawn, h6: -Rook })),
    answers: [move('g6', 'g8')],
    reply: move('h6', 'h8'),
  },
  {
    title: ['Перекройте выход', 'Cover the exit'],
    prompt: [
      'Чёрный посол уже на b1. У белых один ход, чтобы помешать ему выиграть. С каких двух полей ладья сможет атаковать выход?',
      'Save the game as White. Black’s envoy has reached b1. How can your rook cover the exit in a single move? Two moves work.',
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
      'Играйте за чёрных. После каждого десятого хода чёрных обе стороны получают по пропуску. Потратьте последний на прыжок к первой горизонтали до пополнения.',
      'Play Black. Every tenth Black move gives both sides one new pass. Spend your last pass to jump towards rank one just before the refill.',
    ],
    retry: ['Выберите чёрного посла на e4 и клетку e2.', 'Choose the black envoy on e4 and the e2 square.'],
    result: [
      'На прыжок ушёл последний пропуск. Это был десятый ход чёрных, поэтому обе стороны тут же получили по одному.',
      'Black used the last pass to jump. It was Black’s tenth move, so both sides immediately received a pass.',
    ],
    start: () => create(positionFrom({ b3: Envoy, e4: -Envoy, e3: Pawn, h7: -Pawn }, 'black'), {
      ply: 19, passes: { white: 0, black: 1 },
    }),
    answers: [move('e4', 'e2')],
  },
  {
    title: ['Удержите выход', 'Hold the exit'],
    prompt: [
      'Белый посол в шаге от выхода. Его никто не охраняет. Войдите без пропуска. Успеют ли чёрные взять выход под бой?',
      'White’s envoy is one step from an unguarded exit. Enter without spending a pass and see if Black can contest it.',
    ],
    retry: ['Выберите белого посла на f7 и выход g8.', 'Choose the white envoy on f7 and the g8 exit.'],
    consequence: [
      'Посол на g8. Чёрные пока не атакуют выход. У них остался один ход, чтобы помешать вам победить.',
      'The envoy on g8 is safe. See whether Black’s reply changes that.',
    ],
    result: [
      'Чёрная пешка пошла с a7 на a6, далеко от выхода. Ход вернулся к белым, а g8 по-прежнему не под боем. Белые выиграли.',
      'Black played a7–a6, far from the exit. It’s White’s turn again and g8 is still safe. White wins.',
    ],
    start: () => create(positionFrom({ f7: Envoy, e4: -Envoy, a7: -Pawn })),
    answers: [move('f7', 'g8')],
    reply: move('a7', 'a6'),
  },
  {
    title: ['Оформите допуск', 'Claim a permit'],
    prompt: [
      `Чёрная ладья снова успеет атаковать выход. С допуском посол выдержит одну атаку. Шаг с допуском стоит ${BASE_PERMIT_COST} пропуска, прыжок — 4. Сравните с обычным входом.`,
      `The rook can reach the exit again. A permit lets you withstand one attack. Pay ${BASE_PERMIT_COST} passes for a step or 4 for a jump. Compare this with walking in for free.`,
    ],
    retry: [
      'Выберите посла на g7, включите допуск и коснитесь g8.',
      'Choose the envoy on g7, select Permit and tap g8.',
    ],
    consequence: [
      `Посол на g8. Потрачено ${BASE_PERMIT_COST} пропуска. Чтобы сорвать проход, чёрным нужно атаковать выход двумя фигурами.`,
      `Your envoy reached g8 for ${BASE_PERMIT_COST} passes. Black needs two pieces attacking the exit to stop you.`,
    ],
    result: [
      'Ладья h8 атакует g8 одна. Допуск действует, и белые выигрывают.',
      'The rook on h8 attacks g8 alone. The permit holds and White wins.',
    ],
    start: () => create(positionFrom({ g7: Envoy, a8: -Envoy, a7: -Pawn, h6: -Rook }), {
      permitCost: BASE_PERMIT_COST, ply: (BASE_PERMIT_COST - 1) * REFILL_ROUNDS * 2,
      passes: { white: BASE_PERMIT_COST, black: BASE_PERMIT_COST },
    }),
    answers: [{ ...move('g7', 'g8'), priorityEntry: true }, move('g7','g8')],
    reply: move('h6', 'h8'),
  },
  {
    title: ['Найдите запасной выход', 'Find the reserve exit'],
    prompt: [
      'В режиме «Запасной выход» допуска нет. После 20-го хода чёрных открываются d7 для белых и d2 для чёрных (◇). Обойдите ладью, которая держит оба обычных выхода.',
      'Reserve exit removes permits. After Black’s 20th move, ◇ opens on d7 for White and d2 for Black. Bypass the rook that guards both regular exits.',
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
    title: ['Освободите выход', 'Clear the exit'],
    prompt: [
      'Снова «Два выхода». После 20-го хода чёрных доступна депортация. За 5 пропусков посол занимает место соседней чужой фигуры, кроме посла. Как убрать охрану и выйти?',
      'Back to Two exits. After Black’s 20th move, deportation lets the envoy take the place of an adjacent enemy piece for five passes. Envoys are immune. How can you clear the exit and enter?',
    ],
    retry: [
      'Для победы нужна клетка g8. Включите депортацию и выберите ладью на выходе.',
      'To win you need g8. Choose Deportation and select the rook on the exit.',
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

export type Progress = {
  index: number
  phase: 'move' | 'reply' | 'done' | 'quiet'
  answer?: number
  cheap?: boolean
  selected?: number
  payment?: 'permit' | 'deportation'
  retry?: boolean
  hint?: boolean
  flipped?: boolean
  destination?: Profile
}
export const first: Progress = { index: 0, phase: 'move' }
export const progressKey = 'iva-table.right-of-passage.lesson.v1'

export function restoreProgress(value: unknown): Progress | null {
  if (!value || typeof value !== 'object') return null
  const {index,phase,answer,cheap,selected,payment,retry,hint,flipped,destination} = value as Progress
  const exercise = exercises[index]
  if (!Number.isInteger(index) || !exercise) return null
  if (answer !== undefined && (!Number.isInteger(answer) || !exercise.answers[answer])) return null
  if (!(phase === 'move' || phase === 'done' || phase === 'reply' && exercise.reply || phase === 'quiet' && index === 0)) return null
  if (selected !== undefined && (phase !== 'move' || selected !== exercise.answers[0].from)) return null
  if (payment !== undefined && (selected === undefined ||
    !(index === 4 && payment === 'permit' || index === 6 && payment === 'deportation'))) return null
  if ([retry,hint,flipped,cheap].some(v=>v !== undefined && typeof v !== 'boolean') || cheap && index !== 4) return null
  if (destination !== undefined && !['standard','permit','reserve'].includes(destination)) return null
  return {index,phase,answer,cheap,selected,payment,retry,hint,flipped,destination}
}

export function legacyFrames(raw: unknown) {
  const saved = restoreProgress(raw)
  if (!saved) return []
  const frames: Progress[] = []
  for (let index=0; index<=saved.index; index++) {
    if (index === saved.index && saved.phase === 'move') break
    frames.push({index,phase:'move'})
    if (exercises[index].reply && (index < saved.index || saved.phase === 'done')) frames.push({index,phase:'reply'})
    if (index < saved.index) frames.push({index,phase:'done'})
  }
  return [...frames,saved]
}

export function lessonState(progress: Progress) {
  const exercise = exercises[progress.index]
  const start = exercise.start()
  const profile = progress.cheap ? 'permit' : progress.index === 5 ? 'reserve' : 'standard'
  let state = create(start.position, { profile, rules:currentMatchRules, ply:start.ply, passes:start.passes,
    permitCost:profile === 'standard' ? BASE_PERMIT_COST : undefined })
  if (progress.phase !== 'move') {
    state = apply(state, { kind:'move',move:exercise.answers[progress.answer ?? 0] }, state.position.turn)
  }
  const reply = progress.phase === 'quiet' ? move('e8','e7') : progress.phase === 'done' ? exercise.reply : undefined
  return reply ? apply(state, { kind:'move', move:reply }, state.position.turn) : state
}
