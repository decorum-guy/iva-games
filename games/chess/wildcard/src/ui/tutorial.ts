import { createPosition } from "../core";
import type { CardAction, CardType, GameState, PieceInput } from "../core";
import type { Language } from "./text";
export interface Lesson {
  card: CardType;
  ru: string;
  en: string;
  afterRu: string;
  afterEn: string;
  pieces: PieceInput[];
}
const common: PieceInput[] = [
  { id: "wk", side: "white", type: "king", square: "a1" },
  { id: "bk", side: "black", type: "king", square: "h8" },
];
export const LESSONS: Lesson[] = [
  {
    card: "quarantine",
    ru: "В своей руке нажмите «Карантин». Выберите пустую клетку на доске и передвиньте коня. Всё это один ход.",
    en: "Tap Quarantine in your hand. Choose an empty square on the board, then move your knight. This uses one turn.",
    afterRu:
      "До конца своего второго хода чёрные не могут встать на эту клетку. Так можно закрыть путь к отступлению. Ладья всё ещё атакует сквозь пустую клетку.",
    afterEn:
      "Black cannot land on this square through the end of Black’s second turn. Use it to cut off a retreat. A rook can still attack through the empty square.",
    pieces: [
      { id: "wn", side: "white", type: "knight", square: "c3" },
      { id: "br", side: "black", type: "rook", square: "g7" },
    ],
  },
  {
    card: "reverse",
    ru: "Нажмите «Задний ход» в руке. Выберите свою пешку c4 и возьмите коня на d3 ходом назад по диагонали.",
    en: "Tap Reverse in your hand. Select your pawn on c4 and capture the knight on d3 diagonally backward.",
    afterRu:
      "Пешка отступила со взятием. Следующим обычным ходом она снова пойдёт вперёд. С начального ряда отступить нельзя: за ним своя первая горизонталь.",
    afterEn:
      "The pawn captured on its retreat. Its next ordinary move is forward again. A pawn on its starting rank cannot retreat onto its own back rank.",
    pieces: [
      { id: "wp", side: "white", type: "pawn", square: "c4" },
      { id: "bn", side: "black", type: "knight", square: "d3" },
    ],
  },
  {
    card: "cryo",
    ru: "Ладья a6 даёт шах. Нажмите «Криостаз» в руке, затем ладью на a6, чтобы заморозить её. На это уйдёт весь ход.",
    en: "The rook on a6 is giving check. Tap Cryostasis in your hand, then tap the rook on a6 to freeze it. This uses your whole turn.",
    afterRu:
      "Шах снят. Чёрные сходят другой фигурой, затем ходите вы. Ладья снова атакует в конце второго хода чёрных. До этого она остаётся на a6 и перекрывает линию.",
    afterEn:
      "Check is gone. Black plays a different piece, then you move. The rook attacks again at the end of Black’s second turn. Until then it stays on a6 and still blocks the line.",
    pieces: [
      { id: "br", side: "black", type: "rook", square: "a6" },
      { id: "wp", side: "white", type: "pawn", square: "b2" },
    ],
  },
  {
    card: "front",
    ru: "Нажмите «Ледниковый фронт» в руке, затем любую клетку третьей горизонтали, например c3. Подтвердите заморозку линии.",
    en: "Tap Glacial front in your hand and select any square on the third rank, such as c3. Confirm to freeze the line.",
    afterRu:
      "В свой ближайший ход чёрные не могут сходить конём g3, а вы — ладьёй c3. В конце вашего хода обе фигуры снова могут ходить и атаковать.",
    afterEn:
      "Black cannot move the g3 knight on their next turn. You cannot move the c3 rook on yours. Both pieces can move and attack again at the end of your turn.",
    pieces: [
      { id: "wr", side: "white", type: "rook", square: "c3" },
      { id: "bn", side: "black", type: "knight", square: "g3" },
    ],
  },
  {
    card: "debt",
    ru: "Ладья c8 угрожает вашему коню. Нажмите «Долг крови» в руке и пометьте коня c3. Метка действует до конца вашего следующего хода.",
    en: "The c8 rook threatens your knight. Tap Blood debt in your hand and mark the c3 knight. The mark lasts through the end of your next turn.",
    afterRu:
      "Чёрные видят метку. Если ладья сейчас возьмёт коня, обе фигуры погибнут. Только король может взять помеченную фигуру и выжить.",
    afterEn:
      "Black sees the mark. If the rook captures your knight now, both pieces fall. Only a king can capture a marked piece and survive.",
    pieces: [
      { id: "wn", side: "white", type: "knight", square: "c3" },
      { id: "br", side: "black", type: "rook", square: "c8" },
    ],
  },
  {
    card: "tectonic",
    ru: "Нажмите «Тектонику» в руке, выберите направление и любую клетку третьей горизонтали. Перед подтверждением посмотрите, куда сдвинутся фигуры.",
    en: "Tap Tectonics in your hand. Choose a direction and any square on the third rank. Check the preview before confirming.",
    afterRu:
      "Ладья и чужой конь сдвинулись вместе. Если так сдвинуть короля или ладью из начальной позиции, право на рокировку теряется, даже если вернуть фигуру обратно.",
    afterEn:
      "Your rook and the enemy knight shifted together. A king or rook displaced from its starting square loses its castling rights, even if it is shifted back later.",
    pieces: [
      { id: "wr", side: "white", type: "rook", square: "c3" },
      { id: "bn", side: "black", type: "knight", square: "d3" },
    ],
  },
  {
    card: "fate",
    ru: "Нажмите «Перестановку судеб» в руке, затем пешку c7 и ладью c8. Выберите фигуру для превращения пешки и подтвердите обмен.",
    en: "Tap Twist of fate in your hand, then the c7 pawn and c8 rook. Choose how to promote your pawn and confirm the swap.",
    afterRu:
      "Пешка попала на последнюю горизонталь и превратилась. В партии новые карты приходят обоим игрокам после каждого третьего хода чёрных. Если в руке уже пять карт, новая уйдёт в открытый сброс.",
    afterEn:
      "Your pawn reached its last rank and promoted. Both players draw after every third Black turn. If your hand already holds five cards, the new card goes to the public discard.",
    pieces: [
      { id: "wp", side: "white", type: "pawn", square: "c7" },
      { id: "br", side: "black", type: "rook", square: "c8" },
    ],
  },
];
/** The displayed choices and the lesson's acceptance gate share one contract. */
export function matchesLesson(index: number, action: CardAction): boolean {
  switch (index) {
    case 0:
      return action.move?.pieceId === "wn";
    case 1:
      return action.move?.pieceId === "wp" && action.move.to === "d3";
    case 2:
      return action.targetId === "br";
    case 3:
      return action.axis === "rank" && action.line === 2;
    case 4:
      return action.targetId === "wn";
    case 5:
      return action.line === 2;
    case 6:
      return (
        [action.targetId, action.secondId].includes("wp") &&
        [action.targetId, action.secondId].includes("br")
      );
    default:
      return false;
  }
}
export function lessonState(index: number): GameState {
  const lesson = LESSONS[index],
    s = createPosition([...common, ...lesson.pieces]);
  for (const side of ["white", "black"] as const) {
    const all = [...s.hands[side], ...s.decks[side]];
    s.hands[side] =
      side === "white"
        ? [
            all.splice(
              all.findIndex((c) => c.type === lesson.card),
              1,
            )[0],
          ]
        : [];
    s.decks[side] = all;
    s.discards[side] = [];
  }
  return s;
}
export const lessonText = (
  index: number,
  lang: Language,
  completed = false,
) => {
  const l = LESSONS[index];
  return completed ? (lang === "ru" ? l.afterRu : l.afterEn) : l[lang];
};
