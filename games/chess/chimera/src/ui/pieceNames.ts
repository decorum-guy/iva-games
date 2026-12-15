import type { Kind } from "../core";

export const names: Record<Kind, { ru: string; en: string }> = {
  P: { ru: "Пешка", en: "Pawn" },
  N: { ru: "Конь", en: "Knight" },
  B: { ru: "Слон", en: "Bishop" },
  R: { ru: "Ладья", en: "Rook" },
  Q: { ru: "Ферзь", en: "Queen" },
  K: { ru: "Король", en: "King" },
};
