import { Bishop, King, Knight, Pawn, Rook, sameMove, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { MOVED, PERMIT, apply, create, diagram, moves, score } from '../core/rules'
import type { Profile, State } from '../core/rules'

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
  replyLabel?: Text
  alternative?: {
    from: 'move' | 'reply'
    label: Text
    result: Text
    start?: () => State
    move: Move
  }
}

const firstBoard = { a1: King, h7: -King, c3: Bishop, f1: Rook, e6: -Pawn }
const factory = square('f5')
const pair = { a1: King, h8: -King, b4: Pawn, b8: -Rook }
const paper = { [square('b4')]: PERMIT }
const queue = { a1: King, h8: -King, e4: Pawn, f1: Rook }
function applicationBeforeCapture() {
  return create(diagram({ ...queue, f5:Pawn, f8:-Rook },'black'), {
    files:{ [square('e4')]:PERMIT, [factory]: PERMIT | MOVED }, pending:[factory],
  })
}

export const exercises: readonly Exercise[] = [
  {
    title: ['К инспектору за печатью', 'A permit for the factory'],
    start: () => create(diagram({ ...firstBoard, e4: Pawn, a7: -Pawn })),
    player: move('e4','e5'), reply: move('a7','a6'),
    prompt: ['На заводе f5 пусто, а пешка идёт наискось только со взятием. Слон-инспектор видит по диагонали. Шагните пешкой под его защиту за печатью и талоном на переезд.',
      'Your pawn can’t take the diagonal shortcut to the empty factory on f5. The bishop is an inspector. Step onto its diagonal to earn a permit and one travel ticket.'],
    retry: ['От c3 до e5 открытая диагональ. Пешка e4 должна сама шагнуть на неё. Если подвести слона, печати не будет.',
      'The c3 bishop has a clear diagonal to e5. The e4 pawn must step onto it. Moving the bishop instead earns no permit.'],
    consequence: ['Слон c3 теперь защищает пешку e5. Печать даёт разрешение на работу. Значок ↔ рядом с пешкой означает, что у неё есть ещё и талон на один ход вбок.',
      'The bishop on c3 now guards e5. The stamp is a work permit. The ↔ by the pawn means it also has a ticket for one sideways move.'],
    alternative: {
      from: 'reply',
      label: ['А если слон позже?', 'Bishop moves last?'],
      start: () => create(diagram({ ...firstBoard, c3:0, d2:Bishop, e5:Pawn, a7:-Pawn })),
      move: move('d2','c3'),
      result: ['Те же клетки, но слон пришёл с d2 к стоящей пешке. На e5 нет ↔. Пешка не ходила, поэтому не получила ни печати, ни талона.',
        'Same squares, different order. The bishop moved from d2 while the pawn stood still. There’s no ↔ on e5. The pawn earned neither a permit nor a ticket.'],
    },
    result: ['Чёрные сыграли a7–a6. Пешка e6 мешает идти вперёд, но завод с белой табличкой теперь по соседству.',
      'Black played a7–a6 on the far wing. The e6 pawn still blocks the file, but the factory with the white sign is open beside your pawn.'],
  },
  {
    title: ['Подайте заявление', 'File an application'],
    start: () => lessonState({index:0,phase:'done'}),
    player: move('e5','f5'), reply: move('a6','a5'),
    prompt: ['Потратьте ↔ на шаг вбок к заводу. Так можно попасть только на пустое поле. Ладья f1 — окно МФЦ. Ей нужна свободная прямая до пешки с печатью. Ферзь её не заменит.',
      'Spend ↔ to step sideways onto the empty factory square. The rook on f1 runs the desk. It needs a clear rank or file to the pawn with a permit. A queen can’t do the job.'],
    retry: ['Выберите пешку e5. На f5 есть вакансия и прямая до ладьи. Вбок нельзя брать чужие фигуры.',
      'Select e5. Only f5 has both a job and a clear line to the rook. A sideways step can’t take an enemy piece.'],
    consequence: ['Талон потрачен, печать осталась. В конце хода ладья приняла заявление на f5. Многоточие (…) означает, что оно ждёт проверки. Пока 0/2. У чёрных один ход, чтобы помешать.',
      'The pawn spent its ticket but kept its permit. At the end of the move the rook accepted the application for f5. The dots (…) mean it’s pending. Still 0/2. Black gets one reply.'],
    alternative: {
      from: 'reply', move: move('e6','f5'),
      label: ['Взять до проверки', 'Take before approval'],
      result: ['Пешка e6 взяла заявителя на f5. Завод ещё не подписал договор, и заменить пешку здесь некому. У белых 0/2.',
        'The e6 pawn took the applicant on f5 before the factory signed. No other white pawn can take the job here. White still has 0/2.'],
    },
    result: ['Чёрные сыграли a6–a5. Линия f1–f5 открыта. Завод подписал договор ★. Это одно очко навсегда. Для стройки c5 нужна другая пешка.',
      'Black played a6–a5, leaving f1–f5 clear. The factory signed a contract ★. That point is yours for good. A different pawn must fill the job on c5.'],
  },
  {
    title: ['Одним ходом против двух угроз', 'Two threats, one defence'],
    start: () => create(diagram({ a1: King, g7: -King, c3: Bishop, a5: Rook, f5: Pawn, g6: -Knight },'black'),
      { files:{ [factory]: PERMIT | MOVED }, pending:[factory] }),
    player: move('g6','e5'),
    prompt: ['Здесь ладья уже на a5. Она приняла заявление с f5. Слон c3 дал шах королю g7. Перекройте конём обе линии, чтобы спасти короля и сорвать договор.',
      'The f5 pawn applied through the rook on a5. The c3 bishop checks your king on g7. Block both lines with one knight move to save your king and stop the contract.'],
    retry: ['Король может уйти, но тогда белые получат очко. Конь g6 достаёт до e5, где пересекаются диагональ слона и ряд ладьи.',
      'Moving the king would concede a point. The g6 knight can reach e5, where the bishop’s diagonal meets the rook’s rank.'],
    alternative: {
      from: 'move',
      label: ['А если уйти королём?', 'Move the king instead?'],
      move: move('g7','g8'),
      result: ['Король на g8 в безопасности. Шах заставил ответить, но не отменил заявление. Ладья по-прежнему видит f5, и белые получили очко.',
        'The king is safe on g8. Check forced a reply but didn’t cancel the application. The rook still sees f5, so White scores.'],
    },
    result: ['Конь на e5 закрыл шах и отрезал ладью от завода. Заявление сорвано из-за преграды. У белых 0/2. На f5 осталась печать ✓ без талона.',
      'The knight on e5 blocks the check and cuts the rook off from the factory. With the line blocked, the application fails. White has 0/2. The ✓ on f5 means a permit but no ticket.'],
  },
  {
    title: ['Попросите коня уступить', 'Ask the knight to swap'],
    start: () => create(diagram({ a1: King, h8: -King, e5: Pawn, f5: Knight, d7: -Rook, f7: -Bishop, f1: Rook }),
      { files:{ [square('e5')]: PERMIT } }),
    player: move('e5','f5'),
    prompt: ['На заводе стоит ваш конь. За талон пешка может поменяться местами с вашим конём или слоном на соседней клетке того же ряда. Как устроить вилку?',
      'Your knight is on the factory square. A pawn can spend its ticket to swap with a friendly knight or bishop beside it on the same rank. Can you set up a fork?'],
    retry: ['Талон у пешки e5. Выберите её, затем коня f5. После обмена конь будет атаковать две фигуры.',
      'The e5 pawn owns the ticket. Select it, then the knight on f5. From its new square the knight will attack two pieces.'],
    result: ['Пешка на f5 сохранила печать и подала заявление через ладью f1. Конь с e5 напал на ладью d7 и слона f7. Обмен стоил один талон и один ход.',
      'The pawn on f5 kept its permit and filed through the f1 rook. From e5 the knight forks the d7 rook and the f7 bishop. The swap cost one ticket and one turn.'],
  },
  {
    title: ['Успейте занять место', 'Keep the place in line'],
    start: () => play(applicationBeforeCapture(),move('f8','f5')),
    player: move('e4','f5'),
    prompt: ['Заявителя взяли. В живой очереди место держат один ход. Возьмите ладью другой пешкой, у которой уже была печать, но ещё нет работы. Ваша ладья должна видеть завод.',
      'Black took the applicant. You get one turn to fill the job from the waiting list. Recapture with an unhired pawn that already had a permit. Your rook must see the factory.'],
    alternative: {
      from:'move',
      label:['А если взять ладьёй?', 'What if the rook takes?'],
      move:move('f1','f5'),
      result:['Белая ладья взяла чёрную. На заводе нужна пешка. Единственный ответ потрачен, место потеряно. Счёт 0/2.',
        'Your rook took theirs. Only a pawn can take the job. You used the one reply and lost the place. Still 0/2.'],
    },
    retry: ['Живая очередь действует только сейчас. Возьмите ладью на f5 пешкой e4 с печатью. Ладья f1 должна видеть завод.',
      'This is your only chance. Recapture on f5 with the e4 pawn that already has a permit. Keep the f1 rook’s line to the factory open.'],
    result: ['Договор ★ подписан сразу. Свободная пешка с печатью тут же взяла ладью на f5. Ваша ладья видит завод. Второй проверки не будет.',
      'Your unhired pawn already had a permit and recaptured on f5 at once. Your rook sees f5, so the factory signs ★ without waiting another turn.'],
  },
  {
    title: ['Кто поручится за соседку?', 'Who can vouch for a pawn?'],
    start: () => create(diagram({ ...pair, c4:Pawn, h5:-Rook }), { profile:'sponsor', files:paper, filled:[factory] }),
    player: move('c4','c5'), reply: move('h5','c5'),
    replyLabel: ['Взять заявителя','Take applicant'],
    alternative: {
      from:'reply',
      label:['Взять поручителя','Take sponsor'],
      move:move('b8','b4'),
      result:['Ладья b8 взяла поручителя b4. На c5 нет ни другой поддержки, ни своей печати с ладьёй. Заявление сорвано. В очереди места нет, ведь заявитель цел.',
        'The b8 rook took the sponsor on b4. The c5 pawn has no other sponsor and can’t file through a rook. The applicant is still there, so no place opens up on the waiting list.'],
    },
    prompt: ['Ладья по-прежнему принимает заявления. Есть и другой путь. Пешка b4 уже с печатью, ещё без работы и защищает c5 по диагонали. Отправьте соседку на стройку под её защиту.',
      'You can still file through a rook. The b4 pawn can also act as a sponsor. It has a permit, hasn’t been hired and guards c5 diagonally. Send its neighbour to the site.'],
    retry: ['Пешку b4 оставьте на месте. Чтобы она поручилась за соседку, сыграйте c4–c5. Заявителю не нужны своя печать и ладья.',
      'Keep the sponsor on b4. Play c4–c5 into its protection. The applicant needs neither a permit of its own nor a rook.'],
    consequence: ['На c5 подано заявление. Поручитель заменил и печать, и ладью. Талона на ход вбок у заявителя нет. Для живой очереди ладья тоже не нужна. Какое взятие опасно для чёрных?',
      'The pawn filed on c5 without a rook or a permit of its own. It gets no ticket. The waiting list also works without a rook here. Which capture is dangerous for Black?'],
    result: ['Чёрные взяли заявителя на c5. Место в живой очереди сохраняется до конца хода белых. Поручитель b4 сохранил печать.',
      'Black took the applicant on c5. The place is held for one reply. The sponsor on b4 still has its permit.'],
  },
  {
    title: ['Второй договор', 'The second contract'],
    start: () => lessonState({index:5,phase:'done',profile:'sponsor'}),
    player: move('b4','c5'),
    prompt: ['Белые уже заняли завод. Своей ладьи у них нет. В «Поручительстве» для живой очереди она не нужна. Как получить второй договор до ответа чёрных?',
      'White has the factory. Under Sponsorship you need no rook to claim a place in line. How can you fill the second job before Black gets another move?'],
    retry: ['У свободной пешки b4 печать была ещё до взятия. Возьмите ею ладью на c5 сейчас, пока место не потеряно.',
      'The unhired b4 pawn already had a permit. Use it to take the rook on c5 while the place is still yours.'],
    result: ['Завод f5 нанял первую пешку. Стройка c5 сразу подписала договор со второй. Два договора ★, победа белых 2/2 без мата.',
      'The site on c5 hired a second pawn at once. The factory on f5 hired the first. Two contracts ★ give White a 2/2 win without checkmate.'],
  },
]

type Phase = 'move' | 'reply' | 'done' | 'alternative' | 'workerAtRisk' | 'workerTaken' | 'capture' | 'delay' | 'delayedReply' | 'late' | 'compare' | 'quiet'
export type Progress = { index: number; phase: Phase; profile?: Profile }
  | { index: number; phase: 'practice' | 'respond'; turns: Move[]; profile?: Profile }
export type LessonFrame = {
  stage: Progress
  selected?: number
  retry?: number
  hint?: boolean
  promotion?: number
  flipped?: boolean
}
export const first: Progress = { index: 0, phase: 'move' }
export const progressKey = 'iva-table.fms.lesson.v1'
export const practiceLimit = 12

function play(state: State, move: Move) {
  return apply(state, { kind:'move', move }, state.position.turn)
}

// Keep the player's position visible before each practice reply. Reconstruct
// both halves of a turn from the same short list of validated player moves.
function practiceState(turns: Move[], profile: Profile = 'standard', beforeReply = false) {
  let state = create(undefined, { profile })
  if (turns.length > practiceLimit || (beforeReply && !turns.length)) return null
  for (const [i, turn] of turns.entries()) {
    if (state.end || score(state, 'white')) return null
    const next = apply(state, { kind:'move', move:turn }, 'white')
    if (next === state) return null
    state = next
    if (beforeReply && i === turns.length - 1) return state.end || score(state,'white') ? null : state
    if (state.end || score(state, 'white')) continue
    const choices = moves(state)
    const knight = state.position.board[square('b8')] === -Knight ? move('b8','c6') : move('c6','b8')
    const reply = choices.find(m => sameMove(m,knight) && !state.position.board[m.to]) ?? choices[0]
    state = play(state, reply)
  }
  return state
}

export function practiceMove(stage: Extract<Progress, { turns: Move[] }>, turn: Move): Progress {
  const turns = [...stage.turns, turn]
  const reply = practiceState(turns, stage.profile, true)
  return { ...stage, turns, phase: reply ? 'respond' : 'practice' }
}

export function restoreProgress(value: unknown): Progress | null {
  if (!value || typeof value !== 'object') return null
  const { index, phase, turns, profile } = value as { index?: number; phase?: string; turns?: unknown; profile?: Profile }
  if (typeof index !== 'number' || !Number.isInteger(index) || !exercises[index]) return null
  if (profile !== undefined && profile !== 'standard' && profile !== 'sponsor') return null
  if (phase === 'practice' || phase === 'respond') {
    return index === 6 && Array.isArray(turns) && practiceState(turns, profile, phase === 'respond')
      ? { index, phase, turns, profile } : null
  }
  if (index < 5 && profile === 'sponsor' || index === 6 && profile === 'standard') return null
  if (index === 5 && profile === 'standard' && phase !== 'move' && phase !== 'done' && phase !== 'compare') return null
  if (phase === 'alternative' && exercises[index].alternative ||
    index === 1 && (phase === 'workerAtRisk' || phase === 'workerTaken') ||
    index === 4 && (phase === 'capture' || phase === 'delay' || phase === 'delayedReply' || phase === 'late') ||
    index === 5 && (phase === 'compare' || phase === 'quiet') ||
    phase === 'move' || phase === 'done' || phase === 'reply' && exercises[index].reply) {
    return { index, phase, profile }
  }
  return null
}

export function restoreFrame(raw: unknown): LessonFrame | null {
  if (!raw || typeof raw !== 'object') return null
  const { stage: value, selected, retry, hint, promotion, flipped } = raw as LessonFrame
  const stage = restoreProgress(value)
  if (!stage || [selected,retry,promotion].some(v => v !== undefined && (!Number.isInteger(v) || v < 0 || v > 63))) return null
  if (hint !== undefined && typeof hint !== 'boolean' || flipped !== undefined && typeof flipped !== 'boolean') return null
  if (selected !== undefined && (stage.phase === 'move' ? selected !== exercises[stage.index].player.from :
    stage.phase !== 'practice' || lessonState(stage).position.board[selected] <= 0)) return null
  if (promotion !== undefined && (stage.phase !== 'practice' ||
    !moves(lessonState(stage)).some(m => m.promotion && m.from === selected && m.to === promotion))) return null
  return { stage, selected, retry, hint, promotion, flipped }
}

export function lessonState(progress: Progress): State {
  const {index,phase,profile} = progress
  if ('turns' in progress) return practiceState(progress.turns, profile, phase === 'respond')!
  if (phase === 'capture') return applicationBeforeCapture()
  if (phase === 'workerAtRisk' || phase === 'workerTaken') {
    const signed = lessonState({index:1,phase:'done'})
    const waiting = play(signed,move('a1','b1'))
    return phase === 'workerAtRisk' ? waiting : play(waiting,move('e6','f5'))
  }
  const exercise = exercises[index]
  const alternative = phase === 'alternative' ? exercise.alternative : undefined
  let state = alternative?.start?.() ?? exercise.start()
  if (index === 5 && (phase === 'compare' || profile === 'standard')) {
    state = create(state.position, { profile:'standard', files:state.files, filled:state.filled })
  }
  if (phase === 'move' || phase === 'compare') return state
  if (phase === 'delay' || phase === 'delayedReply' || phase === 'late') {
    const delayed = play(state,move('a1','b1'))
    if (phase === 'delay') return delayed
    const reply = play(delayed,move('h8','g8'))
    return phase === 'delayedReply' ? reply : play(reply, exercise.player)
  }
  if (!alternative?.start && alternative?.from !== 'move') state = play(state, exercise.player)
  if (phase === 'quiet') return play(state,move('h8','g8'))
  const reply = phase === 'done' && !(index === 5 && profile === 'standard') ? exercise.reply : alternative?.move
  return reply ? play(state,reply) : state
}

export function nextExercise(index: number): Progress {
  return { index, phase: index === 4 ? 'capture' : index === 5 ? 'compare' : 'move' }
}

export function legacyFrames(raw: unknown): LessonFrame[] {
  const saved = restoreProgress(raw)
  if (!saved) return []
  const frames: LessonFrame[] = []
  function add(stage: Progress) { frames.push({ stage }) }
  for (let index = 0; index <= saved.index; index++) {
    const current = index === saved.index
    const exercise = exercises[index]
    const before = nextExercise(index)
    if (before.phase !== 'move') add(before)
    if (current && saved.phase === 'move') break
    add({ index,phase:'move' })
    if (exercise.reply && !(current && (saved.phase === 'reply' || saved.phase === 'alternative' && exercise.alternative?.from === 'move'))) {
      add({ index,phase:'reply' })
    }
    if (!current || 'turns' in saved) add({ index,phase:'done' })
  }
  if ('turns' in saved) {
    for (let i=0; i<saved.turns.length; i++) {
      const before: Progress = { index:6, phase:'practice', turns:saved.turns.slice(0,i), profile:saved.profile }
      add(before)
      // A checkmating move ends practice without a turn for Black.
      const next = practiceMove(before,saved.turns[i])
      if (next.phase === 'respond') add(next)
    }
  }
  add(saved)
  return frames
}

// Show the line before the move and shorten it to the blocker afterwards.
// Existing applications are linked separately by the match board.
export function studyLines(stage: Progress): [number,number][] {
  const line = (a:string, b:string):[number,number] => [square(a),square(b)]
  const {index,phase} = stage
  if ('turns' in stage) return []
  if (index === 0) return [line('c3','e5')]
  if (phase === 'workerAtRisk') return [line('e6','f5')]
  if (index === 1 && (phase === 'move' || phase === 'done')) return [line('f1','f5')]
  if (index === 2) {
    if (phase === 'move') return [line('c3','g7')]
    return phase === 'done' ? [line('c3','e5'), line('a5','e5')] : [line('a5','f5')]
  }
  if (index === 3 && phase === 'done') return [line('e5','d7'),line('e5','f7')]
  if (index === 4 && ['move','delay','delayedReply','done'].includes(phase)) return [line('f1','f5')]
  if (index === 5 && (phase === 'compare' || phase === 'move' || phase === 'quiet' || phase === 'done' && stage.profile === 'standard')) return [line('b4','c5')]
  return []
}
