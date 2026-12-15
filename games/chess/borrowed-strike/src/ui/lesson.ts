import { Bishop, King, Knight, Pawn, Rook, Queen, square } from '@chess-2/engine-sdk/geometry'
import type { Move,Side } from '@chess-2/engine-sdk/geometry'
import { apply,create,positionFrom } from '../core/rules'

type Words = [string,string]
type Step = { move:string; prompt:Words; hint:Words; denied?:boolean }
type Exercise = {
  title:Words; board:Record<string,number>; turn?:Side; castle?:number
  steps:Step[]; result:Words
}
export const exercises: Exercise[] = [
  {
    title:['Ладья берёт слона','Rook takes bishop'],
    board:{g1:King,d4:Rook,f8:-King,f6:-Bishop},
    steps:[{move:'d4f6',prompt:['Чтобы дать шах по линии короля, возьмите слона ладьёй. Знак × на цели подскажет, где можно позаимствовать ход.',
      'Take the bishop with your rook to give check along the king’s file. A × marks a target that lends you its move.'],
      hint:['Слона берут по диагонали. От ладьи d4 до слона f6 путь свободен через e5.',
        'A bishop lends its diagonal. The path from the d4 rook to the f6 bishop is clear through e5.']}],
    result:['На f6 осталась белая ладья. Слон одолжил ей диагональ только на время взятия. Теперь она даёт обычный шах по вертикали f.', 'A white rook remains on f6. It borrowed the diagonal just for the capture. Now it gives a normal check down the f-file.'],
  },{
    title:['Другая цель на f6','A different target on f6'],
    board:{g1:King,d4:Rook,f8:-King,f6:-Knight},
    steps:[{move:'d4f6',denied:true,prompt:['Вместо слона на той же клетке стоит конь. Попробуйте повторить взятие и проверьте, остался ли путь через e5.',
      'A knight has replaced the bishop on the same square. Try the same capture. Does the route through e5 still work?'],
      hint:['Выберите ладью d4 и коснитесь коня f6. Конь позволяет взять себя только прыжком буквой Г.',
        'Select the rook on d4 and try the knight on f6. You must make a knight’s leap to take it.']}],
    result:['При тех же координатах взятие стало невозможным. Чтобы взять коня, нужен прыжок на две клетки по одной оси и на одну по другой.', 'The same coordinates no longer allow the capture. Taking a knight requires two squares on one axis and one on the other.'],
  },{
    title:['Ответный прыжок','Leap in reply'],
    board:{h1:King,b5:Knight,h8:-King,d7:-Queen,f8:-Rook},
    steps:[{move:'b5d7',prompt:['Заберите ферзя белым конём. Ферзь позволяет подойти к нему по прямой или диагонали. Какой путь свободен?',
      'Take the queen with White’s knight. A queen lends straight lines and diagonals. Which path is open?'],
      hint:['Из b5 к ферзю d7 ведёт диагональ через c6. Обычный прыжок коня здесь не поможет.',
        'The diagonal from b5 to the queen on d7 runs through c6. A normal knight jump won’t work here.']},
      {move:'f8d7',prompt:['Ферзь снят, а белый конь остался конём. Вы за чёрных. Теперь ладья может отплатить ему его же прыжком.',
      'The queen is gone and the white knight is still a knight. Switch to Black. Your rook can now take it with a knight’s leap.'],
      hint:['Цель сменилась. С f8 ладья может прыгнуть на d7, где теперь стоит белый конь.',
        'The target has changed. Leap from f8 to d7 with the rook to take White’s knight.']}],
    result:['Чёрная ладья взяла коня прыжком. Теперь она снова ходит по прямой. Шаха на h1 нет.', 'Black’s rook leapt to take the knight. It now moves in straight lines again. The king on h1 is safe.'],
  },{
    title:['Снять шах по прямой','Stop a file check'],
    board:{e1:King,a8:Knight,h7:-King,e8:-Rook},
    steps:[{move:'a8e8',prompt:['Ладья даёт шах по вертикали. Возьмите её, оставив белого короля на месте.',
      'A rook gives check down the file. Remove the threat without moving White’s king.'],
      hint:['Конь a8 может взять ладью e8 по свободному восьмому ряду. Право на прямой ход даёт ладья.',
        'The a8 knight can take the e8 rook across the open rank. The rook lends it that straight move.']}],
    result:['Шах снят. Белый конь остался конём и атакует прыжком.', 'The check is gone. White’s knight remains a knight and attacks by leaping.'],
  },{
    title:['Уязвимая ладья','An exposed rook'],
    board:{a1:King,d4:Rook,h8:-King,d7:-Knight}, turn:'black',
    steps:[{move:'d7d4',prompt:['Вы за чёрных. Конь далеко от ладьи, зато между ними никого нет. Воспользуйтесь ходом цели и заберите ладью.',
      'Play Black. Your knight is far from the rook, but the file is clear. Use the rook’s move to take it.'],
      hint:['Конь d7 может пройти по свободной вертикали до ладьи на d4. Это особое взятие.',
        'The d7 knight can take the d4 rook along the open file. It borrows the rook’s move.']}],
    result:['До хода конь угрожал именно ладье d4. На следующей позиции это поле займёт король.', 'Before moving, the knight threatened the rook on d4. The next position puts a king on the same square.'],
  },{
    title:['Королю шаха нет','The king is safe'],
    board:{d4:King,h8:-King,d7:-Knight},turn:'white',
    steps:[{move:'d4c4',prompt:['На месте ладьи теперь белый король. Шах проверяют по обычным ударам, поэтому конь на d7 ему не угрожает. Шагните королём на линию c, сохранив ряд.',
      'White’s king replaces the rook. Only ordinary attacks count for check, so the d7 knight is no threat. Step over to the c-file without changing ranks.'],
      hint:['Король всегда ходит как обычно. С d4 он может спокойно перейти на c4.',
        'The king always moves normally. It is safe to step from d4 to c4.']}],
    result:['На d4 конь мог взять ладью по прямой. Королю он угрожал бы лишь прыжком. Поэтому король свободно ушёл на c4.', 'The knight could take a rook on d4 along the file. It can only attack a king with a normal knight jump, so the king is safe on c4.'],
  },{
    title:['Безопасный проход','Safe passage'],
    board:{e1:King,h1:Rook,a8:-King,f4:-Knight},castle:1,
    steps:[{move:'e1g1',prompt:['Спрячьте белого короля за ладьёй короткой рокировкой. Конь не бьёт поле прохода обычным прыжком.',
      'Castle White’s king behind its rook. The knight’s regular leap doesn’t cover the square the king crosses.'],
      hint:['Переместите короля e1 на g1. Король проходит через f1 в безопасности.',
        'Move the king from e1 to g1. It can cross f1 safely.']},
      {move:'f4f1',prompt:['Через f1 прошёл король, а остановилась там ладья. Вы за чёрных. На кого теперь охотится конь?',
      'The king crossed f1 but the rook stayed there. Play Black. Which piece can your knight now take?'],
      hint:['На f1 теперь ладья, поэтому коню с f4 доступно взятие по прямой.',
        'The rook now on f1 lets the f4 knight capture down the file.']},
      {move:'g1f1',prompt:['Ладья исчезла. У белого короля есть обычный ответ. Возьмите незащищённого коня.',
      'The rook is gone. White’s king has an ordinary reply. Take the unprotected knight.'],
      hint:['Король g1 берёт на f1 одним шагом. Ему не нужно повторять прыжок коня.',
        'Move the king from g1 to f1. A king needs only its regular step to take the knight.']}],
    result:['Оба короля в безопасности, других фигур не осталось. Ничья.', 'Both kings are safe and no other pieces remain. The game is drawn.'],
  },{
    title:['Кем дать шах?','Which piece can check?'],
    board:{g1:King,g7:Pawn,a8:-King,h8:-Rook},
    steps:[{move:'g7h8r',prompt:['Пешка берёт как в обычных шахматах. Из двух доступных ходов выберите тот, который снимет ладью. Дайте шах новой фигурой.',
      'A pawn captures in the usual way. Of its two moves here, choose the one that takes the rook, then promote with check.'],
      hint:['Берите с g7 на h8 по диагонали. Для шаха по всему ряду подойдут ладья или ферзь.',
        'Capture diagonally from g7 to h8. Promote to a rook or queen to check across the rank.']}],
    result:['Пешка взяла наискось. С h8 новая фигура дала шах по прямой. Теперь и её особым ходом может воспользоваться соперник.', 'The pawn captured diagonally. Its new form checks across the rank from h8. An enemy piece can now borrow its move to take it.'],
  },
]
export function startExercise(index=0) {
  const x = exercises[index]
  return {index,step:0,state:create(positionFrom(x.board,x.turn ?? 'white', x.castle ?? 0))}
}
export type Lesson = ReturnType<typeof startExercise>
export function lessonMove(lesson:Lesson,m:Move):Lesson {
  const step = exercises[lesson.index].steps[lesson.step]
  if (!step || m.from !== square(step.move.slice(0,2)) || m.to !== square(step.move.slice(2,4))) return lesson
  return {...lesson,step:lesson.step + 1,state:step.denied ? lesson.state : apply(lesson.state,{kind:'move',move:m})}
}
