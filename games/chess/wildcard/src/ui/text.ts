import type { CardType, PieceType } from "../core";
export type Language = "ru" | "en";
export const CARD_TEXT: Record<
  CardType,
  {
    ru: [string, string, string];
    en: [string, string, string];
    rarity: 0 | 1 | 2 | 3;
    mark: string;
  }
> = {
  quarantine: {
    ru: [
      "Карантин",
      "Запретите сопернику пустую клетку на два его хода. Затем сделайте обычный ход. Лучи атак проходят.",
      "Карта + ход",
    ],
    en: [
      "Quarantine",
      "Bar an empty square for two enemy turns. Then make a normal move. Attack rays pass through.",
      "Card + move",
    ],
    rarity: 0,
    mark: "◇",
  },
  reverse: {
    ru: [
      "Задний ход",
      "Отступите своей пешкой на одну клетку: прямо или со взятием по диагонали.",
      "Карта + ход пешкой",
    ],
    en: [
      "Reverse",
      "Move your pawn one square backward: straight, or diagonally to capture.",
      "Card + pawn move",
    ],
    rarity: 0,
    mark: "↶",
  },
  cryo: {
    ru: [
      "Криостаз",
      "Заморозьте чужую фигуру, кроме короля, до конца ближайшего хода её владельца.",
      "Весь ход",
    ],
    en: [
      "Cryostasis",
      "Freeze an enemy piece, except the king, until the end of its owner’s next turn.",
      "Whole turn",
    ],
    rarity: 1,
    mark: "❄",
  },
  front: {
    ru: [
      "Ледниковый фронт",
      "Заморозьте все фигуры одной линии, кроме королей, на следующие два хода. Свои тоже!",
      "Весь ход",
    ],
    en: [
      "Glacial front",
      "Freeze every non-king piece on one line for the next two turns. Yours too!",
      "Whole turn",
    ],
    rarity: 1,
    mark: "≋",
  },
  debt: {
    ru: [
      "Долг крови",
      "Пометьте свою фигуру на два следующих хода. Взявшая её фигура тоже погибнет. Король защищён.",
      "Весь ход",
    ],
    en: [
      "Blood debt",
      "Mark your piece for two future turns. Its captor also falls. Kings are immune.",
      "Whole turn",
    ],
    rarity: 1,
    mark: "♠",
  },
  tectonic: {
    ru: [
      "Тектоника",
      "Сдвиньте весь ряд на клетку влево или вправо. Никто не должен выйти за край.",
      "Весь ход",
    ],
    en: [
      "Tectonics",
      "Shift an entire rank one square left or right. No piece may leave the board.",
      "Whole turn",
    ],
    rarity: 2,
    mark: "⇄",
  },
  fate: {
    ru: [
      "Перестановка судеб",
      "Поменяйте местами две любые фигуры, кроме королей. Армии сохраняются.",
      "Весь ход",
    ],
    en: [
      "Twist of fate",
      "Swap any two non-king pieces. Each keeps its allegiance.",
      "Whole turn",
    ],
    rarity: 3,
    mark: "∞",
  },
};
export const PIECES: Record<Language, Record<PieceType, string>> = {
  ru: {
    pawn: "пешка",
    knight: "конь",
    bishop: "слон",
    rook: "ладья",
    queen: "ферзь",
    king: "король",
  },
  en: {
    pawn: "pawn",
    knight: "knight",
    bishop: "bishop",
    rook: "rook",
    queen: "queen",
    king: "king",
  },
};
export const tr = (lang: Language, ru: string, en: string) =>
  lang === "ru" ? ru : en;
export const sideName = (lang: Language, side: "white" | "black") =>
  side === "white" ? tr(lang, "Белые", "White") : tr(lang, "Чёрные", "Black");

export function turnsLabel(lang: Language, count: number): string {
  if (lang === "en") return `${count} ${count === 1 ? "turn" : "turns"}`;
  const last = count % 10,
    ten = count % 100;
  return `${count} ${last === 1 && ten !== 11 ? "ход" : last >= 2 && last <= 4 && (ten < 12 || ten > 14) ? "хода" : "ходов"}`;
}
export function effectDeadline(
  lang: Language,
  expires: number,
  serial: number,
): string {
  const side = expires % 2 ? "white" : "black",
    second = expires - serial > 2;
  if (lang === "en")
    return `Through ${side === "white" ? "White" : "Black"}’s ${second ? "second" : "next"} turn`;
  return `До конца ${second ? "второго" : "ближайшего"} хода ${side === "white" ? "белых" : "чёрных"}`;
}
