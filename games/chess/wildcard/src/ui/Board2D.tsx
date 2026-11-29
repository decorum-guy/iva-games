import type { PlayerView, Square } from "../core";
import { frozen, marked, pieceAt, squareAt } from "../core";
import type { Language } from "./text";
import { PIECES, sideName, tr } from "./text";
import { PieceIcon } from "./PieceIcon";
export interface BoardProps {
  view: PlayerView;
  lang: Language;
  selected: string | null;
  targets: Square[];
  onSquare: (square: Square) => void;
  flipped: boolean;
  lastSquares: Square[];
  disabled?: boolean;
}
export function Board2D({
  view,
  lang,
  selected,
  targets,
  onSquare,
  flipped,
  lastSquares,
  disabled,
}: BoardProps) {
  return (
    <div
      className="wc-board-2d"
      role="grid"
      aria-label={tr(lang, "Шахматная доска", "Chessboard")}
    >
      {Array.from({ length: 64 }, (_, i) => {
        const x = flipped ? 7 - (i % 8) : i % 8,
          y = flipped ? Math.floor(i / 8) : 7 - Math.floor(i / 8),
          square = squareAt(x, y)!,
          p = pieceAt(view, square),
          effects = view.effects.filter((e) => e.square === square),
          ice = p && frozen(view, p.id),
          blood = p && marked(view, p.id);
        return (
          <button
            key={square}
            role="gridcell"
            data-square={square}
            aria-label={`${square}${p ? " " + sideName(lang, p.side) + " " + PIECES[lang][p.type] : ""}${ice ? tr(lang, " заморожена", " frozen") : ""}`}
            aria-selected={selected === p?.id}
            disabled={disabled}
            className={`${(x + y) % 2 ? "light" : "dark"}${selected === p?.id ? " chosen" : ""}${targets.includes(square) ? " target" : ""}${lastSquares.includes(square) ? " last" : ""}${ice ? " ice" : ""}${blood ? " blood" : ""}`}
            onClick={() => onSquare(square)}
            onKeyDown={(event) => {
              const offsets: Record<string, number> = {
                ArrowLeft: -1,
                ArrowRight: 1,
                ArrowUp: -8,
                ArrowDown: 8,
              };
              if (event.key in offsets) {
                event.preventDefault();
                const cells =
                  event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(
                    "button",
                  );
                cells[(i + offsets[event.key] + 64) % 64]?.focus();
              }
            }}
          >
            {p && <PieceIcon type={p.type} side={p.side} />}
            <span className="coordinate">{square}</span>
            {ice && <b className="effect-glyph">❄</b>}
            {blood && <b className="effect-glyph">♠</b>}
            {effects.length > 0 && (
              <span
                className="quarantine-mark"
                title={tr(lang, "Запрет приземления", "Landing barred")}
              >
                ◇
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
