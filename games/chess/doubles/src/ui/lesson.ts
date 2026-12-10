import { Bishop, King, Knight, Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { apply, create, positionFrom } from '../core/rules'

type Exercise = {
  title: [string, string]; intro: [string, string]; result: [string, string]
  board: Record<string,number>; pairs: [string,string][]; move: string
  side?: Side; castle?: number; ep?: string; reject?: boolean
}
export const exercises: Exercise[] = [
  {
    title:['Цена пешки','The price of a pawn'],
    intro:['Вы играете за чёрных. Слоном c6 возьмите на прицел белую пешку a4. Проверьте цену, затем подтвердите взятие.', 'Play Black. Aim the bishop on c6 at the white pawn on a4. Check the price, then confirm the capture.'],
    result:['Пешка a4 и чёрный ферзь h5 исчезли. Слон выжил. Ход a6–a5 вместо взятия сохранил бы обе пары.', 'The a4 pawn and the black h5 queen disappeared. The bishop survived. Playing a6–a5 instead would have kept both pairs intact.'],
    board:{g1:King,d1:Queen,a4:Pawn,e8:-King,h5:-Queen,c6:-Bishop,a6:-Pawn},
    pairs:[['a4','h5'],['d1','a6']], move:'c6a4',side:'black',
  }, {
    title:['Открыть вертикаль','Open the file'],
    intro:['Слон e3 заслоняет вашу ладью. Возьмите конём c3 чёрного коня d5 и проверьте, почему исчезнет ваш слон.', 'Your bishop on e3 blocks your rook. Take the black knight on d5 with your c3 knight. Check why your bishop will disappear.'],
    result:['Оба двойника исчезли. Белый конь выжил на d5, а ладья e1 даёт шах через освобождённую e3.', 'Both partners vanished. The white knight survives on d5 and the rook on e1 checks along the newly opened e-file.'],
    board:{g1:King,e1:Rook,e3:Bishop,c3:Knight,e8:-King,d5:-Knight},
    pairs:[['e3','d5']], move:'c3d5',
  }, {
    title:['Сохранить заслон','Keep the shield'],
    intro:['Попробуйте нацелить коня c3 на пешку d5. Перед взятием проверьте, что станет с вашим королём.', 'Try targeting the pawn on d5 with the c3 knight. Before taking it, inspect what would happen to your king.'],
    result:['Все фигуры остались на местах. Ладья e2 была двойником жертвы, и её снятие открыло бы короля e1 ладье e8.', 'Every piece stayed put. The e2 rook was the victim’s partner. Removing it would expose the king on e1 to the rook on e8.'],
    board:{e1:King,e2:Rook,c3:Knight,a8:-King,e8:-Rook,d5:-Pawn},
    pairs:[['e2','d5']], move:'c3d5',reject:true,
  }, {
    title:['Взаимное взятие','Mutual capture'],
    intro:['Пешка b7 берёт на a8 свою парную ладью. Проверьте обе потери и сыграйте ход.', 'The b7 pawn can take its paired rook on a8. Check both losses and play the move.'],
    result:['На a8 пусто. Пешка исчезла вместе с ладьёй до превращения. Остались два короля, поэтому партия завершилась вничью.', 'The a8 square is empty. The pawn vanished with the rook before it could promote. Only two kings remain, so the game ends in a draw.'],
    board:{g1:King,b7:Pawn,h8:-King,a8:-Rook},pairs:[['b7','a8']],move:'b7a8',
  }, {
    title:['Взять на проходе','Capture en passant'],
    intro:['Чёрные только что сыграли d7–d5. Возьмите на проходе пешкой e5 на d6 и проверьте пару снятой пешки.', 'Black just played d7–d5. Capture en passant with the e5 pawn on d6 and inspect the captured pawn’s partner.'],
    result:['Пешка на d6. Сняты пешка d5 и белая ладья a1. Право длинной рокировки белых израсходовано.', 'The pawn reached d6. The d5 pawn and White’s a1 rook disappeared. White lost its queenside castling right.'],
    board:{e1:King,a1:Rook,e5:Pawn,h8:-King,d5:-Pawn},pairs:[['a1','d5']],move:'e5d6',ep:'d6',castle:2,
  }, {
    title:['Связь после превращения','A bond after promotion'],
    intro:['Сыграйте a7–a8 и выберите ферзя. Найдите его двойника после превращения.', 'Play a7–a8 and promote to a queen. See which partner the queen keeps.'],
    result:['Ферзь a8 даёт шах и сохраняет пару с чёрной пешкой h7. Для превращённой фигуры новый жребий не нужен.', 'The queen on a8 gives check and retains its bond with Black’s h7 pawn. The promoted piece keeps its original draw.'],
    board:{g1:King,a7:Pawn,h8:-King,h7:-Pawn},pairs:[['a7','h7']],move:'a7a8q',
  },
]
export function startExercise(index = 0) {
  const x = exercises[index]
  return {index,done:false,state:create(positionFrom(x.board,x.side ?? 'white', x.castle ?? 0,x.pairs,x.ep ? square(x.ep) : -1))}
}
export type Lesson = ReturnType<typeof startExercise>
export function lessonMove(lesson: Lesson, move: Move): Lesson {
  const x = exercises[lesson.index]
  if (move.from !== square(x.move.slice(0,2)) || move.to !== square(x.move.slice(2,4)) || (x.move[4] && move.promotion !== Queen)) return lesson
  return {...lesson,done:true,state:x.reject ? lesson.state : apply(lesson.state,{kind:'move',move})}
}
