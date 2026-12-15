import { applyAction, createInitialState, isLegalAction, parseSquare, positionKey, previewAction, representativeActions, squareName } from "../core";
import type { Action, PieceType, PlayAction, Side, State } from "../core";
import type { Language } from "./words";
function fixture(entries: [Side, PieceType, string][]): State {
  const s = createInitialState();
  s.pieces = entries.map(([side, type, sq], i) => ({
    id: "t" + i,
    side,
    type,
    square: parseSquare(sq),
    origin: parseSquare(sq),
    moved: true,
  }));
  s.repetition = { [positionKey(s)]: 1 };
  return s;
}
export interface Lesson {
  title: Record<Language, string>;
  body: Record<Language, string>;
  after: Record<Language, string>;
  preview: Record<Language, string>;
  help: Record<Language, string>;
  state: () => State;
  accept: (a: Action) => boolean;
  hint: [string, string];
}
function words(ru:string, en:string) { return {ru,en} }
const advance: PlayAction = {kind:'order',piece:'P',order:'QUIET_2'}
export const lessons: Lesson[] = [
  {
    title: words('Восемь голосов','Eight voices'),
    body: words('Займи весь четвёртый ряд за один ход. Выбери любую белую пешку и покажи ей двойной шаг. Перед подтверждением проверь весь ряд.',
      'Reach the fourth rank in a single turn. Show any white pawn a double step, then look across the rank before you confirm.'),
    preview: words('Восемь пешек готовы шагнуть вместе. Сравни начало и конец линий. Приказ ещё можно отменить.',
      'All eight pawns are ready to move. Follow each line to its end. You can still cancel the order.'),
    after: words('Весь ряд на четвёртой горизонтали. Приказ был один. У чёрных теперь свой ход. Они тоже могут двинуть весь ряд.',
      'All eight reached the fourth rank with a single order. Now Black can move an entire rank too.'),
    help: words('Выбери a2, затем a4. Кружки показывают свободные поля, рамки отмечают подсказку.',
      'Select a2, then a4. Dots show quiet moves and the two frames mark a suggested move.'),
    state: createInitialState, accept:a=>a.kind==='order' && a.piece==='P' && a.order==='QUIET_2', hint:['a2','a4'],
  },
  {
    title: words('Прыжок дуэтом','A duet of knights'),
    body: words('Чёрные ответили шагом пешек на шестой ряд. Выведи обоих коней к линии h. Каждый повторит прыжок другого в том же направлении.',
      'Black advanced the pawns one rank. Bring out both knights towards the h-file. They’ll jump the same distance in the same direction.'),
    preview: words('Один конь идёт на c3, другой на h3. Оставить второго дома по желанию нельзя. Приказ получат оба.',
      'One knight lands on c3, the other on h3. You can’t choose to leave one behind. Both receive the order.'),
    after: words('Оба коня вышли за один ход. В следующий раз проверь и место второго прыжка. Оно может оказаться под боем.',
      'Both knights came out in one turn. Always check the other landing square too. It may be under attack.'),
    help: words('Покажи коню b1 прыжок на c3. Конь g1 сам повторит его на h3.',
      'Try b1 to c3. The g1 knight will repeat the jump to h3.'),
    state: () => applyAction(applyAction(createInitialState(),advance),{kind:'order',piece:'P',order:'QUIET_1'}),
    accept:a=>a.kind==='order' && a.piece==='N' && a.dx===1 && a.dy===2, hint:['b1','c3'],
  },
  {
    title: words('Вторая ладья молчит','A silent rook'),
    body: words('Новая позиция. Сдвинь переднюю ладью на три поля к чёрным. Посмотри, сможет ли вторая пройти следом.',
      'New position. Send the front rook three squares towards Black. Can the rear rook follow?'),
    preview: words('Путь проверяют до начала хода. На пути ладьи a1 пока стоит своя ладья. Поэтому готова двигаться только одна.',
      'Paths are checked before anyone moves. The front rook still blocks a1 at that moment, so only one rook is ready.'),
    after: words('Передняя ладья ушла, задняя осталась. Дорога открылась слишком поздно для этого приказа.',
      'The front rook moved but its partner stayed put. The file opened too late for this order.'),
    help: words('Сыграй ладьёй a3 на a6. От a1 до a4 расстояние такое же. Что мешает пройти?',
      'Try a3 to a6. The distance from a1 to a4 is the same. What’s in the way?'),
    state:()=>fixture([['white','K','h1'],['black','K','h8'],['white','R','a1'],['white','R','a3']]),
    accept:a=>a.kind==='order' && a.piece==='R' && a.dx===0 && a.dy===3, hint:['a3','a6'],
  },
  {
    title: words('Двойной удар','Two targets at once'),
    body: words('Новый дуэт коней. У каждого есть цель. Кольцо на занятом поле означает взятие. Забери ладью и слона одним приказом.',
      'New pair of knights. A ring on an occupied square means a capture. Take both the rook and the bishop with one order.'),
    preview: words('Оба прыжка заканчиваются на чужих фигурах. Приказ один, а взятий будет два.',
      'Both knights will land on enemy pieces. One order will make two captures.'),
    after: words('Конь с b1 взял ладью, конь с f1 взял слона. Только теперь ответят чёрные.',
      'The b1 knight took the rook. The f1 knight took the bishop. Both captures happened on the same turn.'),
    help: words('Попробуй b1–c3. Второй конь прыгнет с f1 на g3.',
      'Try b1 to c3. Its partner will jump from f1 to g3.'),
    state:()=>fixture([['white','K','h1'],['black','K','h8'],['white','N','b1'],['white','N','f1'],['black','R','c3'],['black','B','g3']]),
    accept:a=>a.kind==='order' && a.piece==='N' && a.dx===1 && a.dy===2, hint:['b1','c3'],
  },
  {
    title: words('Два превращения','Two promotions'),
    body: words('Новая позиция. Две пешки готовы стать фигурами. Проведи обе на последний ряд. Для каждой можно выбрать свою роль.',
      'New position. Two pawns are ready to promote. Advance both to the last rank. You can choose a different role for each one.'),
    preview: words('Выбери фигуру для каждого поля. Одинаковые фигуры в дальнейшем будут получать общий приказ.',
      'Choose a piece for each square. Pieces of the same kind will share future orders.'),
    after: words('Обе пешки превратились вместе. Новые фигуры войдут в свои группы со следующего хода белых.',
      'Both pawns promoted together. Each new piece will join its group on White’s next turn.'),
    help: words('Шаг с a7 на a8 ведёт за собой пешку c7. Выборы на a8 и c8 независимы.',
      'The a7 pawn can lead both to the last rank. The choices on a8 and c8 are independent.'),
    state:()=>fixture([['white','K','h1'],['black','K','h6'],['white','P','a7'],['white','P','c7']]),
    accept:a=>a.kind==='order' && a.piece==='P' && a.order==='QUIET_1', hint:['a7','a8'],
  },
  {
    title: words('Финальный аккорд','The final chord'),
    body: words('Новая позиция. Поставь мат за один ход. Один конь должен дать шах, а второй — отнять у короля последний выход.',
      'New position. Mate in one. One knight must give check and the other must cover the last escape.'),
    preview: words('Проверь, кто нападает на h8 и кто держит h7. Если выхода нет, а шаха тоже нет, получится пат и ничья.',
      'Who attacks h8? Who covers h7? Trapping the king without check would mean stalemate and a draw.'),
    after: words('Мат. Конь g6 бьёт по h8, а конь f6 держит h7. Белый король закрыл g7 и g8. Этот мат получился только вместе.',
      'Checkmate. The g6 knight attacks h8, the f6 knight covers h7, and the white king guards g7 and g8. All three played a part.'),
    help: words('Прыгни конём e4 на f6. Проверь, куда попадёт второй конь.',
      'Try the e4 knight on f6. Where will the second knight land?'),
    state:()=>fixture([['white','K','f7'],['white','N','e4'],['white','N','f4'],['black','K','h8']]),
    accept:a=>a.kind==='order' && a.piece==='N' && a.dx===1 && a.dy===2, hint:['e4','f6'],
  },
]
export const passing: Lesson = {
  title: words('Две пешки на проходе', 'Two en passant captures'),
  body: words('Отдельный пример. Обе чёрные пешки только что прошли по два поля. Их можно взять на проходе лишь сейчас. Какая диагональ подходит обеим белым?',
    'Side exercise. Both black pawns just advanced two squares. This is your only chance for en passant. Which diagonal works for both white pawns?'),
  preview: words('Пешки встанут на пройденные поля. Цели исчезнут с соседнего ряда, хотя поля приземления сейчас пусты.',
    'Your pawns land on the squares Black skipped. Those squares look empty, but the black pawns will both come off.'),
  after: words('Один приказ снял обе пешки. У каждой был свой двойной шаг в прошлом ходу. Через ход право на взятие пропало бы.',
    'One order took both pawns. Both had just made a double step. Waiting a turn would have lost the opportunity.'),
  help: words('Попробуй b5–c6. Вторая пешка сможет одновременно взять на e6.',
    'Try b5 to c6. Your other pawn will be able to take on e6 at the same time.'),
  state:()=>{
    const start=fixture([['white','K','a1'],['black','K','h8'],['white','P','b5'],['white','P','d5'],['black','P','c7'],['black','P','e7']])
    start.turn='black'
    for (const p of start.pieces) if (p.side==='black' && p.type==='P') p.moved=false
    start.repetition={[positionKey(start)]:1}
    return applyAction(start,advance)
  },
  accept:a=>a.kind==='order' && a.piece==='P' && a.order==='CAPTURE_RIGHT', hint:['b5','c6'],
}
export const lessonAt = (index:number)=>index===lessons.length ? passing : lessons[index]
export type OrderFrame = {
  index:number
  selected?:string|null
  pending?:PlayAction|null
  action?:PlayAction
  escape?:boolean
  flip?:boolean
  retry?:boolean
  hint?:boolean
}
export const firstOrder:OrderFrame={index:0}
function playCommand(a:Action):a is PlayAction {
  return a.kind==='order'||a.kind==='king'||a.kind==='castle'
}
export function rehearsal(frame:OrderFrame) {
  const lesson = lessonAt(frame.index)
  const start = lesson.state()
  const next = frame.action ? applyAction(start,frame.action) : start
  const solved = !!frame.action && lesson.accept(frame.action)
  const reply = frame.action && frame.index===5 && !next.result && representativeActions(next).find(playCommand)
  return {state:frame.escape && reply ? applyAction(next,reply) : next, solved,
    reply: reply && reply.kind==='king' ? reply.to : undefined}
}
export function readOrderFrame(value:unknown): OrderFrame|null {
  if (!value || typeof value!=='object') return null
  const {index,selected,pending,action,escape,flip,retry,hint}=value as OrderFrame
  if (!Number.isInteger(index)||!lessonAt(index)||[escape,flip,retry,hint].some(x=>x!==undefined&&typeof x!=='boolean')) return null
  const state=lessonAt(index).state()
  if (selected!=null && !state.pieces.some(p=>p.side===state.turn && p.id===selected)) return null
  if (action!==undefined && (!action||!isLegalAction(state,action)||!playCommand(action)||!!pending||!!selected)) return null
  if (pending!=null && (!isLegalAction(state,pending)||!playCommand(pending)||
    !previewAction(state,pending)?.some(m=>m.id===selected))) return null
  const frame={index,selected,pending,action,escape,flip,retry,hint}
  if (escape && rehearsal(frame).reply===undefined) return null
  return frame
}
export function instruction(frame:OrderFrame, scene:ReturnType<typeof rehearsal>, lang:Language) {
  const {state,solved,reply} = scene
  const {index,pending,action} = frame
  const lesson = lessonAt(index)
  const say = (a:string,b:string)=>lang==='ru'?a:b
  if (solved) return lesson.after[lang]
  if (action) {
    if (frame.escape && reply!==undefined) return say('Король ушёл на ','The king escaped to ')+squareName(reply)+
      say('. Нужны и шах, и защита поля h7.', '. Give check while covering h7.')
    if (state.result?.reason==='stalemate') return say('Пат. Оба коня закрыли пути отхода, но королю нет шаха. Это ничья. Измени направление прыжка.',
      'Stalemate. The knights covered the exits but the king isn’t in check. That’s a draw. Try a different jump.')
    if (index===5) return say('Мат не получился. Проверь, куда может уйти король.', 'No mate yet. See where the king can go.')
    if (lesson===passing && action.kind==='order' && action.piece==='P' && action.order==='CAPTURE_LEFT')
      return say('Одна пешка взяла на c6. Второй по этой диагонали брать некого. Сравни другое направление.',
        'One pawn took on c6. Its partner had no capture on that diagonal. Try the other direction.')
    const moved=state.history.at(-1)?.moves.length
    return (action.kind==='king' ? say('Король ходит сам. ', 'The king moves alone. ') :
      say('Фигур в движении — ', 'Pieces moved — ')+moved+'. ')+lesson.help[lang]
  }
  if (pending) {
    if (lesson.accept(pending)) return lesson.preview[lang]
    if (index===0 && pending.kind==='order' && pending.piece==='P') return say('Все готовы идти, но лишь на третью горизонталь. Можно отменить приказ и выбрать шаг длиннее.',
      'Every pawn is ready, but they’ll only reach the third rank. Cancel to try a longer step.')
    const moves=previewAction(state,pending)??[]
    return say('Проверь приказ. Пойдут ', 'Check the order. Moving — ')+moves.length+
      say(', взятий — ', ', captures — ')+moves.filter(m=>m.captured).length+
      say('. Можно отменить или посмотреть результат.', '. Cancel or try it on the board.')
  }
  return frame.hint || frame.retry ? lesson.help[lang] : lesson.body[lang]
}
