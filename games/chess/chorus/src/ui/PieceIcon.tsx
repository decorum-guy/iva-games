import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import type { PieceType, Side } from "../core";
export function PieceIcon({
  type,
  side = "white",
  small = false,
}: {
  type: PieceType;
  side?: Side;
  small?: boolean;
}) {
  return (
    <img
      style={type === 'P' ? { scale: pawnScale('chorus', '2d') } : undefined}
      className={"piece-icon " + side + (small ? " small" : "")}
      src={chessArtUrl("/assets/chorus/portraits/" + (side === "white" ? "w-" : "b-") + type + ".webp")}
      alt=""
      draggable={false}
    />
  );
}
