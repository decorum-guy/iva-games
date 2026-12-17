import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import type { Kind, Unit } from "../core";

export const roleName: Record<Kind, string> = {
  P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king",
};

export function PieceIcon({ unit, size = 48 }: { unit: Unit; size?: number }) {
  const role = unit.components.map(c => roleName[c.kind]).sort().join("-");
  const side = unit.color === "white" ? "w" : "b";
  return <img style={role === 'pawn' ? { scale: pawnScale('chimera', '2d') } : undefined} alt="" aria-hidden="true" draggable={false} width={size} height={size}
    className={"piece-icon " + unit.color} src={chessArtUrl('/assets/chimera/atelier/' + side + '-' + role + '.webp')}/>;
}
