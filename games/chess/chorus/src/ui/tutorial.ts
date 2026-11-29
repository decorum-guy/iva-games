import { createInitialState, parseSquare, positionKey } from "../core";
import type { Action, PieceType, Side, State } from "../core";
import type { Language } from "./words";
function fixture(entries: [Side, PieceType, string][]): State {
  const s = createInitialState();
  s.pieces = entries.map(([side, type, sq], i) => ({
    id: "t" + i,
    side,
    type,
    square: parseSquare(sq),
    origin: parseSquare(sq),
    moved: true,
  }));
  s.repetition = { [positionKey(s)]: 1 };
  return s;
}
export interface Lesson {
  title: Record<Language, string>;
  body: Record<Language, string>;
  after: Record<Language, string>;
  state: () => State;
  accept: (a: Action) => boolean;
  hint: [string, string];
}
export const lessons: Lesson[] = [
  {
    title: { ru: "Восемь голосов", en: "Eight voices" },
    body: {
      ru: "Выбери пешку a2 и клетку a4. Один двойной шаг поднимет весь пешечный ряд.",
      en: "Choose the a2 pawn, then a4. One double-step order advances the entire pawn line.",
    },
    after: {
      ru: "Все восемь пешек выполнили один приказ. Сопернику тоже достаётся один ход.",
      en: "All eight pawns followed one order. Your opponent gets one turn too.",
    },
    state: createInitialState,
    accept: (a) =>
      a.kind === "order" && a.piece === "P" && a.order === "QUIET_2",
    hint: ["a2", "a4"],
  },
  {
    title: { ru: "Прыжок дуэтом", en: "A duet of knights" },
    body: {
      ru: "Кони получают одинаковый вектор. Выбери b1 → c3 и проверь второй прыжок g1 → h3.",
      en: "Knights share the same vector. Choose b1 → c3 and watch the second leap, g1 → h3.",
    },
    after: {
      ru: "Нельзя оставить второго коня на месте по своему желанию. Планируй оба прыжка.",
      en: "You cannot choose to leave the second knight behind. Plan both leaps.",
    },
    state: createInitialState,
    accept: (a) =>
      a.kind === "order" && a.piece === "N" && a.dx === 1 && a.dy === 2,
    hint: ["b1", "c3"],
  },
  {
    title: { ru: "Пауза тоже часть хора", en: "A rest in the score" },
    body: {
      ru: "Ладьи на a1 и a3. Прикажи a3 → a6. Задняя ладья останется: в начале хода путь был занят.",
      en: "Rooks stand on a1 and a3. Order a3 → a6. The rear rook stays because its path was occupied when the turn began.",
    },
    after: {
      ru: "Освободившийся путь не открывается для той же команды. Предпросмотр показывает и тех, кто остаётся.",
      en: "A vacated path is not reused within this order. The preview also shows pieces that stay.",
    },
    state: () =>
      fixture([
        ["white", "K", "h1"],
        ["black", "K", "h8"],
        ["white", "R", "a1"],
        ["white", "R", "a3"],
      ]),
    accept: (a) =>
      a.kind === "order" && a.piece === "R" && a.dx === 0 && a.dy === 3,
    hint: ["a3", "a6"],
  },
  {
    title: { ru: "Двойной удар", en: "A double strike" },
    body: {
      ru: "Выбери коня b1 и клетку c3. Оба коня берут цели одним приказом.",
      en: "Choose the b1 knight and c3. Both knights capture a target with the same order.",
    },
    after: {
      ru: "Два взятия — один ход. Но проверь, не отдаёшь ли ты одну фигуру ради другой.",
      en: "Two captures, one turn. Check that one piece is not being sacrificed for the other.",
    },
    state: () =>
      fixture([
        ["white", "K", "h1"],
        ["black", "K", "h8"],
        ["white", "N", "b1"],
        ["white", "N", "f1"],
        ["black", "R", "c3"],
        ["black", "B", "g3"],
      ]),
    accept: (a) =>
      a.kind === "order" && a.piece === "N" && a.dx === 1 && a.dy === 2,
    hint: ["b1", "c3"],
  },
  {
    title: { ru: "Новые голоса", en: "New voices" },
    body: {
      ru: "Проведи пешки a7 → a8. Каждой можно выбрать свой тип; новые фигуры присоединятся к своим группам.",
      en: "Advance a7 → a8. Choose a separate type for each pawn; promoted pieces will join their new groups.",
    },
    after: {
      ru: "Превращения происходят вместе. Новой фигуре не достаётся дополнительный ход.",
      en: "The promotions happen together. A new piece does not get an extra move.",
    },
    state: () =>
      fixture([
        ["white", "K", "h1"],
        ["black", "K", "h6"],
        ["white", "P", "a7"],
        ["white", "P", "c7"],
      ]),
    accept: (a) =>
      a.kind === "order" && a.piece === "P" && a.order === "QUIET_1",
    hint: ["a7", "a8"],
  },
  {
    title: { ru: "Финальный аккорд", en: "The final chord" },
    body: {
      ru: "Цель прежняя — мат. Выбери ферзя g6 → g7: король больше не сможет уйти от шаха.",
      en: "The goal is still checkmate. Choose the queen, g6 → g7: the king has no escape.",
    },
    after: {
      ru: "Мат! В обычной партии ищи комбинацию всей группы и всегда береги своего короля.",
      en: "Checkmate! In a real game, look for combinations across the group and keep your own king safe.",
    },
    state: () =>
      fixture([
        ["white", "K", "f6"],
        ["white", "Q", "g6"],
        ["black", "K", "h8"],
      ]),
    accept: (a) =>
      a.kind === "order" && a.piece === "Q" && a.dx === 0 && a.dy === 1,
    hint: ["g6", "g7"],
  },
];
