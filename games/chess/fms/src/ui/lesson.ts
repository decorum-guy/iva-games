import { Bishop, King, Knight, Pawn, Rook, sameMove, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { MOVED, PERMIT, apply, create, diagram, moves, score } from '../core/rules'
import type { State } from '../core/rules'

type Text = readonly [ru: string, en: string]
const move = (from: string, to: string): Move => ({ from: square(from), to: square(to) })
type Exercise = {
  title: Text
  prompt: Text
  retry: Text
  selectedRetry?: Text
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
const site = square('c5')
const pair = { a1: King, h8: -King, b4: Pawn, b8: -Rook }
const paper = { [square('b4')]: PERMIT }
export const exercises: readonly Exercise[] = [
  {
    title: ['Получите разрешение', 'Get a permit'],
    start: () => create(diagram({ ...firstBoard, e4: Pawn, a7: -Pawn })),
    player: move('e4','e5'), reply: move('a7','a6'),
    prompt: ['Слон c3 уже на месте. Сыграйте e4–e5 под его защиту. Печать получает только пешка, которая сама сделала ход.',
      'The bishop is already on c3. Play e4–e5 into its protection. Only a pawn that moves earns a permit.'],
    retry: ['Выберите пешку e4, затем e5. От c3 до e5 открытая диагональ.', 'Select the pawn on e4, then e5. The c3–e5 diagonal is clear.'],
    consequence: ['Печать получена. Если бы пешка уже стояла на e5, а слон пришел на c3 позже, печати бы не было.',
      'Permit issued. If the pawn were already on e5 and the bishop arrived on c3 later, there would be no permit.'],
    alternative: {
      from:'reply',
      label:['А если слон позже?', 'Bishop moves last?'],
      start: () => create(diagram({ ...firstBoard, c3:0, d2:Bishop, e5:Pawn, a7:-Pawn })),
      move:move('d2','c3'),
      result:['Та же расстановка, но последним ходил слон d2–c3. У пешки e5 нет печати и переезда. Сравните отметку на e5.',
        'Same position, but the bishop moved last, d2–c3. The e5 pawn has no permit or transfer. Compare its marker.'],
    },
    result: ['После a7–a6 путь вперед закрыт. Теперь у пешки есть один переезд ↔ вбок. Печать останется и после переезда.',
      'After a7–a6 the way ahead is blocked. You have one sideways transfer ↔. The pawn keeps its permit after moving.'],
  },
  {
    title: ['Откройте окно МФЦ', 'File at the office'],
    start: () => create(diagram({ ...firstBoard, e5: Pawn, a6: -Pawn }),{ files:{ [square('e5')]: PERMIT } }),
    player: move('e5','f5'), reply: move('a6','a5'),
    prompt: ['Переезд на пустую клетку влево или вправо не берет фигур. Перейдите с e5 на f5. Ладья f1 видит завод и примет заявление.',
      'Step left or right into an empty square. You cannot capture sideways. Move e5–f5 so the rook on f1 can file at the factory.'],
    retry: ['Сначала нажмите e5, затем соседнюю клетку f5 с белой табличкой.', 'Select e5, then the neighboring f5 square with the white plate.'],
    selectedRetry: ['На d5 можно переехать, но вы потратите талон мимо завода. Пешка уже выбрана. Нажмите f5.',
      'Moving to d5 is legal but spends the transfer away from the factory. The pawn is selected. Tap f5.'],
    consequence: ['Заявление принято, счет пока 0 из 2. У черных один ход, чтобы взять пешку или отрезать ее от ладьи.',
      'Application filed. Still 0 of 2. Black gets one turn to take the pawn or cut it off from the rook.'],
    result: ['Линия f1–f5 осталась открыта. Пешку приняли на завод. Счет 1 из 2. Даже если пешку возьмут, договор останется.',
      'The f1–f5 line stayed open. Factory job filled, 1 of 2. Even if the pawn is captured, the contract stands.'],
  },
  {
    title: ['Обеденный перерыв', 'Out to lunch'],
    start: () => create(diagram({ a1: King, g7: -King, c3: Bishop, a5: Rook, f5: Pawn, g6: -Knight },'black'),
      { files:{ [factory]: PERMIT | MOVED }, pending:[factory] }),
    player: move('g6','e5'),
    prompt: ['Вы за черных. Слон c3 дал шах, ладья a5 оформляет пешку f5. Прыгните конем g6 на пересечение обеих линий — e5.',
      'Play Black. The c3 bishop gives check and the a5 rook is filing for f5. Jump from g6 to e5 with the knight to block both lines.'],
    retry: ['Конь g6 может закрыть и диагональ слона, и ряд ладьи. Выберите g6, затем e5.',
      'The g6 knight can block both the diagonal and the rook’s rank. Pick g6, then e5.'],
    result: ['Шах снят, линия ладьи перекрыта. Именно это сорвало оформление. Сам по себе шах договору не мешает.',
      'Check blocked. Cutting off the rook stopped the application. Check alone does not stop a hire.'],
  },
  {
    title: ['Я только спросить!', 'Just a quick question!'],
    start: () => create(diagram({ a1: King, h8: -King, e5: Pawn, f5: Knight, d7: -Rook, f7: -Bishop, f1: Rook }),
      { files:{ [square('e5')]: PERMIT } }),
    player: move('e5','f5'),
    prompt: ['За тот же талон пешка меняется с конем или слоном своего цвета слева или справа. Выберите e5, затем коня f5. Он даст вилку с e5.',
      'The same transfer buys a swap with a friendly knight or bishop one square left or right. Pick e5, then the f5 knight. It will fork from e5.'],
    retry: ['Обмен начинает пешка. Нажмите e5, затем своего коня f5.',
      'The pawn starts the swap. Tap e5, then your own knight on f5.'],
    result: ['Пешка подала заявление, конь напал на d7 и f7. Талон потрачен. У пешки осталась печать.',
      'Application filed. The knight attacks d7 and f7. The pawn has spent its transfer and kept its permit.'],
  },
  {
    title: ['Живая очередь', 'The waiting list'],
    start: () => create(diagram({ a1: King, h8: -King, e4: Pawn, f5:-Rook, f1:Rook }),
      { files:{ [square('e4')]: PERMIT }, queue:factory }),
    player: move('e4','f5'),
    prompt: ['Ладья взяла заявителя на f5. Ответьте сейчас пешкой, у которой уже есть печать. Для мгновенного договора ладья f1 должна видеть f5.',
      'A rook took the f5 applicant. Recapture now with a pawn that already has a permit. The f1 rook must see f5 to sign at once.'],
    alternative: {
      from:'move',
      label:['А если взять ладьей?', 'What if the rook takes?'],
      move:move('f1','f5'),
      result:['Ладья забрала фигуру, но на f5 нет пешки. Место в очереди потеряно, договоров по-прежнему 0.',
        'The rook captured, but there is no pawn on f5. The place is lost and the score is still zero.'],
    },
    retry: ['Заберите ладью на f5 пешкой e4. Если взять ее ладьей, очередь пропадет.',
      'Use e4 to take the rook on f5. Recapturing with your rook loses your place.'],
    result: ['Первый договор подписан сразу! Печать до взятия, ответ в тот же ход и поддержка ладьи сохранили место.',
      'Hired immediately! An existing permit, an immediate recapture and rook support secured your place.'],
  },
  {
    title: ['Режим «Поручительство»', 'Optional sponsorship'],
    start: () => create(diagram({ ...pair, c4:Pawn, h5:-Rook }), { profile:'sponsor', files:paper, filled:[factory] }),
    player: move('c4','c5'), reply: move('h5','c5'),
    replyLabel: ['Взять заявителя','Take applicant'],
    alternative: {
      from:'reply',
      label:['Взять поручителя','Take sponsor'],
      move:move('b8','b4'),
      result:['Ладья b8 взяла поручителя b4. У c5 нет поддержки, заявление сорвано. Сравните с взятием заявителя.',
        'The b8 rook took the b4 sponsor. Without support, the application on c5 failed. Compare taking the applicant.'],
    },
    prompt: ['Завод f5 уже занят. Свободная пешка b4 с печатью поручится за соседку по диагонали. Сыграйте c4–c5 без печати и ладьи.',
      'The f5 job is filled. The unhired b4 pawn has a permit and can sponsor a pawn it guards diagonally. Play c4–c5 without a permit or rook.'],
    retry: ['Оставьте поручителя на b4. Выберите пешку c4 и отправьте ее на c5.',
      'Leave the sponsor on b4. Select the c4 pawn and send it to c5.'],
    consequence: ['Если забрать заявителя c5, пешка b4 сможет ответить и сразу получить договор. Безопаснее убрать поручителя b4.',
      'Taking the applicant on c5 lets b4 recapture for an instant contract. Removing the sponsor on b4 is safer.'],
    result: ['Черные взяли пешку на c5. За поручителем сохранилось место, но только на один ход.',
      'Black captured the pawn on c5. The sponsor has kept its place for one move only.'],
  },
  {
    title: ['Следующий!', 'Next in line!'],
    start: () => create(diagram({ ...pair, c5:-Rook }), { profile:'sponsor', files:paper, filled:[factory], queue:site }),
    player: move('b4','c5'),
    prompt: ['В этом режиме для живой очереди ладья не нужна. Возьмите ладью c5 пешкой b4 прямо сейчас и получите второй договор.',
      'The waiting list needs no rook in this mode. Take the c5 rook with the b4 pawn right now to sign your second contract.'],
    retry: ['У пешки b4 уже есть печать. Выберите ее, затем черную ладью на c5.',
      'The b4 pawn already has a permit. Select it, then the black rook on c5.'],
    result: ['Очередь сохранилась, повторного ожидания нет. Стройка и завод укомплектованы. Вы выиграли без мата!',
      'No second wait. Both jobs are filled. You won without checkmate!'],
  },
]

export type Progress = { index: number; phase: 'move' | 'reply' | 'alternative' | 'done' }
  | { index: number; phase: 'practice'; turns: Move[] }
export const first: Progress = { index: 0, phase: 'move' }
export const progressKey = 'iva-table.fms.lesson.v1'
export const practiceLimit = 12

// Keep practice independent of the match save. Replay only the player's moves.
function practiceState(turns: Move[]) {
  let state = create()
  for (const turn of turns) {
    if (state.end || score(state, 'white')) return null
    const next = apply(state, { kind:'move', move:turn }, 'white')
    if (next === state) return null
    if (next.end || score(next, 'white')) {
      state = next
      continue
    }
    const choices = moves(next)
    const knight = next.position.board[square('b8')] === -Knight ? move('b8','c6') : move('c6','b8')
    const reply = choices.find(m => sameMove(m,knight) && !next.position.board[m.to]) ?? choices[0]
    state = apply(next, { kind:'move', move:reply }, 'black')
  }
  return state
}

export function restoreProgress(value: unknown): Progress | null {
  if (!value || typeof value !== 'object') return null
  const { index, phase, turns } = value as { index?: number; phase?: string; turns?: unknown }
  if (typeof index !== 'number' || !Number.isInteger(index) || !exercises[index]) return null
  if (phase === 'practice' && index === exercises.length - 1 && Array.isArray(turns) &&
      turns.length <= practiceLimit && practiceState(turns)) return { index, phase, turns }
  if (phase === 'alternative' && exercises[index].alternative) return { index, phase }
  if (phase === 'move' || phase === 'done' || (phase === 'reply' && exercises[index].reply)) return { index, phase }
  return null
}

export function lessonState(progress: Progress) {
  if (progress.phase === 'practice') return practiceState(progress.turns)!
  const exercise = exercises[progress.index]
  const alternative = progress.phase === 'alternative' ? exercise.alternative : undefined
  let state = alternative?.start?.() ?? exercise.start()
  if (!alternative?.start && (alternative?.from ?? progress.phase) !== 'move') {
    state = apply(state, { kind: 'move', move: exercise.player }, state.position.turn)
  }
  const reply = progress.phase === 'done' ? exercise.reply : alternative?.move
  if (reply) state = apply(state, { kind:'move', move:reply }, state.position.turn)
  return state
}
