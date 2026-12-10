import type { RuleSection } from '@iva-games/chess-guide';

export const guide = {
  ru: {
    intro: 'Поставь мат королю соперника. Белые начинают. За свой ход ты отдаёшь один приказ всем своим фигурам выбранного типа или отдельно ходишь королём.',
    sections: [
      { title: 'Как отдать приказ', lines: [
        'Выбери фигуру из группы, затем клетку назначения. Этот ход задаёт направление и расстояние всей группе. Предпросмотр показывает, кто пойдёт, кто останется и кого возьмут. Нажми «Выполнить приказ». Пока не подтвердил, можно выбрать другой ход.',
        'Например, b1 → c3 приказывает каждому белому коню прыгнуть на одну вертикаль вправо и две горизонтали вверх. Из начальной позиции второй конь одновременно пойдёт с g1 на h3. Оставить одного из двух на месте по своему выбору нельзя.',
      ] },
      { title: 'Кто пойдёт, а кто останется', lines: [
        'Ладьи ходят по прямой, слоны по диагонали, ферзи обоими способами. Кони прыгают буквой Г через препятствия. Фигура, у которой путь закрыт, цель занята своей фигурой или находится за доской, пропускает приказ. Хотя бы одна фигура должна суметь его выполнить.',
        'Все пути проверяются по доске до хода. Если на a1 и a3 стоят твои ладьи, при приказе a3 → a6 задняя останется на a1. Передняя освободит линию только для следующего хода. Несколько фигур могут одновременно брать разных противников.',
      ] },
      { title: 'Пешки, взятие на проходе и превращение', lines: [
        'Все пешки получают один приказ — шаг вперёд на одну или две клетки либо взятие по одной и той же диагонали. Двойной шаг доступен только с исходного места по свободному пути. Приказ a2 → a4 в начале партии двигает сразу восемь пешек.',
        'Сразу после двойного шага чужой пешки соседняя пешка может взять её на проходе, встав на клетку, которую та прошла. Один приказ может так взять несколько пешек. Для каждой своей пешки, дошедшей до последней горизонтали, выбери ферзя, ладью, слона или коня. Со следующего хода она слушается новой группы.',
      ] },
      { title: 'Король, рокировка и шах', lines: [
        'Выбери короля и соседнюю клетку — он сразу сделает ход. Для рокировки выбери клетку в двух шагах к исходной ладье и нажми «Выполнить приказ». Ладья переступит через короля. Они должны ещё не ходить, между ними не должно быть фигур. Король не может рокировать из-под шаха, через атакованную клетку или под удар.',
        'Приказ проверяется для всей группы сразу. Если после него хотя бы одна фигура соперника атакует твоего короля по обычным шахматным правилам, приказ недоступен. Шах можно закрыть групповым ходом. Если законного ответа нет, это мат.',
      ] },
      { title: 'Победа и ничья', lines: [
        'Мат или сдача соперника дают победу. Пат — отсутствие законного приказа без шаха. При пате, двух оставшихся королях или соглашении игроков партия заканчивается вничью.',
        'После третьего появления одной позиции или 50 ходов каждой стороны без хода пешкой и без взятия можно заявить ничью. На пятом повторении или после 75 таких ходов каждой стороны ничья наступает автоматически. Весь приказ считается одним ходом, сколько бы фигур ни сдвинулось.',
      ] },
    ],
  },
  en: {
    intro: 'Checkmate the opposing king. White starts. On your turn, give one order to every friendly piece of a chosen type, or move your king separately.',
    sections: [
      { title: 'Giving an order', lines: [
        'Choose one member of the group and its destination. That move sets the direction and distance for the entire group. The preview shows who moves, who stays and which enemies will be captured. Press “Give the order” to commit. Until then you can choose a different move.',
        'For example, b1 → c3 tells every white knight to jump one file right and two ranks up. In the opening position the other knight moves from g1 to h3 at the same time. Both knights must obey if they can.',
      ] },
      { title: 'Who moves and who stays', lines: [
        'Rooks move along ranks and files, bishops along diagonals, and queens in both ways. Knights jump in an L shape over intervening pieces. A piece stays put if its path is blocked, the target is friendly or off the board. At least one piece must carry out the order.',
        'Paths are checked on the board as it stood before the order. With rooks on a1 and a3, ordering a3 → a6 leaves the rear rook on a1. The vacated path becomes usable next turn. Several pieces can capture different enemies at once.',
      ] },
      { title: 'Pawn orders, en passant and promotion', lines: [
        'All pawns receive the same order. Advance one square, advance two, or capture along the same forward diagonal. A double step needs a clear path from the pawn’s original square. Ordering a2 → a4 at the start advances all eight white pawns.',
        'Immediately after an adjacent enemy pawn advances two squares, your pawn can take it en passant by moving onto the square it crossed. One order can capture several pawns this way. For each pawn reaching the final rank, choose a queen, rook, bishop or knight. It follows its new group from the next turn.',
      ] },
      { title: 'The king, castling and check', lines: [
        'Choose your king and an adjacent square to move immediately. To castle, select the square two steps toward an original rook and press “Give the order”. That rook crosses the king to the square beside it. Both pieces must be unmoved and the path empty. The king must start safe, cross a safe square and finish safe.',
        'The game checks the position after the whole order. An order is illegal if any opposing piece then attacks your king by ordinary chess geometry. A group can block or capture to escape check. Check without a legal reply is checkmate.',
      ] },
      { title: 'Winning and drawing', lines: [
        'Checkmate or your opponent’s resignation wins. Stalemate means no legal order while the king is safe. Stalemate, bare kings or mutual agreement draw the game.',
        'Claim a draw on the third occurrence of a position or after 50 moves by each side without a pawn move or capture. The game draws automatically on the fifth occurrence or after 75 such moves by each side. An entire order counts as one move, however many pieces moved.',
      ] },
    ],
  },
} satisfies Record<'ru' | 'en', { intro: string; sections: RuleSection[] }>;
