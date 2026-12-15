import { actionKey, applyAction, createGame, finalizeFixture, legalMoves, square } from "../core";
import type { Color, Kind, Move, State } from "../core";

interface Lesson {
  title: [string, string]
  goal: [string, string]
  hint: [string, string]
  result: [string, string]
  pieces?: [string, Color, Kind[]][]
  from: string
  to: string
  kind: Move["kind"]
  component?: Kind
  promotion?: "N"
}
const kings: [string, Color, Kind[]][] = [
  ["a1", "white", ["K"]],
  ["h8", "black", ["K"]],
]
export const lessons: Lesson[] = [
  {
    title: ['Как ладье перепрыгнуть пешки?', 'Can a rook jump?'],
    goal: ['Ладья нужна за пешками, а конь умеет прыгать. Соедини их. Ладья может прийти на поле своего коня по свободной прямой.',
      'Get the rook past the pawns. A knight can jump, so fuse the two. The rook can reach its own knight along a clear file.'],
    hint: ['Выбери ладью d1, нажми «Соединить» и выбери коня d3. Цифры 1 и 2 отмечают начало и конец хода.',
      'Select the d1 rook, choose Fuse and select the d3 knight. The numbers 1 and 2 mark the start and end.'],
    result: ['Обе головы на одной подставке. Теперь это химера. На соединение ушёл ход. Чёрные хотят запереть её с двух сторон.',
      'Two heads share one base. That’s a chimera. Fusion took your turn, so Black can try to box it in.'],
    pieces: [
      ['a1','white',['K']],['d1','white',['R']],['d3','white',['N']],['g6','white',['B']],
      ['f8','black',['K']],['d4','black',['P']],['e4','black',['P']],['b3','black',['B']],
    ],
    from:'d1',to:'d3',kind:'fuse',
  },
  {
    title: ['Вместе через заслон', 'Jump together'],
    goal: ['Чёрные сыграли e4–e3 и закрыли прямую. Перепрыгни обеими частями на линию чёрного короля. Химера выбирает один способ хода на двоих.',
      'Black played e4–e3 to block the rook. Jump onto the black king’s file. The chimera chooses one way to move and both parts travel together.'],
    hint: ['Оставь режим «Ходить». Прыжок коня с d3 на f4 перенесёт и ладью. Оттуда она даст шах.',
      'Keep Move selected. A knight jump from d3 to f4 carries the rook along to give check.'],
    result: ['Конь перенёс ладью. Теперь ладья бьёт по королю f8, а конь охраняет нашего слона g6. Чёрным нужно закрыться.',
      'The knight carried the rook into line with the king on f8. The rook gives check and the knight guards your bishop on g6. Black must block.'],
    from:'d3',to:'f4',kind:'move',
  },
  {
    title: ['Кто останется охранять слона?', 'Who keeps guard?'],
    goal: ['Чёрный слон с b3 закрыл шах на f7. Возьми его ладьёй и оставь коня охранять слона g6. Для этого можно разделить пару за один ход.',
      'The b3 bishop blocked on f7. Capture it with the rook while the knight guards your g6 bishop. You can split the pair in one move.'],
    hint: ['Нажми на химеру f4, выбери «Разделить» и ладью. Уходящая часть может взять слона на f7.',
      'Select the f4 pair, choose Split, then Rook. The departing piece can take the bishop on f7.'],
    result: ['Конь на f4 защищает слона g6, а слон — ладью f7. Ладья снова даёт шах. На разделение и взятие ушёл один ход.',
      'The knight on f4 guards your bishop on g6. The bishop protects the rook on f7. You split the pair, captured and gave check in one move.'],
    from:'f4',to:'f7',kind:'split',component:'R',
  },
  {
    title: ['Цена союза', 'Two pieces at risk'],
    goal: ['Новая позиция. Противник объединил слона и коня. Как белой ладье снять обе части одним ударом?',
      'New position. Black fused a bishop and a knight. How can your rook take both at once?'],
    hint: ['Ладья d1 видит обе головы на d4. Достаточно одного обычного взятия.',
      'The d1 rook sees both heads on d4. A single ordinary capture is enough.'],
    result: ['Обе части среди взятых фигур. У химеры нет запаса прочности. Иногда выгодно разделиться заранее.',
      'Both pieces appear among your captures. The pair has no extra life. Sometimes it pays to split early.'],
    pieces:[...kings,['d1','white',['R']],['d4','black',['B','N']]],
    from:'d1',to:'d4',kind:'move',
  },
  {
    title: ['Не открывай короля', 'Keep the king covered'],
    goal: ['Новая позиция. Химера заслоняет короля от ладьи e8. Нужен конь на f4. Можно ли увести туда всю пару?',
      'New position. The chimera shields your king from the e8 rook. Get the knight to f4. Can both parts go?'],
    hint: ['Оставь ладью на e2. Выбери «Разделить», укажи коня и отправь его на f4.',
      'Leave the rook on e2. Choose Split and send just the knight to f4.'],
    result: ['Конь вышел на f4, своя ладья по-прежнему закрывает короля. Без неё чёрная ладья дала бы шах.',
      'The knight reached f4. Your rook still shields the king. Moving both would have exposed him to check.'],
    pieces:[['e1','white',['K']],['a8','black',['K']],['e8','black',['R']],['e2','white',['R','N']]],
    from:'e2',to:'f4',kind:'split',component:'N',
  },
  {
    title: ['Кто войдёт в пару?', 'A new partner'],
    goal: ['Другая пешка дошла до седьмого ряда. Преврати её в фигуру, которая умеет прыгать и потом сможет соединиться с ладьёй.',
      'A fresh pawn has reached the seventh rank. Promote it to a piece that can jump and later fuse with a rook.'],
    hint: ['Доведи пешку b7 до b8. Из четырёх вариантов перепрыгивает фигуры только конь.',
      'Advance b7 to b8. Only the knight can jump over other pieces.'],
    result: ['Теперь это конь. Ладьи, слоны и кони могут соединяться даже с такой же фигурой. Пешка, ферзь и король в пару не входят.',
      'A knight can fuse. Rooks, bishops and knights can even pair with their own kind. Pawns, queens and kings can’t fuse.'],
    pieces:[...kings,['b7','white',['P']]],
    from:'b7',to:'b8',kind:'move',promotion:'N',
  },
  {
    title: ['Мат в один ход', 'Mate in one'],
    goal: ['Новая позиция. В паре теперь ладья и слон. Поставь мат чёрным. Король белых готов защитить химеру.',
      'New position. Your chimera is a rook and a bishop. Checkmate Black in one. Your king can protect the pair.'],
    hint: ['Слон должен дать шах по диагонали, а ладья — закрыть оба выхода. Поставь всю пару на g7.',
      'Use the bishop for diagonal check and the rook to cover both exits. Move the whole pair to g7.'],
    result: ['Мат. Слон бьёт по h8, ладья закрывает g8 и h7. Взять пару на g7 не даёт белый король. При защите от мата тоже можно соединяться и разделяться.',
      'Checkmate. The bishop attacks h8, the rook covers g8 and h7, and your king protects g7. Fusion and splitting also count as possible defences against mate.'],
    pieces:[['f6','white',['K']],['h8','black',['K']],['g6','white',['R','B']]],
    from:'g6',to:'g7',kind:'move',
  },
]

function construct(index:number): State {
  if (index === 1 || index === 2) {
    const prior = lessonState(index-1)
    const move = legalMoves(prior).find(m => lessonAccepts(index-1,prior,m))!
    const reply: Move = index === 1
      ? {kind:'move',from:square('e4'),to:square('e3')}
      : {kind:'move',from:square('b3'),to:square('f7')}
    return applyAction(applyAction(prior,move),reply)
  }
  const s = createGame()
  s.board.fill(null)
  for (const [at,color,kinds] of lessons[index].pieces!) {
    s.board[square(at)] = {
      color,
      components:kinds.map((kind,i) => ({kind,id:at+'-'+i,moved:true,origin:square(at)})),
    }
  }
  return finalizeFixture(s)
}
const startingPositions = new Map<number,State>()
export function lessonState(index:number): State {
  if (!startingPositions.has(index)) startingPositions.set(index,construct(index))
  return startingPositions.get(index)!
}
export function lessonAccepts(index: number, state: State, action: Move) {
  const l = lessons[index];
  return (
    action.kind === l.kind &&
    action.from === square(l.from) &&
    action.to === square(l.to) &&
    (!l.component ||
      state.board[action.from]?.components.find(
        (c) => c.id === action.componentId,
      )?.kind === l.component) &&
    (!l.promotion || action.promotion === l.promotion)
  );
}

export type FusionFrame = {
  index:number
  selected?:number
  operation?:Move['kind']
  componentId?:string
  promoting?: boolean
  key?:string
  escape?: boolean
  hint?: boolean
  wrong?: boolean
  flipped?: boolean
}
export const firstFusion: FusionFrame = {index:0}
export function fusionStep(frame:FusionFrame) {
  const {index,key} = frame
  const start = lessonState(index)
  const move = key ? legalMoves(start).find(m=>actionKey(m)===key) : undefined
  const next = move ? applyAction(start,move) : start
  const solved = !!move && lessonAccepts(index,start,move)
  const escape = index===6 && !solved && move && !next.result ? legalMoves(next)[0] : undefined
  return {state:frame.escape && escape ? applyAction(next,escape) : next, solved, move, escape}
}
export function readFusion(value:unknown):FusionFrame|null {
  if (!value || typeof value !== 'object') return null
  const {index,selected,operation,componentId,promoting,key,escape,hint,wrong,flipped}=value as FusionFrame
  if (!Number.isInteger(index) || !lessons[index] ||
    [escape,promoting,hint,wrong,flipped].some(x=>x!==undefined&&typeof x!=='boolean') ||
    operation!==undefined && !['move','split','fuse'].includes(operation)) return null
  const frame={index,selected,operation,componentId,promoting,key,escape,hint,wrong,flipped}
  const step = fusionStep(frame)
  if (key!==undefined && (!step.move || selected!==undefined) || escape && !step.escape) return null
  const unit = selected!==undefined ? step.state.board[selected] : null
  if (selected!==undefined && (!Number.isInteger(selected) || unit?.color!=='white') ||
    componentId !== undefined && !unit?.components.some(c=>c.id===componentId) ||
    promoting && (index!==5 || selected!==square('b7'))) return null
  return frame
}
