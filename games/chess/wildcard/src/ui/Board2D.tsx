import type { PlayerView, Square } from "../core";
import { frozen, marked, pieceAt, squareAt } from "../core";
import type { Language } from "./text";
import { PIECES, sideName, tr } from "./text";
import { PieceIcon } from "./PieceIcon";
export interface BoardProps {
  view: Pick<PlayerView, "pieces" | "effects">;
  lang: Language;
  selected: string | null;
  targets: Square[];
  targetMode?: "move" | "card";
  chosenSquares?: Square[];
  onSquare: (square: Square) => void;
  flipped: boolean;
  lastSquares: Square[];
  cardPlayed?: boolean;
  checkedSquare?: Square;
  disabled?: boolean;
}
export function Board2D({
  view,
  lang,
  selected,
  targets,
  targetMode = "move",
  chosenSquares = [],
  onSquare,
  flipped,
  lastSquares,
  cardPlayed,
  checkedSquare,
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
          blood = p && marked(view, p.id),
          checked = square === checkedSquare,
          cardEffect = !!cardPlayed && lastSquares.includes(square),
          target = targets.includes(square),
          chosen = selected === p?.id || chosenSquares.includes(square);
        return (
          <button
            key={square}
            role="gridcell"
            data-square={square}
            aria-label={`${square}${p ? " " + sideName(lang, p.side) + " " + PIECES[lang][p.type] : ""}${checked ? tr(lang, ", шах", ", in check") : ""}${cardEffect ? tr(lang, ", действие карты", ", card effect") : ""}${ice ? tr(lang, ", заморожена", ", frozen") : ""}${blood ? tr(lang, ", долг крови", ", blood debt") : ""}${target ? (targetMode === "card" ? tr(lang, ", цель карты", ", card target") : p ? tr(lang, ", доступное взятие", ", available capture") : tr(lang, ", доступный ход", ", available move")) : ""}`}
            aria-selected={chosen}
            disabled={disabled}
            className={`${(x + y) % 2 ? "light" : "dark"}${chosen ? " chosen" : ""}${target ? " target" : ""}${targetMode === "card" ? " card-target" : ""}${p ? " occupied" : ""}${lastSquares.includes(square) ? " last" : ""}${checked ? " in-check" : ""}${cardEffect ? " card-effect" : ""}${ice ? " ice" : ""}${blood ? " blood" : ""}`}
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
            {checked && <b className="check-mark" aria-hidden="true">!</b>}
            {p && <PieceIcon type={p.type} side={p.side} ice={ice} blood={blood} />}
            <span className="coordinate">{square}</span>
            {(ice || blood) && <span className="wc-piece-effects" aria-hidden="true">
              {ice && <b className="wc-frost-mark">❄</b>}
              {blood && <b className="wc-debt-mark">♠</b>}
            </span>}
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
