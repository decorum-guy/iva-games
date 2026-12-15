import { Bishop, King, Knight, Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { apply, create, positionFrom } from '../core/rules'

type Exercise = {
  title: [string, string]; intro: [string, string]; selected: [string, string]
  hint: [string, string]; result: [string, string]
  board: Record<string,number>; pairs: [string,string][]; move: string
  side?: Side; castle?: number; ep?: string; reject?: boolean
}
export const exercises: Exercise[] = [
  {
    title: ['Кто заплатит за пешку?',
      'Who pays for the pawn?'],
    intro: ['Слон может взять белую пешку. У какой вашей фигуры тот же номер? Выберите слона и проверьте.',
      'Your bishop can take the white pawn. Which of your pieces shares its number? Select the bishop to check.'],
    selected: ['За пешку вы отдадите ферзя. Попробуйте этот обмен.',
      'Taking the pawn will cost you your queen. Try the exchange.'],
    hint: ['Играете за чёрных. Слон c6 берёт на a4. Линия к ферзю h5 показывает, кем вы за это заплатите.',
      'Play Black. The c6 bishop can take on a4. The line to h5 shows the cost to your queen.'],
    result: ['Сняты пешка a4 и её двойник, ваш ферзь h5. Слон выжил. Шаг пешкой a6–a5 сохранил бы обе пары.',
      'The a4 pawn and its double, your queen on h5, are gone. The bishop survives. Playing a6–a5 would have kept both pairs intact.'],
    board:{g1:King,d1:Queen,a4:Pawn,e8:-King,h5:-Queen,c6:-Bishop,a6:-Pawn},
    pairs:[['a4','h5'],['d1','a6']], move:'c6a4',side:'black',
  }, {
    title: ['Уберите своего слона',
      'Clear your bishop out of the way'],
    intro: ['Белая ладья могла бы дать шах, но путь закрыт своим слоном. Возьмите его чёрного двойника, чтобы открыть линию.',
      'Your own bishop blocks the white rook’s check. Take the bishop’s black double to clear the file.'],
    selected: ['Возьмите коня. Сможет ли ладья дать шах?',
      'Take the knight. Will your rook give check?'],
    hint: ['Слона e3 связывает с конём d5 общий номер. Белый конь c3 может убрать обоих одним взятием.',
      'The bishop on e3 shares a number with the d5 knight. White’s c3 knight can remove both in one capture.'],
    result: ['Конь остался на d5. Исчезли его цель и белый слон e3. По открытой линии e ладья теперь шахует короля.',
      'Your knight stays on d5. Its target and the e3 bishop vanished. The rook now gives check up the e-file.'],
    board:{g1:King,e1:Rook,e3:Bishop,c3:Knight,e8:-King,d5:-Knight},
    pairs:[['e3','d5']], move:'c3d5',
  }, {
    title: ['Кто за ладьёй?',
      'Who needs the shield?'],
    intro: ['Ещё раз нацельте белого коня на d5. Теперь за двойником стоит ваш король. Проверьте, можно ли пойти на обмен.',
      'Aim the white knight at d5 again. This time your own king is behind the double. See if the exchange is legal.'],
    selected: ['Проверьте взятие пешки. Кто ещё исчезнет?',
      'Try taking the pawn. Who else would disappear?'],
    hint: ['Выберите коня c3 и коснитесь d5. Доска покажет обе потери до хода. Оставьте ладью на месте.',
      'Select the c3 knight and try d5. The board previews both losses. Keep the rook in place.'],
    result: ['Позиция не изменилась. Пешка d5 увела бы за собой ладью e2 и открыла шах вашему королю. Такой ход запрещён.',
      'Nothing moved. The d5 pawn would take the e2 rook with it and expose your king to check, so the move is illegal.'],
    board:{e1:King,e2:Rook,c3:Knight,a8:-King,e8:-Rook,d5:-Pawn},
    pairs:[['e2','d5']], move:'c3d5',reject:true,
  }, {
    title: ['Превращение под вопросом',
      'Will the pawn promote?'],
    intro: ['Пешке остался один шаг. Попробуйте взять ладью, с которой она связана. Кто окажется на последнем ряду?',
      'The pawn is one step from promotion. Capture the rook it’s paired with. Who will be left on the last rank?'],
    selected: ['Возьмите ладью. Успеет ли пешка превратиться?',
      'Take the rook. Will the pawn get to promote?'],
    hint: ['Белая пешка b7 и чёрная ладья a8 связаны. Возьмите ладью по диагонали и проверьте, доживёт ли пешка до превращения.',
      'White’s b7 pawn is linked to the a8 rook. Capture diagonally and see whether the pawn survives to promote.'],
    result: ['На a8 пусто. Пешка взяла своего двойника и исчезла вместе с ним до превращения. Остались два короля, это ничья.',
      'The a8 square is empty. The pawn took its own double and vanished with it before promotion. Only the kings remain. It’s a draw.'],
    board:{g1:King,b7:Pawn,h8:-King,a8:-Rook},pairs:[['b7','a8']],move:'b7a8',
  }, {
    title: ['Взятие на проходе',
      'En passant'],
    intro: ['Чёрные только что сыграли d7–d5. Возьмите пешку на проходе и проверьте, с какой клетки исчезнет её белый двойник.',
      'Black just played d7–d5. Capture en passant and see which white piece leaves with the pawn.'],
    selected: ['Возьмите на проходе. Кто уйдёт с пешкой?',
      'Take en passant. Which piece goes with the pawn?'],
    hint: ['С e5 идите на d6. Смотрите на номер чёрной пешки d5, хотя ваша пешка встанет на другое поле.',
      'Move from e5 to d6. Check the number on the d5 pawn even though your pawn lands elsewhere.'],
    result: ['Белая пешка пришла на d6. Исчезли пешка d5 и её двойник, ладья a1. Теперь белые уже не могут сделать длинную рокировку.',
      'Your pawn reaches d6. The d5 pawn disappeared with its double, the rook on a1. White can no longer castle queenside.'],
    board:{e1:King,a1:Rook,e5:Pawn,h8:-King,d5:-Pawn},pairs:[['a1','d5']],move:'e5d6',ep:'d6',castle:2,
  }, {
    title: ['Кто унаследует связь?',
      'Who inherits the bond?'],
    intro: ['Превратите белую пешку без взятия и дайте шах. Проверьте, кто останется в паре с новой фигурой.',
      'Promote the white pawn without capturing and give check. Find the new piece’s double.'],
    selected: ['Найдите превращение с шахом. Кто унаследует номер?',
      'Find a promotion that gives check. Who inherits the number?'],
    hint: ['На a8 нужен удар по всему восьмому ряду. Подойдут и ладья, и ферзь. Сверьте номер с пешкой h7.',
      'On a8 you need an attack along rank eight. A rook or queen can do it. Compare its number with the h7 pawn.'],
    result: ['С a8 вы дали шах. Номер сохранился. Если теперь взять пешку h7, новая фигура тоже исчезнет.',
      'You give check from a8. The number stayed the same. If you take h7, the promoted piece will vanish too.'],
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
  if (move.from !== square(x.move.slice(0,2)) || move.to !== square(x.move.slice(2,4))) return lesson
  return {...lesson,done:true,state:x.reject ? lesson.state : apply(lesson.state,{kind:'move',move})}
}
