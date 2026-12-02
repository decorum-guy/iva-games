export const RULES_VERSION = "wildcard-v1" as const;
export type Side = "white" | "black";
export type Square = string;
export type PieceType =
  | "pawn"
  | "knight"
  | "bishop"
  | "rook"
  | "queen"
  | "king";
export type Promotion = "queen" | "rook" | "bishop" | "knight";
export const PROMOTIONS: readonly Promotion[] = [
  "queen",
  "rook",
  "bishop",
  "knight",
];
export type CardType =
  | "quarantine"
  | "reverse"
  | "cryo"
  | "front"
  | "debt"
  | "tectonic"
  | "fate"
  | "mirror"
  | "duplicate"
  | "metamorphosis"
  | "royal_swap"
  | "jester_leap"
  | "phase"
  | "harpoon";
export const PREVIOUS_DECK = {
  quarantine: 6,
  reverse: 6,
  cryo: 4,
  front: 3,
  debt: 3,
  tectonic: 2,
  fate: 1,
  mirror: 2,
  duplicate: 2,
  metamorphosis: 2,
};
export const LEGACY_DECK = { quarantine: 6, reverse: 6, cryo: 4, front: 3, debt: 3, tectonic: 2, fate: 1 } as const;
export const DECK: Readonly<Record<CardType, number>> = {
  ...PREVIOUS_DECK,
  quarantine: 4, reverse: 4, cryo: 3, front: 2, mirror: 0, duplicate: 1,
  royal_swap: 2, jester_leap: 3, phase: 3, harpoon: 2,
};
export function deckForSize(total: number) {
  if (total === 25) return LEGACY_DECK;
  if (total === 31) return PREVIOUS_DECK;
  return DECK;
}
export interface Card {
  id: string;
  type: CardType;
}
export interface Piece {
  id: string;
  side: Side;
  type: PieceType;
  square: Square;
  pawnDoubleStepEligible: boolean;
  castleEligible: boolean;
}
export type PieceInput = Pick<Piece, "side" | "type" | "square"> &
  Partial<Piece>;
export interface Effect {
  id: string;
  kind: "freeze" | "debt" | "quarantine";
  pieceIds: string[];
  square?: Square;
  affected?: Side;
  expires: number;
}
export interface EnPassant {
  pawnId: string;
  target: Square;
  availableTo: Side;
}
export interface Outcome {
  winner: Side | null;
  reason:
    | "checkmate"
    | "thawMate"
    | "stalemate"
    | "bareKings"
    | "repetition"
    | "fiftyMoves"
    | "seventyFiveMoves"
    | "resignation"
    | "agreement";
}
/** Board before the last move and the public squares touched by that move. */
export interface PublicTurn {
  pieces: Piece[];
  effects: Effect[];
  squares: Square[];
  cardType?: CardType;
}
export interface GameState {
  lastTurn?: PublicTurn;
  rulesVersion: typeof RULES_VERSION;
  pieces: Piece[];
  side: Side;
  turnSerial: number;
  hands: Record<Side, Card[]>;
  decks: Record<Side, Card[]>;
  discards: Record<Side, Card[]>;
  /** Public chronological order of played card IDs. Missing in older saves. */
  playedCards?: string[];
  effects: Effect[];
  enPassant: EnPassant | null;
  quietPly: number;
  repetition: Record<string, number>;
  outcome: Outcome | null;
  drawOffer: Side | null;
  /** Last ordinary move, public knowledge; absent in saves from the original deck. */
  lastMove?: { side: Side; type: PieceType; from: Square; to: Square } | null;
}
export interface Move {
  pieceId: string;
  to: Square;
  promotion?: Promotion;
}
export interface MoveAction extends Move {
  type: "move";
}
export interface CardAction {
  type: "play";
  cardId: string;
  target?: Square;
  targetId?: string;
  secondId?: string;
  axis?: "file" | "rank";
  line?: number;
  direction?: -1 | 1;
  move?: Move;
  promotions?: Record<string, Promotion>;
}
export type Action = MoveAction | CardAction;
export type Command =
  | Action
  | { type: "resign" }
  | { type: "claimDraw"; reason: "repetition" | "fiftyMoves" }
  | { type: "offerDraw" }
  | { type: "acceptDraw" };
export interface GameEvent {
  type:
    | "move"
    | "capture"
    | "card"
    | "draw"
    | "overflow"
    | "promotion"
    | "thaw"
    | "outcome";
  side?: Side;
  pieceId?: string;
  from?: Square;
  to?: Square;
  cardType?: CardType;
  pieceType?: PieceType;
  outcome?: Outcome;
}
export interface Transition {
  state: GameState;
  events: GameEvent[];
}
export interface PlayerView {
  lastTurn?: PublicTurn;
  rulesVersion: typeof RULES_VERSION;
  pieces: Piece[];
  side: Side;
  turnSerial: number;
  effects: Effect[];
  enPassant: EnPassant | null;
  quietPly: number;
  outcome: Outcome | null;
  drawOffer: Side | null;
  lastMove?: GameState["lastMove"];
  viewer: Side | null;
  hand: Card[];
  handCounts: Record<Side, number>;
  deckCounts: Record<Side, number>;
  discards: Record<Side, Card[]>;
  playedCards?: string[];
  canClaimDraw: ("repetition" | "fiftyMoves")[];
  /** Only commands belonging to this viewer; never opponent choices. */
  legalActions: Action[];
}
export class RuleError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "WildcardRuleError";
  }
}
