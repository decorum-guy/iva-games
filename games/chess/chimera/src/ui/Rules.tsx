import { RulesText, type RuleSection } from "@iva-games/chess-guide";

const rules: Record<"ru" | "en", { intro: string; sections: RuleSection[] }> = {
  ru: {
    intro: "Белые ходят первыми. Цель — поставить мат: король соперника под ударом, и ни один ход его не спасает. В Химере две свои фигуры могут занять одну клетку и дальше двигаться вместе.",
    sections: [
      { title: "Как проходит ход", lines: [
        "Нажми свою фигуру и выбери доступную клетку. Можно передвинуть фигуру, взять чужую, соединить пару или разделить её. Любое из этих действий занимает весь ход.",
        "Ладья ходит по прямой, слон по диагонали, ферзь в обоих направлениях. Им нужен свободный путь. Конь прыгает буквой Г поверх фигур. Король ходит на соседнюю безопасную клетку.",
        "Пешка идёт вперёд на одну свободную клетку. С исходной позиции она может пройти две, если путь пуст. Берёт пешка на одну клетку по диагонали вперёд.",
      ] },
      { title: "Соедини ладью, слона или коня", lines: [
        "Выбери ладью, слона или коня, нажми «Соединить» и укажи другую свою одиночную ладью, слона или коня, до которой первая фигура может дойти за один ход. Обе останутся на клетке, куда ты пришёл. Можно соединить и две одинаковые фигуры. Пешки, короли и ферзи остаются одиночными. Третью фигуру к паре добавить нельзя.",
        "Например, если d2 свободна, ладья с d1 может прийти на своего коня на d3. На следующем ходу эта химера может прыгнуть с d3 на f4 как конь, перенеся с собой ладью.",
      ] },
      { title: "Как ходит и берёт химера", lines: [
        "Для каждого хода выбери движение одной из двух частей. Пара перемещается целиком и может так взять чужую фигуру. Нельзя пройти часть пути ладьёй, а затем прыгнуть конём за один ход.",
        "Если соперник берёт химеру, ты теряешь обе части сразу. Химера даёт шах, когда хотя бы одна из её частей бьёт клетку короля.",
      ] },
      { title: "Оставь одну часть на месте", lines: [
        "Выбери химеру, нажми «Разделить» и выбери фигуру, которая уйдёт. Передвинь её на свободную клетку или возьми соперника по её обычным правилам. Вторая часть останется на исходной клетке.",
        "Так можно оставить ладью между королём и атакующей фигурой, а коня послать в атаку. При любом ходе твой король должен оставаться в безопасности.",
      ] },
      { title: "Рокировка и особые ходы пешек", lines: [
        "Король и ладья, которые ещё не ходили, могут рокироваться при свободном пути. Король сдвигается на две клетки к ладье, а ладья встаёт сразу за ним. Король не может начинать под шахом, проходить через атакованную клетку или закончить на ней. Ладья теряет право рокировки при соединении, даже если позже отделится.",
        "Если чужая пешка прошла две клетки и встала рядом с твоей, на ближайшем ходу можно взять её на проходе: своя пешка идёт по диагонали на пропущенную клетку. На последнем ряду пешка превращается в ферзя, ладью, слона или коня. Последние три могут соединяться со следующего хода.",
      ] },
      { title: "Когда бывает ничья", lines: [
        "Если ходить нечем, но королю не объявлен шах, это пат и ничья. Два одиноких короля тоже завершают партию вничью. Соперники могут договориться о ничьей.",
        "Ничью можно заявить при третьем повторении позиции или после 50 ходов каждой стороны без взятия и хода пешкой. При пятом повторении или 75 таких ходах игра заканчивается автоматически.",
      ] },
    ],
  },
  en: {
    intro: "White moves first. Win by checkmate: the enemy king is under attack and has no legal escape. In Chimera two friendly pieces can share a square and travel together.",
    sections: [
      { title: "Take a turn", lines: [
        "Select one of your pieces, then a legal destination. You can move, capture, fuse two pieces or split a pair. Each choice takes your whole turn.",
        "Rooks move along ranks and files, bishops along diagonals, and queens in either direction. They need a clear path. Knights jump in an L over other pieces. A king moves one square to safety.",
        "A pawn advances one empty square, or two from its starting square if both are empty. It captures one square diagonally forward.",
      ] },
      { title: "Fuse a rook, bishop or knight", lines: [
        "Select a rook, bishop or knight, choose Fuse, then select a friendly single rook, bishop or knight it can reach in one normal move. Both stay on the destination square. Two of the same kind can fuse. Pawns, kings and queens stay single. A pair cannot take a third member.",
        "For example, with d2 clear, a rook on d1 can join a friendly knight on d3. On your next turn their chimera can jump from d3 to f4 like a knight, carrying the rook with it.",
      ] },
      { title: "Move or capture with a pair", lines: [
        "Use one component’s movement for the whole turn. Both pieces travel together and may capture an enemy on arrival. You cannot slide part of the way as a rook and finish with a knight jump.",
        "If an opponent captures a chimera, both pieces are lost. A chimera gives check if either component attacks the enemy king’s square.",
      ] },
      { title: "Leave one piece behind", lines: [
        "Select the chimera, choose Split and pick the piece to send out. Move it to an empty square or capture an enemy using its own movement. The other component stays on the starting square.",
        "For example, your rook can stay between your king and an attacker while its knight jumps away. Every move must leave your king safe.",
      ] },
      { title: "Castling and special pawn moves", lines: [
        "A king and rook that have never moved may castle if the path is clear. The king moves two squares toward the rook and the rook crosses to the square beside it. The king cannot start in check, cross an attacked square or finish in check. A rook that fuses loses castling rights, even after splitting.",
        "If an opposing pawn advances two squares to land beside yours, your pawn may immediately capture it en passant by moving diagonally onto the square it skipped. A pawn reaching the far rank becomes a queen, rook, bishop or knight. A promoted rook, bishop or knight can fuse on a later turn.",
      ] },
      { title: "Drawing the game", lines: [
        "If a player has no legal move and their king is safe, the game is drawn by stalemate. Two lone kings also draw. Players can agree to a draw.",
        "Claim a draw on the third occurrence of a position, or after 50 moves by each side without a pawn move or capture. The fifth occurrence or 75 such moves draws automatically.",
      ] },
    ],
  },
};

export function ChimeraRules({ lang }: { lang: keyof typeof rules }) {
  return <RulesText language={lang} {...rules[lang]} />;
}
