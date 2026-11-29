import type { PieceType } from "../core";
const tops: Record<PieceType, string> = {
  pawn: "M25 22a7 7 0 1 0 14 0a7 7 0 1 0-14 0M26 29h12l-3 14H29z",
  rook: "M20 16h6v7h4v-7h5v7h4v-7h6v15H20zM24 31h17l-3 12H27z",
  bishop: "M32 9C17 23 21 31 32 32C43 31 47 23 32 9zM28 32h8l3 11H25z",
  knight: "M22 43l3-15-7-1 4-9 9-3 3-7 9 11 2 24zM23 24h8",
  queen: "M19 17l7 9 6-15 6 15 7-9-4 17H23zM25 34h14l-3 9h-8z",
  king: "M29 9h6v6h6v6h-6v8h-6v-8h-6v-6h6zM23 30h18l-5 13h-8z",
};
export function PieceIcon({
  type,
  side,
  className = "",
}: {
  type: PieceType;
  side: "white" | "black";
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g
        fill={side === "white" ? "#f6e9cb" : "#783447"}
        stroke={side === "white" ? "#584731" : "#ead3a1"}
        strokeWidth="1.8"
        strokeLinejoin="round"
      >
        <path d={tops[type]} />
        <path d="M24 43h16l3 6H21zM19 49h26l2 7H17z" />
        <path d="M22 46h20M20 52h24" fill="none" stroke="#bb9254" />
        {type === "knight" && <circle cx="33" cy="23" r="1.5" fill="#c6a566" />}
        {type === "bishop" && (
          <path d="m32 13 7 10" fill="none" stroke="#c69c62" strokeWidth="3" />
        )}
      </g>
    </svg>
  );
}
