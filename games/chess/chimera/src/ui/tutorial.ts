import { createGame, finalizeFixture, square } from "../core";
import type { Color, Kind, Move, State } from "../core";
export interface Lesson {
  title: { ru: string; en: string };
  text: { ru: string; en: string };
  pieces: [string, Color, Kind[]][];
  from: string;
  to: string;
  kind: Move["kind"];
  component?: Kind;
  promotion?: "Q" | "R" | "B" | "N";
}
const kings: [string, Color, Kind[]][] = [
  ["a1", "white", ["K"]],
  ["h8", "black", ["K"]],
];
export const lessons: Lesson[] = [
  {
    title: { ru: "Две фигуры — один ход", en: "Two pieces, one move" },
    text: {
      ru: "Соедини ладью d1 с конём d3. Ладья идёт к своему союзнику по обычной прямой.",
      en: "Fuse the d1 rook with the d3 knight. The rook reaches its ally along an ordinary straight line.",
    },
    pieces: [...kings, ["d1", "white", ["R"]], ["d3", "white", ["N"]]],
    from: "d1",
    to: "d3",
    kind: "fuse",
  },
  {
    title: {
      ru: "Перенеси ладью через заслон",
      en: "Carry the rook over a blockade",
    },
    text: {
      ru: "Химера ходит любым одним способом своих частей. Прыгни с d3 на f4 конём — ладья отправится вместе с ним.",
      en: "A chimera uses either component’s movement. Jump from d3 to f4 like a knight; the rook travels with it.",
    },
    pieces: [
      ...kings,
      ["d3", "white", ["R", "N"]],
      ["d4", "black", ["P"]],
      ["e3", "black", ["P"]],
    ],
    from: "d3",
    to: "f4",
    kind: "move",
  },
  {
    title: { ru: "Разделись и возьми фигуру", en: "Split and capture" },
    text: {
      ru: "Выбери «Разделить» и ладью. Возьми слона f7 с f4. Конь останется на f4: это всё один ход.",
      en: "Choose Split and the rook. Capture the f7 bishop from f4. The knight remains on f4; this is one turn.",
    },
    pieces: [...kings, ["f4", "white", ["R", "N"]], ["f7", "black", ["B"]]],
    from: "f4",
    to: "f7",
    kind: "split",
    component: "R",
  },
  {
    title: {
      ru: "Одна потеря — две части",
      en: "One capture loses both parts",
    },
    text: {
      ru: "Возьми чужую химеру на d4 ладьёй d1. Обе её части исчезнут. Сила соединения требует осторожности.",
      en: "Capture the enemy chimera on d4 with the d1 rook. Both components disappear. Combining strength also concentrates risk.",
    },
    pieces: [...kings, ["d1", "white", ["R"]], ["d4", "black", ["B", "N"]]],
    from: "d1",
    to: "d4",
    kind: "move",
  },
  {
    title: { ru: "Оставь защитника", en: "Leave a defender behind" },
    text: {
      ru: "Раздели химеру e2: конь идёт на f4, ладья остаётся закрывать короля. Увести всю химеру нельзя — это открыло бы шах.",
      en: "Split e2: move the knight to f4 while the rook shields your king. Moving the whole chimera would expose check.",
    },
    pieces: [
      ["e1", "white", ["K"]],
      ["a8", "black", ["K"]],
      ["e8", "black", ["R"]],
      ["e2", "white", ["R", "N"]],
    ],
    from: "e2",
    to: "f4",
    kind: "split",
    component: "N",
  },
  {
    title: { ru: "Выбери новое будущее пешки", en: "Choose a pawn’s future" },
    text: {
      ru: "Переведи пешку b7 на b8 и выбери коня. После превращения он сможет соединяться. Ферзь и король не соединяются.",
      en: "Move b7 to b8 and choose a knight. After promotion it can fuse. Queens and kings cannot fuse.",
    },
    pieces: [...kings, ["b7", "white", ["P"]]],
    from: "b7",
    to: "b8",
    kind: "move",
    promotion: "N",
  },
  {
    title: { ru: "Цель остаётся прежней", en: "The goal stays the same" },
    text: {
      ru: "Поставь мат: ферзь g6 → g7. В полной партии от шаха можно защищаться также соединением и разделением.",
      en: "Deliver checkmate: queen g6 → g7. In a full game, fusion and splitting can also defend against check.",
    },
    pieces: [
      ["f6", "white", ["K"]],
      ["h8", "black", ["K"]],
      ["g6", "white", ["Q"]],
    ],
    from: "g6",
    to: "g7",
    kind: "move",
  },
];
export function lessonState(index: number): State {
  const s = createGame();
  s.board = Array(64).fill(null);
  for (const [at, color, kinds] of lessons[index].pieces)
    s.board[square(at)] = {
      color,
      components: kinds.map((kind, i) => ({
        kind,
        id: at + "-" + i,
        moved: true,
        origin: square(at),
      })),
    };
  return finalizeFixture(s);
}
export function lessonAccepts(index: number, state: State, action: Move) {
  const l = lessons[index];
  return (
    action.kind === l.kind &&
    action.from === square(l.from) &&
    action.to === square(l.to) &&
    (!l.component ||
      state.board[action.from]?.components.find(
        (c) => c.id === action.componentId,
      )?.kind === l.component) &&
    (!l.promotion || action.promotion === l.promotion)
  );
}

/** Keep the promotion chooser, while limiting board actions to the lesson. */
export function lessonOffers(index: number, state: State, action: Move) {
  const promotion = lessons[index].promotion;
  return lessonAccepts(
    index,
    state,
    promotion ? { ...action, promotion } : action,
  );
}
