export type Color = "white" | "black";
export type Kind = "P" | "N" | "B" | "R" | "Q" | "K";
export type Promotion = "Q" | "R" | "B" | "N";
export interface Component {
  id: string;
  kind: Kind;
  moved: boolean;
  origin: number;
}
export interface Unit {
  color: Color;
  components: Component[];
}
export interface EnPassant {
  target: number;
  victim: number;
  id: string;
}
export interface Move {
  kind: "move" | "fuse" | "split";
  from: number;
  to: number;
  componentId?: string;
  promotion?: Promotion;
}
export type Action =
  | Move
  | { kind: "claim-draw" }
  | { kind: "resign" }
  | { kind: "offer-draw" }
  | { kind: "accept-draw" };
export interface Result {
  winner: Color | null;
  reason:
    | "checkmate"
    | "stalemate"
    | "kings"
    | "repetition"
    | "quiet"
    | "resignation"
    | "agreement";
}
export interface RecordEntry {
  ply: number;
  action: Action;
  notation: string;
  captured: Kind[];
}
export interface State {
  version: "chimera@1";
  turn: Color;
  board: (Unit | null)[];
  ply: number;
  quietPly: number;
  enPassant: EnPassant | null;
  drawOffer: Color | null;
  repetitions: Record<string, number>;
  history: RecordEntry[];
  result: Result | null;
}
export const opposite = (color: Color): Color =>
  color === "white" ? "black" : "white";
export const file = (square: number) => square % 8;
export const rank = (square: number) => Math.floor(square / 8);
export const squareName = (square: number) =>
  "abcdefgh"[file(square)] + (rank(square) + 1);
export const square = (name: string) =>
  "abcdefgh".indexOf(name[0]) + (Number(name[1]) - 1) * 8;
export const isHybrid = (unit: Unit) => unit.components.length === 2;
export const unitName = (unit: Unit) =>
  unit.components
    .map((c) => c.kind)
    .sort()
    .join("+");
