import { Bishop, King, Knight, Pawn, Rook, Queen, square } from '@chess-2/engine-sdk/geometry'
import type { Move,Side } from '@chess-2/engine-sdk/geometry'
import { apply,create,positionFrom } from '../core/rules'

type Words = [string,string]
type Step = { move:string; prompt:Words; denied?:boolean }
type Exercise = {
  title:Words; board:Record<string,number>; turn?:Side; castle?:number
  steps:Step[]; result:Words
}
export const exercises: Exercise[] = [
  {
    title:['Ладья берёт слона','Rook takes bishop'],
    board:{g1:King,d4:Rook,f8:-King,f6:-Bishop},
    steps:[{move:'d4f6',prompt:['Наведите ладью d4 на слона f6. Проверьте диагональ через e5, затем нанесите удар.', 'Aim the d4 rook at the bishop on f6. Check the diagonal through e5, then strike.']}],
    result:['На f6 осталась белая ладья. Она даёт шах по вертикали f своей обычной геометрией.', 'A white rook remains on f6. It gives check on the f-file with its own geometry.'],
  },{
    title:['Другая цель на f6','A different target on f6'],
    board:{g1:King,d4:Rook,f8:-King,f6:-Knight},
    steps:[{move:'d4f6',denied:true,prompt:['На той же клетке вместо слона стоит конь. Выберите ладью d4 и попробуйте взять его на f6.', 'A knight has replaced the bishop on the same square. Select the rook on d4 and try to capture on f6.']}],
    result:['При тех же координатах взятие стало невозможным. Чтобы взять коня, нужен прыжок на две клетки по одной оси и на одну по другой.', 'The same coordinates no longer allow the capture. Taking a knight requires two squares on one axis and one on the other.'],
  },{
    title:['Ответный прыжок','Leap in reply'],
    board:{h1:King,b5:Knight,h8:-King,d7:-Queen,f8:-Rook},
    steps:[{move:'b5d7',prompt:['Возьмите ферзя d7 конём b5 по диагонали через c6.', 'Take the d7 queen with the b5 knight along the diagonal through c6.']},
      {move:'f8d7',prompt:['Теперь на d7 стоит конь. Прыгните чёрной ладьёй с f8 и возьмите его.', 'There is a knight on d7 now. Leap with the black rook from f8 to capture it.']}],
    result:['Путь ответного взятия определял белый конь. После прыжка чёрная ладья вновь атакует короля только по прямой.', 'The captured knight supplied the reply’s geometry. After landing, Black’s rook attacks a king only in straight lines.'],
  },{
    title:['Снять шах по прямой','Stop a file check'],
    board:{e1:King,a8:Knight,h7:-King,e8:-Rook},
    steps:[{move:'a8e8',prompt:['Ладья e8 шахует короля e1. Спасите его конём a8, взяв шахующую ладью по восьмой горизонтали.', 'The e8 rook checks your e1 king. Save it with the a8 knight by taking the rook along the eighth rank.']}],
    result:['Шах снят. Белый конь остался конём и атакует прыжком.', 'The check is gone. White’s knight remains a knight and attacks by leaping.'],
  },{
    title:['Уязвимая ладья','An exposed rook'],
    board:{a1:King,d4:Rook,h8:-King,d7:-Knight}, turn:'black',
    steps:[{move:'d7d4',prompt:['Чёрные могут взять ладью по её вертикали. Направьте коня d7 на d4.', 'Black can take the rook along its file. Aim the d7 knight at d4.']}],
    result:['До хода конь угрожал именно ладье d4. На следующей позиции это поле займёт король.', 'Before moving, the knight threatened the rook on d4. The next position puts a king on the same square.'],
  },{
    title:['Королю шаха нет','The king is safe'],
    board:{d4:King,h8:-King,d7:-Knight},turn:'white',
    steps:[{move:'d4c4',prompt:['Чёрный конь d7 не атакует короля d4 по вертикали. Сделайте обычный шаг короля на c4.', 'The d7 knight does not check the d4 king down the file. Move the king one step to c4.']}],
    result:['На d4 королю угрожали бы обычные ходы коня. Позиция с ладьёй на d4 разрешала заимствованное взятие.', 'A king on d4 is tested against ordinary knight jumps. A rook on d4 can instead be captured using its file.'],
  },{
    title:['Безопасный проход','Safe passage'],
    board:{e1:King,h1:Rook,a8:-King,f4:-Knight},castle:1,
    steps:[{move:'e1g1',prompt:['Сделайте короткую рокировку e1–g1. Поле f1 безопасно для прохода короля.', 'Castle e1–g1. The king passes safely through f1.']},
      {move:'f4f1',prompt:['Теперь f1 заняла ладья. Чёрный конь может взять её по вертикали. Сыграйте f4×f1.', 'A rook now occupies f1. Black’s knight can take it along the file. Play f4×f1.']},
      {move:'g1f1',prompt:['Белый король берёт коня своим обычным шагом g1×f1.', 'Use the white king’s ordinary step g1×f1 to take the knight.']}],
    result:['Оба короля в безопасности, других фигур не осталось. Ничья.', 'Both kings are safe and no other pieces remain. The game is drawn.'],
  },{
    title:['Пешка становится ладьёй','A pawn becomes a rook'],
    board:{g1:King,g7:Pawn,a8:-King,h8:-Rook},
    steps:[{move:'g7h8r',prompt:['Пешка g7 берёт по своей диагонали. Сыграйте g7×h8 и выберите ладью.', 'The g7 pawn captures on its own diagonal. Play g7×h8 and promote to a rook.']}],
    result:['Новая белая ладья объявляет шах по восьмой горизонтали. С этого хода она участвует в чужих ударах как офицер.', 'The new white rook checks along the eighth rank. From now on it takes part in borrowed strikes as an officer.'],
  },
]
export function startExercise(index=0) {
  const x = exercises[index]
  return {index,step:0,state:create(positionFrom(x.board,x.turn ?? 'white', x.castle ?? 0))}
}
export type Lesson = ReturnType<typeof startExercise>
export function lessonMove(lesson:Lesson,m:Move):Lesson {
  const step = exercises[lesson.index].steps[lesson.step]
  if (!step || m.from !== square(step.move.slice(0,2)) || m.to !== square(step.move.slice(2,4)) || (step.move[4] && m.promotion !== Rook)) return lesson
  return {...lesson,step:lesson.step + 1,state:step.denied ? lesson.state : apply(lesson.state,{kind:'move',move:m})}
}
