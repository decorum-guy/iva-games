import type { Kind, Unit } from "../core";
const paths: Record<Kind, string> = {
  P: "M20 25c-8-3-8-15 0-18 10-4 17 8 10 15l-3 3 4 18H16z M12 45h23v6H12z",
  R: "M11 8h8v7h5V8h7v7h5V8h7v15l-6 5 2 16H15l2-16-6-5z M11 46h32v6H11z",
  B: "M27 4c-9 9-15 16-8 25l-5 15h25l-5-15c5-7 4-11-1-17l-6 10-3-3 6-10z M11 46h32v6H11z",
  N: "M13 44l3-13 11-13-6 2-6 10-7-3 4-13 10-5 1-6 6 7c12 3 17 15 12 34z M10 46h34v6H10z",
  Q: "M9 15l10 8 8-13 8 13 10-8-6 22H15z M15 39h24v5H15z M10 46h34v6H10z",
  K: "M24 3h6v7h7v6h-7v7h-6v-7h-7v-6h7z M14 26h26l-4 18H18z M10 46h34v6H10z",
};
export function PieceIcon({ unit, size = 48 }: { unit: Unit; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      aria-hidden="true"
      className={"piece-icon " + unit.color}
    >
      {unit.components.length === 2 ? (
        <>
          <path className="hybrid-base" d="M5 53h50v4H5z M12 48Q30 36 48 48" />
          <g transform="translate(-2 8) scale(.69)">
            <path d={paths[unit.components[0].kind]} />
          </g>
          <g transform="translate(24 8) scale(.69)">
            <path d={paths[unit.components[1].kind]} />
          </g>
          <path className="binding" d="M23 41h14v6H23z" />
        </>
      ) : (
        <g transform="translate(3 1)">
          <path d={paths[unit.components[0].kind]} />
        </g>
      )}
    </svg>
  );
}
