import type { Ability } from '../core'
import type { QuickLessonId } from '../tutorial/quickTeaching'
import type { Language } from './i18n'

type Lines = Record<Language, readonly [string, string, string]>
export const quickLessonText: Record<QuickLessonId, Lines> = {
  pawn: {
    ru: ['Пешка спешит к центру', 'С первого хода пешка может пройти две свободные клетки подряд. Подведите её вплотную к синей по диагонали.', 'Пешка вышла в центр. Теперь она угрожает синей, но и сама под ударом.'],
    en: ['Race for the centre', 'A pawn can cross two clear squares on its first move. Bring it within a diagonal step of the blue pawn.', 'Your pawn reached the centre. The pawns now attack each other.'],
  },
  'pawn-capture': {
    ru: ['Первый заряд', 'Снова ваш ход в той же расстановке. Пешка ходит прямо, а берёт наискось. Снимите угрозу и получите первое деление энергии.', 'За пешку дают 1, за коня или слона 2, за ладью 3, за ферзя 4. На шкале помещаются шесть делений.'],
    en: ['First charge', 'Same layout, your move again. Pawns move straight and take diagonally. Remove the threat and earn your first point of energy.', 'A pawn gives 1 energy, a bishop or knight 2, a rook 3 and a queen 4. The meter holds six.'],
  },
  knight: {
    ru: ['Прыжок через строй', 'Новое поле. Пешки отрезали путь вперёд и вправо. Конь прыгает буквой Г поверх фигур. Найдите ему свободное поле.', 'Конь перепрыгнул через строй. Для обычного прыжка важно, куда он приземлится. С зарядом он сможет брать и на пролёте.'],
    en: ['Jump the line', 'New position. Pawns stand ahead and to the right. A knight can leap over pieces in an L. Find an empty landing square.', 'Only the landing square matters for a normal jump. With enough energy, a knight can also capture in flight.'],
  },
  bishop: {
    ru: ['Открытая диагональ', 'Снова белые. Пешка на b2 закрывает слону одну диагональ. Выведите его по свободной.', 'До заряда слон не может взять через преграду. Попробуйте «Батарею» в приёмах фигур.'],
    en: ['An open diagonal', 'White again. The pawn on b2 blocks one diagonal. Develop your bishop along the open one.', 'An unpowered bishop cannot capture through a blocker. Try Battery in the piece drills.'],
  },
  rook: {
    ru: ['Добыть два деления', 'Новая позиция. По вертикали перед ладьёй стоит конь. Возьмите его обычным ходом и посмотрите на шкалу.', 'За коня получили 2. До импульса не хватает одного деления. Новый шах тоже приносит 2.'],
    en: ['Earn two points', 'New position. A knight is on the rook’s file. Capture it with a normal move and watch the energy meter.', 'The knight earned 2. You need one more for an Impulse. A fresh check also earns 2.'],
  },
  queen: {
    ru: ['Ферзь меняет линию', 'Новый пример. Ферзь ходит как ладья и слон. Найдите свободное поле по диагонали, не берите пешку.', 'Ферзь сменил и вертикаль, и горизонталь. Без взятия или нового шаха шкала не пополняется.'],
    en: ['Change files and ranks', 'New position. A queen moves like a rook or a bishop. Find an empty square on a diagonal and leave the pawn in play.', 'The queen changed both rank and file. A quiet move earns no energy without a fresh check.'],
  },
  king: {
    ru: ['Безопасное поле', 'Новое поле. Синяя ладья держит вертикаль d. Найдите королю соседнюю клетку вне этой линии.', 'Король в безопасности. Шах обязывает защититься. Если спастись нечем, это мат.'],
    en: ['Keep your king safe', 'New position. The blue rook controls the d-file. Step the king to a safe neighbouring square.', 'Your king is safe. You must answer a check. If there is no escape, it is checkmate.'],
  },
  impulse: {
    ru: ['Сдвинуть коня', 'Первая банка полна. За 3 деления ладья может вытолкнуть коня на клетку дальше. Выберите «Импульс», затем коня.', 'Ладья заняла место коня. Конь жив, награды за взятие нет. Все 3 деления ушли на один таран.'],
    en: ['Push the knight back', 'The first bank is full. For 3 energy the rook can push the knight back one square. Choose Impulse, then the knight.', 'The rook took the knight’s square. The knight survived, so there was no capture reward. One Ram used all 3 energy.'],
  },
  'battery-check': {
    ru: ['Шах через коня', 'Новая позиция. Заряд синих позволяет слону на b4 бить через одну фигуру. Сохраните короля на месте, закройте диагональ второй фигурой.', 'Конь и слон закрыли короля вдвоём. Синие лишь угрожали взятием, поэтому все 3 деления у них остались.'],
    en: ['Check through a knight', 'New position. Blue has enough energy for the bishop on b4 to attack through one piece. Keep your king in place and add a second blocker.', 'The knight and bishop blocked the line together. Blue only threatened to capture, so all 3 energy remain.'],
  },
  'ram-edge': {
    ru: ['Край доски', 'В новом примере пешка прижата к краю. Попробуйте сдвинуть её тараном. Для этого выберите «Импульс».', 'За пешкой нет клетки. Таран не сработал, заряд сохранился. Обычным ходом ладья может взять пешку.'],
    en: ['Out of room', 'In this position the pawn is on the edge. Choose Impulse and try to push it back with Ram.', 'There is no square behind the pawn. Ram failed and cost nothing. The rook could still capture it normally.'],
  },
  'ram-chain': {
    ru: ['Толкнуть двоих', 'Новый пример. За синей пешкой стоит ваш конь. За ним пусто. Попробуйте тараном сдвинуть весь ряд.', 'Ладья сдвинула и чужую пешку, и своего коня. За всем рядом нужно свободное поле. Короля толкать нельзя.'],
    en: ['Push two pieces', 'New position. Your knight is behind the blue pawn, with space beyond it. Use Ram to push the whole line.', 'Ram pushed the enemy pawn and your own knight. A chain needs a free square at the end. Kings cannot be pushed.'],
  },
  activate: {
    ru: ['Три хода на одном заряде', 'Новый пример. Обе банки полны. За 6 делений «Форсаж» даёт фигуре бесплатный приём на три ваших хода. Начните серию тараном.', 'На включение ушло 6. Первый таран уже засчитан, осталось два ваших хода. Синие пока могут продвинуть пешку.'],
    en: ['Three turns on one charge', 'New position. Both banks are full. Spend 6 on Overdrive to use one piece’s ability for free for three of your turns. Start with Ram.', 'Activation cost 6. The first Ram used one turn, leaving two. Blue has time to advance a pawn.'],
  },
  free: {
    ru: ['Второй таран', 'Та же партия. У ладьи ещё два хода в форсаже. Выберите «Приём» и оттесните коня ещё на клетку.', 'Второй таран бесплатный. Форсаж оплатили раньше. Остался один ход. Посмотрите, повлияет ли на него ответ синих.'],
    en: ['Ram again', 'Same game. The rook has two turns of Overdrive left. Choose Ability and push the knight back another square.', 'No energy spent. You paid for Overdrive earlier. One turn remains. See if Blue’s reply changes that.'],
  },
  expire: {
    ru: ['Чей ход на счётчике', 'Продолжаем. Счётчик у ладьи, но время идёт для всей стороны. Сделайте обычный шаг пешкой и проверьте, остался ли приём.', 'Форсаж закончился. В срок входят и первый приём, и ход другой фигуры. Ответы соперника срок не сокращают.'],
    en: ['Whose turn counts?', 'Same game. The counter sits on the rook but ticks on every turn you take. Advance the pawn one step and check the rook.', 'Overdrive ended. Activation and moves by other pieces count. Opposing turns do not.'],
  },
}

export const practiceText: Record<Ability, Lines> = {
  sweep: {
    ru: ['Подсечка', 'Освободите диагональ пешки. Она подтягивает врага на пустое поле прямо перед собой. Выберите коня.', 'Конь теперь перед пешкой. Оба остались на доске. Пока поле занято, повторить подсечку нельзя.'],
    en: ['Sweep', 'Clear your pawn’s diagonal. It can pull an enemy onto the empty square straight ahead. Select the knight.', 'The knight now blocks the pawn. Both survived. You cannot sweep again while the square ahead is occupied.'],
  },
  raid: {
    ru: ['Налёт', 'Ладья слишком близко для обычного прыжка. Перелетите через неё конём. Выберите одно из двух пустых полей за целью.', 'Конь взял ладью на пролёте. За неё дали 3 деления. Если на пути две цели, в партии вы выбираете одну.'],
    en: ['Raid', 'The rook is too close for a normal knight capture. Jump over it to one of the two empty landing squares.', 'The knight took the rook in flight for 3 energy. When there are two possible victims, choose one.'],
  },
  battery: {
    ru: ['Батарея', 'Своя пешка загораживает ладью. С зарядом слон берёт по диагонали через одну фигуру. Найдите цель за пешкой.', 'Пешка осталась на месте. Слон забрал ладью и заработал 3 деления. Через две преграды он бы не прошёл.'],
    en: ['Battery', 'Your pawn blocks the path to the rook. A charged bishop can capture through one piece on a diagonal. Pick the target beyond the pawn.', 'The pawn stayed put. The bishop took the rook for 3 energy. Two blockers would have stopped it.'],
  },
  ram: quickLessonText['ram-chain'],
  rotation: {
    ru: ['Ротация', 'Конь занял идеальное место для шаха ферзём. Поменяйте их местами по свободной диагонали. Обмен с королём запрещён.', 'Ферзь смотрит прямо на короля. Новый шах принёс 2 деления. За повтор того же шаха в той же расстановке награды нет.'],
    en: ['Rotation', 'Your knight occupies a perfect square for a queen check. Swap them along the clear diagonal. A king cannot take part.', 'The queen gives check and earns 2 energy. Repeating the same check in the same position earns nothing.'],
  },
  cover: {
    ru: ['Под прикрытием', 'Ладья даёт шах. Выберите свободное соседнее поле для короля. Соседний конь займёт его место. Пешка так прикрыть не может.', 'Король в безопасности, конь занял его прежнее поле. Даже на линии ладьи можно укрыться за конём.'],
    en: ['Covered retreat', 'The rook gives check. Step your king to an empty adjacent square. The knight next to him will fill the gap. A pawn cannot do this.', 'The king is safe. The knight took his place. With the knight in the way the king can even stay on the rook’s file or rank.'],
  },
}
