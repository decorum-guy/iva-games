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
    <svg
      className={"piece-icon " + side + (small ? " small" : "")}
      viewBox="0 0 64 80"
      aria-hidden="true"
    >
      <ellipse className="piece-shadow" cx="32" cy="72" rx="23" ry="5" />
      <path d="M14 66 Q13 61 19 58 L24 42 H40 L45 58 Q51 61 50 66 L50 69 Q32 75 14 69Z" />
      <path
        className="piece-trim"
        d="M17 64 Q32 70 47 64 M23 54 Q32 58 41 54"
      />
      {type === "P" ? (
        <>
          <circle cx="32" cy="29" r="12" />
          <path className="piece-trim" d="M26 28H38M32 22V34" />
        </>
      ) : type === "N" ? (
        <>
          <path d="M22 45 L19 35 L23 18 L30 10 L34 17 L42 21 L49 33 L40 38 L34 32 L32 47Z" />
          <path className="piece-trim" d="M23 20L31 24L28 37M36 25H38" />
        </>
      ) : type === "B" ? (
        <>
          <path d="M32 9 Q11 27 24 40 L40 40 Q53 27 32 9Z" />
          <path className="piece-trim" d="M35 17L28 31" />
        </>
      ) : type === "R" ? (
        <>
          <path d="M19 17H27V25H29V17H35V25H37V17H45V37L40 43H24L19 37Z" />
          <path className="piece-trim" d="M22 34H42" />
        </>
      ) : type === "Q" ? (
        <>
          <path d="M20 43L14 19L25 27L32 12L39 27L50 19L44 43Z" />
          <circle cx="14" cy="17" r="3" />
          <circle cx="32" cy="10" r="3" />
          <circle cx="50" cy="17" r="3" />
          <path className="piece-trim" d="M23 35H41" />
        </>
      ) : (
        <>
          <path d="M22 42L19 24L27 19H37L45 24L42 42Z" />
          <path d="M28 20V7H36V20M24 10H40V16H24Z" />
          <path className="piece-trim" d="M23 31H41" />
        </>
      )}
    </svg>
  );
}
