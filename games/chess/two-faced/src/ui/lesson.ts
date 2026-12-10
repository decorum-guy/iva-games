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
  result: [string, string]
}

const exercises: Exercise[] = [
  {
    pieces: { g1: King, e3: Pawn, g8: -King, e4: -Pawn, d5: -Bishop },
    moves: ['e3e4', 'g8h8', 'e4d5'],
    title: ['Два удара пешки', 'Two pawn captures'],
    prompts: [
      ['На тёмной e3 пешка берёт прямо. Выберите e3 и возьмите чёрную пешку на e4.', 'On dark e3 the pawn captures straight ahead. Select e3 and take the black pawn on e4.'],
      ['Пешка на светлой e4 теперь атакует диагонали. Сделайте ответ чёрных g8–h8.', 'On light e4 the pawn now attacks diagonally. Play Black’s reply g8–h8.'],
      ['Теперь белые могут взять слона. Сыграйте e4×d5.', 'White can now take the bishop. Play e4×d5.'],
    ],
    result: ['Пешка взяла сначала прямо, затем по диагонали. Форму для следующего удара задаёт цвет клетки под ней.', 'The pawn captured straight ahead and then diagonally. Its current square determines its next capture.'],
  },
  {
    pieces: { e1: King, b1: Knight, c8: -King, d7: -Rook },
    moves: ['b1c3', 'd7c7'],
    title: ['Прыжок с шахом', 'A checking leap'],
    prompts: [
      ['Белый конь на светлой b1 прыгает. Сыграйте b1–c3 и проследите за вертикалью c.', 'On light b1 the white knight can jump. Play b1–c3 and watch the c-file.'],
      ['На тёмной c3 конь атакует короля как ладья. Закройте шах чёрной ладьёй d7–c7.', 'From dark c3 the knight checks like a rook. Block it with the black rook, d7–c7.'],
    ],
    result: ['Заслон снял шах. С тёмной c7 ладья ходит по прямой всего на одну клетку и не может сразу взять коня на c3.', 'The block ended the check. From dark c7 the rook can move only one square straight, so it cannot take the knight on c3.'],
  },
  {
    pieces: { h1: King, d1: Queen, b8: -King },
    moves: ['d1d4', 'b8c8', 'd4c6'],
    title: ['Луч и прыжок ферзя', 'Queen’s ray and leap'],
    prompts: [
      ['Со светлой d1 ферзь управляет длинными линиями. Проведите его на тёмную d4.', 'From light d1 the queen controls long lines. Slide it to dark d4.'],
      ['Тёмная форма получила прыжок коня, а её прямые и диагонали укоротились до двух клеток. Сыграйте за чёрных b8–c8.', 'The dark form gains a knight’s leap and its rays shrink to two squares. Play Black’s b8–c8.'],
      ['Прыгните ферзём с d4 на светлую c6. С клетки назначения он даст шах по вертикали.', 'Leap with the queen from d4 to light c6. From its destination it gives a file check.'],
    ],
    result: ['Ферзь прошёл по длинной линии, прыгнул и вернул дальний луч. В партии выберите фигуру, чтобы сравнить её формы на доступных целях.', 'The queen slid along a long line, leapt and regained its long ray. Select a piece in a game to compare its forms on the available targets.'],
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
    from: move ? square(move.slice(0, 2)) : undefined,
    to: move ? square(move.slice(2)) : undefined,
    done: !move,
    final: lesson.index + 1 === exercises.length,
  }
}
export function advanceLesson(lesson: Lesson, move: Move): Lesson {
  const required = exercises[lesson.index].moves[lesson.step]
  if (!required || move.from !== square(required.slice(0, 2)) || move.to !== square(required.slice(2))) return lesson
  return { ...lesson, step: lesson.step + 1, state: apply(lesson.state, { kind: 'move', move }) }
}
