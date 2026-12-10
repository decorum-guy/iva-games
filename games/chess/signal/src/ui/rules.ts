import type { RuleSection } from '@iva-games/chess-guide'

export const guide = {
  ru: {
    intro: 'Поставь мат королю соперника. В «Сигнале» брать и давать шах могут только фигуры, связанные со своим королём. Белые ходят первыми, затем стороны по очереди передвигают по одной фигуре.',
    sections: [
      { title: 'Как проходит сигнал', lines: [
        'Две свои фигуры связаны, если хотя бы одна защищает клетку другой своим обычным ударом. Сигнал проходит по связи в обе стороны. Король всегда подключён. Любая цепочка таких пар до него подключает фигуру. Отдельная группа без короля может защищать друг друга, но теряет право брать.',
        'Ладья защищает по вертикали и горизонтали, слон по диагонали, ферзь в обоих направлениях. Любая фигура на пути перекрывает линию. Конь прыгает буквой Г, король защищает соседние клетки. Пешка защищает на одну клетку по диагонали вперёд.',
      ] },
      { title: 'Как сделать ход', lines: [
        'Выбери свою фигуру и отмеченную клетку. На пустую клетку может пойти и отключённая фигура. Для взятия нужна связь до начала хода. Оба игрока получают новую сеть сразу после хода. Кнопка «Связи» помогает проследить цепочку.',
        'Пример. У белых король e1, ладья c1 и конь c3. Между ними свободные линии. Ладья связывает короля с конём, поэтому конь может взять пешку на d5. Если на d5 связь исчезнет, перед следующим взятием коня придётся подключить заново.',
      ] },
      { title: 'Шах и мат', lines: [
        'Шах даёт подключённая фигура, которая атакует клетку короля. Даже фигура под связкой продолжает угрожать королю, пока получает сигнал. Чтобы снять шах, можно увести короля, перекрыть удар, взять атакующую фигуру или разорвать её цепочку до короля.',
        'Ход разрешён, только если в новой позиции твой король в безопасности. Шах без единого законного ответа означает мат. Сдача также завершает партию победой соперника.',
      ] },
      { title: 'Пешки и рокировка', lines: [
        'Пешка идёт прямо на свободную клетку. С исходной позиции возможен двойной шаг, если обе клетки свободны. Бьёт по диагонали только при наличии сигнала. Сразу после двойного шага чужой пешки подключённая соседняя пешка может взять её на проходе, перейдя на пройденную ею клетку. На последней горизонтали выбери ферзя, ладью, слона или коня.',
        'При рокировке король идёт на две клетки к одной из своих исходных ладей, а ладья встаёт за ним. Обе фигуры должны ещё не ходить, клетки между ними должны быть свободны. Король должен быть в безопасности в начале, на проходе и в конечной позиции с переставленной ладьёй.',
      ] },
      { title: 'Когда бывает ничья', lines: [
        'Если шаха нет и законных ходов нет, это пат. Два оставшихся короля тоже дают ничью. Игроки могут согласиться на ничью.',
        'Можно заявить ничью после третьего появления одной позиции или 50 ходов каждой стороны подряд без хода пешкой и без взятия. При пятом повторении или 75 таких ходах каждой стороны игра завершится автоматически.',
      ] },
    ],
  },
  en: {
    intro: 'Checkmate the opposing king. In Signal only pieces connected to their king can capture or give check. White moves first, then the sides alternate, moving one piece per turn.',
    sections: [
      { title: 'How the signal travels', lines: [
        'Two allies link whenever either one defends the other’s square with its normal attack. The signal travels both ways. The king is always connected. A piece is connected if a chain of links reaches its king. An isolated group can defend each other and still lack permission to capture.',
        'A rook defends along ranks and files, a bishop along diagonals, and a queen in both ways. Any intervening piece blocks a line. Knights jump in an L shape, kings defend adjacent squares, and pawns defend one square diagonally forward.',
      ] },
      { title: 'Making a move', lines: [
        'Select your piece, then a marked destination. A disconnected piece can move to an empty square. Capturing requires a connection before the move begins. Both sides’ networks update immediately afterward. Turn on Links to trace the chain.',
        'Example. White has a king on e1, rook on c1 and knight on c3 with clear lines between them. The rook connects the knight to the king, so the knight can capture a pawn on d5. If it loses contact on d5, it must reconnect before its next capture.',
      ] },
      { title: 'Check and checkmate', lines: [
        'A connected enemy attacking your king’s square gives check. Even a pinned piece threatens the king while connected. You can escape check by moving the king, blocking, capturing the attacker or cutting its link to its king.',
        'Each move must leave your king safe in the resulting position. Check with no legal reply is checkmate. A player also wins if the opponent resigns.',
      ] },
      { title: 'Pawns and castling', lines: [
        'Pawns advance straight to an empty square and may step twice from their original square if both squares are clear. A connected pawn captures diagonally forward. Immediately after an adjacent enemy pawn advances two squares, your connected pawn can capture it en passant by moving to the square it crossed. On the final rank, choose a queen, rook, bishop or knight.',
        'To castle, move the king two squares toward an original rook. That rook crosses to the square beside the king. Both pieces must be unmoved and the path between them empty. The king must be safe at the start, on the square it crosses and in the final position after the rook moves.',
      ] },
      { title: 'Draws', lines: [
        'No legal move without check is stalemate. Bare kings also draw. Players can agree to a draw.',
        'A player can claim a draw on the third occurrence of a position or after 50 moves by each side without a pawn move or capture. The game draws automatically on the fifth occurrence or after 75 such moves by each side.',
      ] },
    ],
  },
} satisfies Record<'ru' | 'en', { intro: string; sections: RuleSection[] }>
