import type { Side, Square } from "./types";
export const opposite = (s: Side): Side => (s === "white" ? "black" : "white");
export const file = (s: Square) => s.charCodeAt(0) - 97;
export const rank = (s: Square) => Number(s[1]) - 1;
export const squareAt = (x: number, y: number): Square | null =>
  x >= 0 && x < 8 && y >= 0 && y < 8
    ? `${String.fromCharCode(97 + x)}${y + 1}`
    : null;
export const offset = (s: Square, x: number, y: number) =>
  squareAt(file(s) + x, rank(s) + y);
export const validSquare = (s: unknown): s is Square =>
  typeof s === "string" && /^[a-h][1-8]$/.test(s);
export const ORTHO = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
export const DIAG = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
export const KING = [...ORTHO, ...DIAG];
export const KNIGHT = [
  [2, 1],
  [2, -1],
  [-2, 1],
  [-2, -1],
  [1, 2],
  [1, -2],
  [-1, 2],
  [-1, -2],
] as const;
export const direction = (s: Side) => (s === "white" ? 1 : -1);
