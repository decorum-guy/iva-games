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
    ru: "Выберите «Карантин», затем пустую клетку. После этого передвиньте коня. Карта и движение — один ход.",
    en: "Choose Quarantine, then an empty square. Now move your knight. The card and move are one turn.",
    afterRu:
      "Запрет держится два хода чёрных. Он мешает приземлению, но не закрывает лучи: король всё ещё не может войти под удар.",
    afterEn:
      "The ban lasts two Black turns. It bars landing, not attack rays: a king still cannot step into check.",
    pieces: [
      { id: "wn", side: "white", type: "knight", square: "c3" },
      { id: "br", side: "black", type: "rook", square: "g7" },
    ],
  },
  {
    card: "reverse",
    ru: "Выберите «Задний ход», свою пешку c4 и её заднюю диагональ d3. Так можно брать при отступлении.",
    en: "Choose Reverse, your c4 pawn, and its backward diagonal d3. Retreating can capture.",
    afterRu:
      "Обратный шаг снимает право первого двойного хода. Пешка снова смотрит вперёд сразу после команды.",
    afterEn:
      "A backward move removes the initial double-step right. The pawn faces forward again immediately.",
    pieces: [
      { id: "wp", side: "white", type: "pawn", square: "c4" },
      { id: "bn", side: "black", type: "knight", square: "d3" },
    ],
  },
  {
    card: "cryo",
    ru: "Ваш король под шахом. Выберите «Криостаз» и заморозьте ладью a6. Подтвердите карту.",
    en: "Your king is in check. Choose Cryostasis and freeze the a6 rook. Confirm the card.",
    afterRu:
      "Замороженная ладья не атакует, но по-прежнему закрывает клетку. Она оттает после второго хода чёрных: у вас будет ход, чтобы уйти из-под удара.",
    afterEn:
      "A frozen rook cannot attack but still blocks its square. It thaws after Black’s second turn, giving you a move to escape.",
    pieces: [
      { id: "br", side: "black", type: "rook", square: "a6" },
      { id: "wp", side: "white", type: "pawn", square: "b2" },
    ],
  },
  {
    card: "front",
    ru: "Выберите «Ледниковый фронт» и третью горизонталь. Заморозятся обе армии. Подтвердите.",
    en: "Choose Glacial front and the third rank. Both armies will freeze. Confirm.",
    afterRu:
      "Заморозка следует за фигурами, а не за линией. Она закончится после следующего хода чёрных и затем белых. Своя ладья тоже пропускает движение.",
    afterEn:
      "The freeze follows pieces, not the line. It ends after Black’s next turn and then White’s. Your rook loses a move too.",
    pieces: [
      { id: "wr", side: "white", type: "rook", square: "c3" },
      { id: "bn", side: "black", type: "knight", square: "g3" },
    ],
  },
  {
    card: "debt",
    ru: "Выберите «Долг крови» и своего коня c3. Теперь за его взятие придётся заплатить фигурой.",
    en: "Choose Blood debt and your c3 knight. Capturing it will now cost the attacker a piece.",
    afterRu:
      "Метка живёт два будущих хода. Взявший король не погибает; побочное удаление не вызывает новую цепь. Метка открыта сопернику.",
    afterEn:
      "The mark lasts two future turns. A capturing king survives; the secondary removal never chains. Your opponent sees the mark.",
    pieces: [
      { id: "wn", side: "white", type: "knight", square: "c3" },
      { id: "br", side: "black", type: "rook", square: "c8" },
    ],
  },
  {
    card: "tectonic",
    ru: "Выберите «Тектонику», направление и третью горизонталь. Предпросмотр показывает весь сдвиг.",
    en: "Choose Tectonics, a direction and the third rank. The preview shows the entire shift.",
    afterRu:
      "Все фигуры ряда движутся одновременно, включая чужие и короля. Выход за край запрещён. Сдвинутая ладья теряет рокировку.",
    afterEn:
      "Every piece shifts simultaneously, including enemies and kings. No piece may leave the board. A shifted rook loses castling rights.",
    pieces: [
      { id: "wr", side: "white", type: "rook", square: "c3" },
      { id: "bn", side: "black", type: "knight", square: "d3" },
    ],
  },
  {
    card: "fate",
    ru: "Выберите «Перестановку судеб», затем пешку c7 и ладью c8. Превратите пешку и подтвердите обмен.",
    en: "Choose Twist of fate, then the c7 pawn and c8 rook. Promote your pawn and confirm the swap.",
    afterRu:
      "Ваша пешка превратилась; чужая на своём последнем ряду стала бы ферзём автоматически. Раздача идёт каждые три раунда: шестая карта сразу в открытый сброс, пустая колода не обновляется.",
    afterEn:
      "Your pawn promoted; an enemy pawn on its last rank would automatically queen. Draw every three rounds: a sixth card is openly discarded; empty decks stay empty.",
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
