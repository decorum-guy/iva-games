import { Bishop, King, Knight, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { actions, actor, apply, initial, key, origins, startingAt } from './rules'
import type { Action, Game, Special, State } from './types'

type Words = [string,string]
export type Lesson = {
  state: State; action: Action; title: Words; instruction: Words; after: Words; retry: Words
  context: Words
  variation?: { action: Action; from: 'before' | 'after'; label: Words; result: Words }
  reply?: { action: Action; result: Words }

}
type Pieces = Record<string, number>
export function study(white: Pieces, black: Pieces, turn: Side, data: Special, ep = -1, castle = 0) {
  const board = Array<number>(64).fill(0)
  for (const [at, kind] of Object.entries(white)) board[square(at)] = kind
  for (const [at, kind] of Object.entries(black)) board[square(at)] = -kind
  return startingAt({ board, turn, castle, ep, quiet: 0 }, data)
}
export function spyFixture(side: Side, origin: string, at: string): Special {
  const data = initial('impostor').special
  if (data.game !== 'impostor') throw Error('rules')
  return { ...data, officers: origins.map(s => s === square(origin) ? square(at) : -1),
    picks: { ...data.picks, [side]: square(origin) }, ready: { white: true, black: true } }
}
const move = (from: string, to: string, kind: 'move' | 'reveal' = 'move'): Action => ({ kind, from: square(from), to: square(to) })

export function lessons(game: Game): Lesson[] {
  if (game === 'market') {
    const trade = { game, prices: [0,5,3,3,5,9], score: { white: 7, black: 3 }, lead: null } as const
    const before = study({ g1: King, a4: Rook, f2: Bishop }, { g8: King, f8: Rook, a6: Pawn }, 'white',
      { ...trade, prices: [...trade.prices] })
    const offer = move('a4','a6')
    const claimed = apply(before,offer,'white')
    return [
      { state: before, action: offer, title: ['Почему пешка стоит пять?', 'Why is a pawn worth five?'],
        context: ['Белые · счёт 7–3','White · score 7–3'],
        instruction: ['После взятия пешки цена следующей растёт на очко для обоих игроков. Выберите ладью. Найдите метку +5 у пешки и доведите отрыв хотя бы до 8 очков.',
          'Each pawn captured raises the next pawn’s price by one point for both sides. Select your rook. Look for +5 by the pawn and build a lead of at least 8.'],
        retry: ['Белым не хватает четырёх очков до нужного отрыва. Ладья a4 может взять пешку a6 за пять.',
          'White needs four more points for the lead. The rook on a4 can take the a6 pawn for five.'],
        after: ['7 + 5 = 12. У чёрных 3, отрыв 9. Следующая пешка стоит 6. Для победы белым нужно сохранить отрыв хотя бы в 8 очков после ответа чёрных.',
          '7 + 5 = 12. Black has 3, so White leads by 9. The next pawn pays 6. White wins if the lead is still at least 8 after Black replies.'] },
      { state: startingAt(claimed.position,claimed.special), action: move('f8','f2'),
        context: ['Та же партия · вы за чёрных', 'Same game · play Black'],
        title: ['Спасите партию', 'Keep the game alive'],
        instruction: ['У чёрных один ответ. Тихий ход не принесёт очков. Сверьте цены с доской и сократите отставание до семи очков или меньше.',
          'Black gets one reply. A quiet move earns nothing. Compare the prices with the pieces in reach and cut the deficit to seven or less.'],
        retry: ['Нужно хотя бы два очка. Слон f2 стоит три. Проверьте, свободна ли вертикаль до чёрной ладьи f8.',
          'You need at least two points. The bishop on f2 pays three. Check the file down from the f8 rook.'],
        variation:{from:'before',action:move('g8','h8'),label:['Если отвести короля','Try a king move'],
          result:['Король ушёл на h8 без взятия. При счёте 12–3 отрыв остался равен девяти. Белые выиграли, хотя мата нет.',
            'The king went to h8 without a capture. At 12–3 the lead is still nine. White wins without checkmate.']},
        after: ['Слон принёс 3. Счёт 12–6, разница всего 6. Белые упустили победу. Следующий слон стоит 4, а конь по-прежнему 3.',
          'The bishop paid 3. At 12–6 the gap is just 6, so White hasn’t won. The next bishop pays 4. A knight still pays 3.'] },
    ]
  }
  if (game === 'seam') {
    const open = study({ e1: King, a4: Rook, e3: Pawn }, { e8: King, g8: Knight, d7: Pawn }, 'white', { game, row: null })
    const stitch = move('e3','e4')
    const reply = move('g8','f6')
    const wrap = apply(apply(open,stitch,'white'),reply,'black')
    const close = study({ a4: King, e2: Pawn }, { e8: King, h4: Rook, e4: Pawn }, 'white', { game, row: 3 })
    return [
      { state: open, action: stitch, title: ['Сшейте края доски','Stitch the edges together'],
        context: ['Белые · шва пока нет','White · no seam yet'],
        instruction: ['Ладья стоит у края. Чтобы дать ей короткий путь на другой фланг, шагните пешкой на её ряд без взятия. На этом ряду края соединятся.',
          'Your rook is on the edge. Give it a shortcut to the other wing by moving a pawn onto its rank without capturing. The edges will meet on that rank.'],
        retry: ['Шаг пешкой с e3 на e4 соединит a4 и h4. Взятие пешкой шов не переносит.',
          'The pawn on e3 carries the thread. Move it to e4 to connect a4 and h4. Pawn captures don’t move the seam.'],
        after: ['Стрелки на a4 и h4 показывают концы шва. Ладьи и ферзи обеих сторон могут пройти через край. Чёрные ещё могут перенести шов своей пешкой.',
          'The arrows on a4 and h4 mark the seam. Either side’s rooks and queens can cross there. Black can still move the seam with a pawn.'],
        reply:{action:reply,result:['Чёрные вывели коня на f6. Конь не двигает шов, и короткий путь для ладьи по-прежнему открыт.',
          'Black developed the knight to f6. A knight can’t move the seam, so the rook’s shortcut stays open.']},
        variation:{from:'after',action:move('d7','d6'),label:['А если ход пешкой?', 'What if a pawn moves?'],
          result:['Чёрные сыграли d7–d6 без взятия. Теперь рядом a6 и h6. На четвёртом ряду проход исчез, и пешка e4 мешает ладье пройти по прямой.',
            'Black played d7–d6 without capturing. Now a6 touches h6. The fourth rank is closed and the e4 pawn blocks the direct path.']},
      },
      { state: startingAt(wrap.position,wrap.special), action: move('a4','h4'),
        context: ['Продолжение · белые','Same position · White'],
        title: ['Обойдите свою пешку','Go around your pawn'],
        instruction: ['Пешка e4 перекрыла прямую дорогу. Перенесите ладью на противоположный край через шов. Через фигуры она всё ещё не прыгает.',
          'The pawn on e4 blocks the direct route. Move the rook to the opposite edge through the seam. A rook still can’t jump over pieces.'],
        retry: ['Выберите ладью a4 и другой конец шва h4. При ходе через левый край преграды нет.',
          'Select the a4 rook and the other end on h4. The path across the edge is clear.'],
        after: ['Ладья вышла на h4 за один шаг. Шов остался на месте. Теперь представьте своего короля напротив вражеской ладьи у края. Как снять шах?',
          'The rook reached h4 in one step. The seam stayed put. Now imagine your king facing an enemy rook across the seam. How would you stop the check?'] },
      { state: close, action: move('e2','e3'), title: ['Закройте шах издалека','Block a check from afar'],
        context: ['Новый пример · белые','New position · White'],
        instruction: ['Теперь шов помогает чёрной ладье. Она шахует через край, хотя в середине стоит пешка. Спасите короля, не сдвигая его с места.',
          'This seam helps Black’s rook. It gives check across the edge despite a pawn in the middle. Save the king without moving it.'],
        retry: ['Ход пешкой без взятия закроет прежний шов. Белая пешка e2 может перенести его на третий ряд.',
          'A quiet pawn move will close the old seam. The white pawn on e2 can move it to rank three.'],
        after: ['Края соединились на третьем ряду. На четвёртом ладье остался длинный путь через e4, а там преграда. Шаха больше нет.',
          'The edges now meet on rank three. On rank four the rook has only the long route through e4, where the pawn blocks it. Check is gone.'] },
    ]
  }
  return [
    { state: initial(game), action: { kind: 'recruit', origin: square('b8') },
      context: ['До первого хода · белые','Before play · White'],
      title: ['Выберите тайного союзника','Choose a secret ally'],
      instruction: ['Один чужой конь или слон может перейти к вам. Выберите любую из четырёх отмеченных фигур и подтвердите выбор. Чёрные сделают свой выбор втайне.',
        'One enemy knight or bishop can change sides. Pick any of the four marked pieces and confirm. Black makes a separate secret choice.'],
      retry: ['Вербовать можно только одного из коней или слонов чёрных на исходных местах. Выберите, например, коня b8.',
        'Recruit one of Black’s original knights or bishops. Try the knight on b8.'],
      after: ['Чёрные по-прежнему ходят этой фигурой. Ваша метка следует за ней. Чтобы забрать агента, подготовьте для него пустое поле под своей защитой.',
        'Black still moves the piece. Your private mark follows it. To bring the agent over, prepare an empty square guarded by your side.'] },
    { state: study({ e1: King, e3: Bishop }, { g8: King, e8: Rook, h6: Pawn }, 'black', spyFixture('black','f1','e3')),
      action: move('e3','g5','reveal'), title: ['Откройте линию ладье','Open the rook’s file'],
      context: ['Новый пример · вы за чёрных','New position · play Black'],
      instruction: ['Ваш агент — белый слон e3. Вместо обычного хода уведите его без взятия под защиту чёрной пешки h6. Слон сменит цвет и откроет шах.',
        'The white bishop on e3 is your agent. Use your turn to move it without capturing into the protection of the black h6 pawn. It will switch sides and uncover check.'],
      retry: ['Пешка h6 защищает g5 по диагонали. Выберите чужого слона e3, укажите пустую g5 и подтвердите переход.',
        'The h6 pawn guards g5 diagonally. Select the enemy bishop on e3, choose the empty g5 square and confirm.'],
      variation:{from:'before',action:move('e8','e3'),label:['Если взять слона','Capture the bishop instead'],
        result:['Ладья взяла слона и дала шах. Но агент погиб до перехода, а второго выбрать нельзя.',
          'The rook took the bishop and gave check. Your agent is gone before it could switch sides, and you cannot recruit another.']},
      after: ['Теперь слон играет за чёрных, а ладья e8 шахует по открытой вертикали. Этот переход был единственным. Со следующего хода слон сможет брать.',
        'The bishop now belongs to Black. The e8 rook gives check down the open file. You’ve spent your one defection. The bishop can capture on a later turn.'] },
    { state: study({ a1: King }, { c2: King, a8: Rook, c3: Knight }, 'white', spyFixture('white','b8','c3')),
      action: move('c3','a2','reveal'), title: ['Последний защитник','The last defender'],
      context: ['Новый пример · вы за белых','New position · play White'],
      instruction: ['Ладья дала шах, отступать некуда. Ваш тайный союзник ещё в чужой армии. Где сам король сможет прикрыть его переход и укрыться за ним?',
        'A rook gives check and the king has no escape. Your ally is still in the enemy army. Where can the king protect the newcomer and shelter behind it?'],
      retry: ['Метка на c3 принадлежит вашему агенту. Конь может прыгнуть на пустую a2 под защиту белого короля.',
        'Your mark is on c3. That knight can jump to the empty a2 square, guarded by your king.'],
      after: ['Король прикрыл коня на a2, а конь закрыл шах. Если бы агента взяли раньше, мат уже стоял бы на доске.',
        'The king guards the knight on a2, and the knight blocks check. Had your agent been lost earlier, this would have been checkmate.'] },
  ]
}

export type LessonFrame = {
  index: number
  phase: 'action' | 'after' | 'reply' | 'variation' | 'finish'
  selected?: number
  draft?: string
  choice?: string
  hint?: boolean
  flipped?: boolean
}
export const firstLesson: LessonFrame = { index:0,phase:'action' }

export function lessonActions(stage: Lesson) {
  return stage.action.kind === 'recruit' ? actions(stage.state) : [stage.action]
}

export function lessonBoard(stage: Lesson, frame: LessonFrame) {
  const turn = (state: State, a: Action) => apply(state,a,actor(state))
  if (frame.phase === 'action') return stage.state
  if (frame.phase === 'variation' && stage.variation?.from === 'before') return turn(stage.state, stage.variation.action)
  const action = lessonActions(stage).find(a=>key(a) === frame.choice) ?? stage.action
  const after = turn(stage.state,action)
  if (frame.phase === 'reply' && stage.reply) return turn(after,stage.reply.action)
  if (frame.phase === 'variation' && stage.variation) return turn(after,stage.variation.action)
  return after
}

export function restoreLesson(course: Lesson[], raw: unknown): LessonFrame | null {
  if (!raw || typeof raw !== 'object') return null
  const {index,phase,selected,draft,choice,hint,flipped}=raw as LessonFrame
  const stage = course[index]
  if (!Number.isInteger(index) || !stage || !['action','after','reply','variation','finish'].includes(phase)) return null
  if (phase === 'reply' && !stage.reply || phase === 'variation' && !stage.variation ||
      phase === 'finish' && index !== course.length-1) return null
  const allowed = lessonActions(stage)
  if (selected !== undefined && (phase !== 'action' || !actions(stage.state).some(a=>(a.kind==='recruit'?a.origin:a.from) === selected))) return null
  if (draft !== undefined && (phase !== 'action' || !allowed.some(a=>key(a)===draft && a.kind!=='move'))) return null
  if (choice !== undefined && !allowed.some(a=>key(a)===choice)) return null
  if ([hint,flipped].some(v=>v!==undefined && typeof v!=='boolean')) return null
  return {index,phase,selected,draft,choice,hint,flipped}
}
