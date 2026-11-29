export type Side = "white" | "black";
export type PieceType = "P" | "N" | "B" | "R" | "Q" | "K";
export type Promotion = "Q" | "R" | "B" | "N";
export interface Piece {
  id: string;
  side: Side;
  type: PieceType;
  square: number;
  moved: boolean;
  origin: number;
}
export interface EpOffer {
  victim: string;
  square: number;
  target: number;
}
export type PawnOrder =
  "QUIET_1" | "QUIET_2" | "CAPTURE_LEFT" | "CAPTURE_RIGHT";
export type Order =
  | {
      kind: "order";
      piece: Exclude<PieceType, "K" | "P">;
      dx: number;
      dy: number;
    }
  | {
      kind: "order";
      piece: "P";
      order: PawnOrder;
      promotions?: Record<string, Promotion>;
    };
export type PlayAction =
  | Order
  | { kind: "king"; to: number }
  | { kind: "castle"; wing: "king" | "queen" };
export type Action =
  | PlayAction
  | { kind: "claim-draw" }
  | { kind: "resign" }
  | { kind: "offer-draw" }
  | { kind: "accept-draw" };
export interface Movement {
  id: string;
  from: number;
  to: number;
  captured?: string;
  promotion?: Promotion;
}
export interface TurnRecord {
  ply: number;
  side: Side;
  action: Action;
  moves: Movement[];
  captures: Piece[];
  check: boolean;
}
export type ResultReason =
  | "checkmate"
  | "stalemate"
  | "bare-kings"
  | "repetition"
  | "quiet"
  | "resignation"
  | "agreement";
export interface State {
  gameId: "chorus";
  rulesVersion: "chorus-v1";
  turn: Side;
  ply: number;
  pieces: Piece[];
  epOffers: EpOffer[];
  quietPly: number;
  repetition: Record<string, number>;
  result: { winner: Side | null; reason: ResultReason } | null;
  drawOffer: Side | null;
  history: TurnRecord[];
}
