import { Bishop, King, Knight, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { initial, origins, startingAt } from './rules'
import type { Action, Game, Special, State } from './types'

export type Lesson = {
  state: State; action: Action; title: [string, string]; instruction: [string, string]; after: [string, string]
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
    const after = study({ g1: King, a6: Rook, f2: Bishop }, { g8: King, f8: Rook }, 'black',
      { ...trade, prices: [0,6,3,3,5,9], score: { white: 12, black: 3 }, lead: 'white' })
    return [
      { state: before, action: move('a4','a6'), title: ['Купить преимущество','Trade for a lead'],
        instruction: ['Пешка уже стоит 5. Возьмите её белой ладьёй a4 на a6.','A pawn is worth 5 now. Take it with the white rook from a4 to a6.'],
        after: ['Белые получили 5 очков. Следующая пешка стоит 6. Отрыв 9 продержится до ответа чёрных.','White earned 5. The next pawn pays 6. Black has one reply to cut the nine-point lead.'] },
      { state: after, action: move('f8','f2'), title: ['Сбить отрыв','Break the lead'],
        instruction: ['Теперь вы за чёрных. Возьмите слона f2 ладьёй f8, чтобы сбить отрыв ниже 8.','Now play Black. Take the f2 bishop with the f8 rook to cut the lead below 8.'],
        after: ['Слон принёс 3. Счёт 12–6, белые утратили право на победу по отрыву.','The bishop paid 3. At 12–6 White loses the claim. Play continues.'] },
    ]
  }
  if (game === 'seam') {
    const open = study({ e1: King, a4: Rook, e3: Pawn }, { e8: King, g8: Knight, d7: Pawn }, 'white', { game, row: null })
    const wrap = study({ e1: King, a4: Rook, e4: Pawn }, { e8: King, f6: Knight, d7: Pawn }, 'white', { game, row: 3 })
    const close = study({ a4: King, e2: Pawn }, { e8: King, h4: Rook, e4: Pawn }, 'white', { game, row: 3 })
    return [
      { state: open, action: move('e3','e4'), title: ['Соединить края','Join the edges'],
        instruction: ['Продвиньте белую пешку с e3 на e4. Ход пешкой без взятия выбирает ряд для прохода.','Push the white pawn from e3 to e4. A pawn move without capture sets the open rank.'],
        after: ['Клетки a4 и h4 теперь соседние для ладей и ферзей обеих сторон.','a4 and h4 now touch for rooks and queens of either colour.'] },
      { state: wrap, action: move('a4','h4'), title: ['Обойти заслон','Go around a blocker'],
        instruction: ['Чёрные ответили конём. Переведите белую ладью через край с a4 на h4.','Black replied with the knight. Move the white rook across the edge from a4 to h4.'],
        after: ['Ладья прошла через край за один шаг. Пешка e4 осталась на месте.','The rook crossed the edge in one step and bypassed the pawn on e4.'] },
      { state: close, action: move('e2','e3'), title: ['Закрыть шах','Close the checking line'],
        instruction: ['Новая позиция. Ладья h4 шахует через шов. Сыграйте e2–e3 и закройте старый проход.','New position. The h4 rook checks across the seam. Play e2–e3 to close the old passage.'],
        after: ['Проход перешёл на третий ряд. Пешка e4 перекрывает оставшийся путь к королю.','Rank three is now open. The pawn on e4 blocks the remaining line to the king.'] },
    ]
  }
  return [
    { state: initial(game), action: { kind: 'recruit', origin: square('b8') }, title: ['Выбрать агента','Recruit an agent'],
      instruction: ['За белых тайно выберите чёрного коня b8. Вы сможете переманить именно эту фигуру.','As White, secretly select the black b8 knight. This specific officer can defect later.'],
      after: ['Выбор зафиксирован. Пока конём ходят чёрные, даже если он покинет b8.','Your choice is sealed. Black still controls the knight wherever it moves.'] },
    { state: study({ e1: King, e3: Bishop }, { g8: King, e8: Rook, h6: Pawn }, 'black', spyFixture('black','f1','e3')),
      action: move('e3','g5','reveal'), title: ['Под прикрытие','Under cover'],
      instruction: ['Новая позиция. Вы за чёрных, белый слон e3 — ваш агент. Переведите его на пустое поле g5 под защитой пешки h6.','New position. You play Black. The white e3 bishop is your agent. Bring it to empty g5 under the h6 pawn’s protection.'],
      after: ['Слон стал чёрным. Уход слона открыл ладье e8 шах по вертикали.','The bishop joined Black. Leaving e3 opened the rook’s checking line.'] },
    { state: study({ a1: King }, { c2: King, a8: Rook, c3: Knight }, 'white', spyFixture('white','b8','c3')),
      action: move('c3','a2','reveal'), title: ['Единственная защита','The only defence'],
      instruction: ['Новая позиция. Шах по линии a. Переманите коня c3 на a2 под защиту белого короля.','New position. The rook checks down the a-file. Recruit the c3 knight onto a2 under the white king’s protection.'],
      after: ['Конь закрыл шах. Законный переход агента тоже считается ответом на шах.','The knight blocked the check. A legal defection counts as a defence.'] },
  ]
}
