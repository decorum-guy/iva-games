import { Bishop, King, Knight, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import { MOVED, PERMIT, apply, create, diagram } from '../core/rules'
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
const firstBoard = { a1: King, h7: -King, c3: Bishop, f1: Rook, e6: -Pawn }
const factory = square('f5')
const site = square('c5')
const pair = { a1: King, h8: -King, b4: Pawn }
const paper = { [square('b4')]: PERMIT }
export const exercises: readonly Exercise[] = [
  {
    title: ['Получите разрешение', 'Get a permit'],
    start: () => create(diagram({ ...firstBoard, e4: Pawn, a7: -Pawn })),
    player: move('e4','e5'), reply: move('a7','a6'),
    prompt: ['На e6 путь закрыт. Чтобы позже свернуть к заводу f5, нужна печать слона c3. Подведите пешку e4 под его защиту на e5.',
      'The e6 pawn blocks your route. To turn toward the factory on f5 you need the c3 bishop’s stamp. Move your e4 pawn to e5, where the bishop protects it.'],
    retry: ['Выберите пешку e4, затем e5. От c3 до e5 открытая диагональ.', 'Select the pawn on e4, then e5. The c3–e5 diagonal is clear.'],
    consequence: ['Слон видит пешку. У нее есть разрешение и один переезд ↔. Сейчас ход черных.',
      'The bishop sees the pawn. It has a permit and one transfer ↔. Black moves next.'],
    result: ['Черные пошли a7–a6. Путь вперед по-прежнему закрыт, зато теперь можно уйти вбок.',
      'Black played a7–a6. The way forward is still blocked, but you can now step sideways.'],
  },
  {
    title: ['Откройте окно МФЦ', 'File at the office'],
    start: () => create(diagram({ ...firstBoard, e5: Pawn, a6: -Pawn }),{ files:{ [square('e5')]: PERMIT } }),
    player: move('e5','f5'), reply: move('a6','a5'),
    prompt: ['Завод f5 уже виден ладье f1. Переведите пешку с e5 на f5. Ладья примет ее заявление автоматически.',
      'The rook on f1 has a clear line to the factory. Move the e5 pawn sideways to f5. The rook will file its application automatically.'],
    retry: ['Сначала нажмите e5, затем соседнюю клетку f5 с белой табличкой.', 'Select e5, then the neighboring f5 square with the white plate.'],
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
    result: ['Король в безопасности. Окно закрыто. Белым придется снова открыть линию и ждать еще один ответ.',
      'King safe. Office closed. White must reopen the line and wait through another reply.'],
  },
  {
    title: ['Я только спросить!', 'Just a quick question!'],
    start: () => create(diagram({ a1: King, h8: -King, e5: Pawn, f5: Knight, d7: -Rook, f7: -Bishop, f1: Rook }),
      { files:{ [square('e5')]: PERMIT } }),
    player: move('e5','f5'),
    prompt: ['На заводе свой конь. Потратьте единственный переезд на обмен. Сначала выберите пешку e5, потом коня f5. Так вы еще и создадите вилку.',
      'Your own knight is on the job site. Spend your one transfer on a swap. Select the e5 pawn first, then the f5 knight to create a fork.'],
    retry: ['Обмен начинает пешка. Нажмите e5, затем своего коня f5.',
      'The pawn starts the swap. Tap e5, then your own knight on f5.'],
    result: ['Пешка подала заявление, а конь напал на d7 и f7. С соседним своим слоном тоже можно поменяться. Второго переезда у этой пешки уже нет.',
      'The pawn has filed. The knight attacks d7 and f7. You can also swap with a neighboring friendly bishop. This pawn has used its one transfer.'],
  },
  {
    title: ['Живая очередь', 'The waiting list'],
    start: () => create(diagram({ a1: King, h8: -King, e4: Pawn, f5:-Rook, f1:Rook }),
      { files:{ [square('e4')]: PERMIT }, queue:factory }),
    player: move('e4','f5'),
    prompt: ['Черная ладья взяла заявителя на f5. За ним стояла пешка e4 с разрешением. Заберите ладью этой пешкой, пока ваша ладья f1 видит завод.',
      'Black’s rook took the applicant on f5. The e4 pawn already has a permit. Recapture with that pawn while your f1 rook sees the factory.'],
    retry: ['Заберите ладью на f5 пешкой e4. Если взять ее ладьей, очередь пропадет.',
      'Use e4 to take the rook on f5. Recapturing with your rook loses your place.'],
    result: ['Первый договор подписан сразу! Печать до взятия, ответ в тот же ход и поддержка ладьи сохранили место.',
      'Hired immediately! An existing permit, an immediate recapture and rook support secured your place.'],
  },
  {
    title: ['Режим «Поручительство»', 'Optional sponsorship'],
    start: () => create(diagram({ ...pair, c4:Pawn, h5:-Rook }), { profile:'sponsor', files:paper, filled:[factory] }),
    player: move('c4','c5'), reply: move('h5','c5'),
    prompt: ['В этом режиме можно обойтись без ладьи. У пешки b4 есть разрешение. Сыграйте c4–c5, чтобы b4 поручилась за соседку по диагонали.',
      'In this mode you can file without a rook. The b4 pawn has a permit. Play c4–c5 so b4 can sponsor the pawn it protects diagonally.'],
    retry: ['Оставьте поручителя на b4. Выберите пешку c4 и отправьте ее на c5.',
      'Leave the sponsor on b4. Select the c4 pawn and send it to c5.'],
    consequence: ['Пешка b4 защищает c5. Достаточно ее разрешения. Посмотрите, что случится, если черные возьмут заявителя.',
      'The b4 pawn protects c5. Its permit is enough. See what happens if Black takes the applicant.'],
    result: ['Черные взяли пешку на c5. За поручителем сохранилось место, но только на один ход.',
      'Black captured the pawn on c5. The sponsor has kept its place for one move only.'],
  },
  {
    title: ['Следующий!', 'Next in line!'],
    start: () => create(diagram({ ...pair, c5:-Rook }), { profile:'sponsor', files:paper, filled:[factory], queue:site }),
    player: move('b4','c5'),
    prompt: ['Верните место в очереди. Сразу возьмите ладью c5 пешкой b4 с разрешением. Любой другой ход закроет очередь.',
      'Use your place in line. Recapture the c5 rook immediately with the permitted pawn on b4. Any other move loses the place.'],
    retry: ['У пешки b4 уже есть печать. Выберите ее, затем черную ладью на c5.',
      'The b4 pawn already has a permit. Select it, then the black rook on c5.'],
    result: ['Очередь сохранилась, повторного ожидания нет. Стройка и завод укомплектованы. Вы выиграли без мата!',
      'No second wait. Both jobs are filled. You won without checkmate!'],
  },
]

export type Progress = { index: number; phase: 'move' | 'reply' | 'done' }
export const first: Progress = { index: 0, phase: 'move' }
export const progressKey = 'iva-table.fms.lesson.v1'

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
