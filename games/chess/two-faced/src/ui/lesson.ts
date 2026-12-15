import { Bishop, King, Knight, Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import type { L10n } from '@iva-games/chess-table/controls'
import { apply, create, positionFrom } from '../core/rules'
import type { State } from '../core/rules'

type Exercise = {
  pieces: Record<string, number>
  moves: string[]
  title: [string, string]
  prompts: [string, string][]
  hints: [string, string][]
  result: [string, string]
}

export const exercises: Exercise[] = [
  {
    pieces: { g1: King, e3: Pawn, g8: -King, e4: -Pawn, d5: -Bishop },
    moves: ['e3e4', 'g8h8', 'e4d5'],
    title: ['Два удара пешки', 'Two pawn captures'],
    prompts: [
      ['Доберитесь пешкой до слона. На тёмном поле пешка берёт прямо. Освободите дорогу, взяв чёрную пешку перед собой.',
        'Hunt down the bishop with your pawn. On a dark square it captures straight ahead. Take the black pawn in its way.'],
      ['На светлой e4 пешка уже грозит слону по диагонали. Сыграйте за чёрных. Уведите короля в угол, оставив слона под ударом.',
        'e4 is a light square. The pawn now attacks the bishop diagonally. As Black, move the king to the corner and leave the bishop exposed.'],
      ['Слон остался на месте. Снова ход белых. Проверьте, как светлая клетка меняет взятие пешки.',
        'The bishop stayed put. Play White again and use the pawn’s new capture direction.'],
    ],
    hints: [
      ['С тёмной e3 пешка пошла бы наискось только на пустое поле. Чёрную пешку берите прямо на e4.',
        'e3 is dark, so the pawn can step diagonally only onto an empty square. Take the pawn straight ahead on e4.'],
      ['Сейчас ход чёрных. Король на g8 может уйти в угол h8. Так вы увидите второе взятие.',
        'It’s Black’s turn. Move the g8 king into the corner on h8 so you can test the second capture.'],
      ['С e4 прямо можно только идти без взятия. Слон на d5 под ударом по диагонали.',
        'The pawn on e4 can only capture diagonally. The bishop on d5 is within reach.'],
    ],
    result: ['Пешка взяла прямо, затем наискось. Она осталась на светлом поле и снова бьёт по диагонали. Значок на цели показывает будущую форму.',
      'The pawn captured straight ahead and then diagonally. It landed on another light square, so it still attacks diagonally. Target symbols show the next form.'],
  },
  {
    pieces: { e1: King, b1: Knight, c8: -King, d7: -Rook },
    moves: ['b1c3', 'd7c7'],
    title: ['Прыжок с шахом', 'A checking leap'],
    prompts: [
      ['Со светлого поля конь прыгает, с тёмного бьёт по прямой. Прыгните на линию чёрного короля и дайте шах издалека.',
        'On light squares a knight jumps as usual. On dark squares it moves like a rook. Jump onto the black king’s file to give check.'],
      ['На тёмной c3 конь сразу дал шах по вертикали. Закройте шах чёрной ладьёй. Нужна клетка между конём и королём.',
        'c3 is dark, so the knight gives check along the c-file. As Black, put your rook between the knight and the king.'],
    ],
    hints: [
      ['Промежуточные клетки ничего не меняют. С b1 конь прыгает на тёмную c3, а оттуда видит c8.',
        'Jump from b1 to c3. That square is dark, so the knight attacks c8 along the file.'],
      ['Ладья стоит рядом с открытой линией. Поставьте её с d7 на c7, прямо перед королём.',
        'The rook is next to the open file. Bring it from d7 to c7 in front of the king.'],
    ],
    result: ['Ладья закрыла шах и встала на тёмную клетку c7. Отсюда она ходит на одну клетку по прямой или на одну-две по диагонали. До коня ей не дотянуться.',
      'The rook blocked the check on c7. On that dark square it can move one square straight or up to two diagonally. The knight is out of reach.'],
  },
  {
    pieces: { h1: King, d1: Queen, b8: -King },
    moves: ['d1d4', 'b8c8', 'd4c6'],
    title: ['Луч и прыжок ферзя', 'The queen learns to jump'],
    prompts: [
      ['Светлая клетка даёт ферзю дальний ход. Пройдите три поля вверх по линии d, чтобы получить прыжок коня.',
        'A light square gives the queen long range. Travel three squares up the d-file to gain a knight’s leap.'],
      ['На тёмной d4 у ферзя есть прыжок, а прямые и диагонали короче, до двух клеток. За чёрных сдвиньте короля на соседнюю линию c.',
        'd4 is dark. The queen can jump like a knight, but other moves are limited to two squares. Move Black’s king one file over to the c-file.'],
      ['Чёрные подставились. Найдите прыжок белого ферзя на светлое поле с шахом по линии c.',
        'Black has left an opening. Jump the white queen onto a light square to give check along the c-file.'],
    ],
    hints: [
      ['С d1 ферзь может одним ходом добраться до d4. На тёмной клетке его следующий ход изменится.',
        'Move the queen from d1 to d4. On that dark square it gains a knight’s leap.'],
      ['Сейчас ход чёрных. Король уходит с b8 на c8. Король всегда делает обычный шаг.',
        'Move Black’s king one square from b8 to c8. The king always moves as usual.'],
      ['Прыгните с d4 на c6. На новом поле ферзь опять сможет атаковать вдаль.',
        'Leap from d4 to c6. The queen regains its long range on landing.'],
    ],
    result: ['С c6 ферзь шахует по прямой. Ход выбрали по цвету d4, а шах определили уже по цвету c6.',
      'The queen checks along the file from c6. The colour of d4 allowed the jump. The colour of c6 determines the attack.'],
  },
  {
    pieces: { h1: King, b7: Pawn, h8: -King },
    moves: ['b7b8n'],
    title: ['Кем стать на тёмном поле?', 'Check from a dark square'],
    prompts: [
      ['Превратите белую пешку и дайте шах через весь ряд. Какая фигура с тёмного поля бьёт так далеко?',
        'Promote the white pawn and give check across the rank. Which piece can attack that far from a dark square?'],
    ],
    hints: [
      ['Пешка b7 на светлом поле идёт прямо на b8. На тёмном поле именно конь ходит как ладья.',
        'b7 is light, so the pawn can advance straight to b8. That square is dark, so a knight there moves like a rook.'],
    ],
    result: ['Конь с b8 достал короля на h8. На тёмном поле у ферзя не хватило бы дальности. В партии сверяйте цвет цели перед превращением.',
      'From b8 the knight reaches h8. A queen on that dark square would fall short. Check the landing colour before promoting.'],
  },
]

export type Lesson = { index: number; step: number; state: State }
export function startExercise(index = 0): Lesson {
  return { index, step: 0, state: create(positionFrom(exercises[index].pieces)) }
}
export function lessonView(lesson: Lesson, t: L10n) {
  const exercise = exercises[lesson.index]
  const move = exercise.moves[lesson.step]
  return {
    title: t(...exercise.title),
    text: t(...(exercise.prompts[lesson.step] ?? exercise.result)),
    hint: t(...(exercise.hints[lesson.step] ?? exercise.result)),
    from: move ? square(move.slice(0, 2)) : undefined,
    to: move ? square(move.slice(2, 4)) : undefined,
    done: !move,
    final: lesson.index + 1 === exercises.length,
  }
}
export function advanceLesson(lesson: Lesson, move: Move): Lesson {
  const required = exercises[lesson.index].moves[lesson.step]
  if (!required || move.from !== square(required.slice(0, 2)) || move.to !== square(required.slice(2, 4))) return lesson
  return { ...lesson, step: lesson.step + 1, state: apply(lesson.state, { kind: 'move', move }) }
}
