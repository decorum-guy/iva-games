import { useState } from "react";
import { inCheck, opposite } from "../core";
import type { GameState, PlayerView, PublicTurn } from "../core";
import { Board2D } from "./Board2D";
import { CARD_TEXT, PIECES, effectDeadline, sideName, tr } from "./text";
import type { Language } from "./text";

type Position = Pick<PlayerView, "lastTurn" | "lastMove" | "pieces" | "effects" | "side" | "turnSerial">;

// Saves predating the turn summary can still contain the previous position for undo.
export function recoverSavedTurn(view: PlayerView, previous: GameState): PublicTurn | undefined {
  if (previous.turnSerial + 1 !== view.turnSerial || previous.side === view.side) return;
  const playedId = view.playedCards?.at(-1);
  const card = playedId && playedId !== previous.playedCards?.at(-1)
    ? view.discards[previous.side].find(c => c.id === playedId) : undefined;
  const squares = new Set<string>();
  for (const effect of view.effects.filter(e => e.id === playedId && card)) {
    if (effect.square) squares.add(effect.square);
    for (const p of view.pieces) if (effect.pieceIds.includes(p.id)) squares.add(p.square);
  }
  for (const p of previous.pieces) {
    const after = view.pieces.find(item => item.id === p.id);
    if (!after || after.square !== p.square || after.type !== p.type) squares.add(p.square);
    if (after && after.square !== p.square) squares.add(after.square);
  }
  for (const p of view.pieces) if (!previous.pieces.some(old => old.id === p.id)) squares.add(p.square);
  return squares.size ? { pieces: previous.pieces, effects: previous.effects, squares: [...squares], cardType: card?.type } : undefined;
}

export function describeTurn(view: Position, lang: Language) {
  const turn = view.lastTurn;
  if (!turn) return view.lastMove ? [`${PIECES[lang][view.lastMove.type]} ${view.lastMove.from} → ${view.lastMove.to}`] : [];
  const t = (ru: string, en: string) => tr(lang, ru, en);
  const changes: string[] = [];
  if (turn.cardType) {
    const squares = turn.squares.join(", ");
    switch (turn.cardType) {
      case "cryo":
      case "front": {
        const piece = turn.squares.length === 1 && view.pieces.find(p => p.square === turn.squares[0]);
        changes.push(t("Заморозка", "Frozen") + " · " + (piece ? PIECES[lang][piece.type] + " " : "") + squares);
        break;
      }
      case "debt":
        changes.push(t("Метка долга", "Blood mark") + " · " + squares);
        break;
      case "quarantine":
        changes.push(t("Закрытая клетка", "Barred square") + " · " + turn.squares[0]);
        break;
      case "duplicate": {
        const copy = view.pieces.find(p => !turn.pieces.some(old => old.id === p.id));
        if (copy) changes.push(t("Копия", "Copy") + ` · ${PIECES[lang][copy.type]} ${copy.square}`);
        break;
      }
    }
  }
  for (const before of turn.pieces) {
    const after = view.pieces.find(p => p.id === before.id);
    if (!after) continue;
    if (before.square !== after.square) changes.push(`${PIECES[lang][before.type]} ${before.square} → ${after.square}`);
    if (before.type !== after.type) changes.push(`${after.square} · ${PIECES[lang][before.type]} → ${PIECES[lang][after.type]}`);
  }
  // With blood debt both the captor and the victim may disappear on the same move.
  for (const before of turn.pieces.filter(p => !view.pieces.some(after => after.id === p.id))) {
    changes.push(t("Снято", "Removed") + ` · ${PIECES[lang][before.type]} ${before.square}`);
  }
  const newEffect = view.effects.find(effect => !turn.effects.some(before => before.id === effect.id));
  if (newEffect) changes.push(effectDeadline(lang, newEffect.expires, view.turnSerial));
  return changes;
}

export function checkedKing(view: Pick<PlayerView, "pieces" | "effects" | "side">) {
  return inCheck(view, view.side) ? view.pieces.find(p => p.side === view.side && p.type === "king")?.square : undefined;
}

export function TurnReview({ position, lang, flipped }: { position: Position; lang: Language; flipped: boolean }) {
  // A new room poll must not replace the position while someone is inspecting the move.
  const [snapshot] = useState(position);
  const [before, setBefore] = useState(true);
  const turn = snapshot.lastTurn;
  if (!turn) return null;
  const t = (ru: string, en: string) => tr(lang, ru, en);
  const board = before ? { pieces: turn.pieces, effects: turn.effects, side: opposite(snapshot.side) } : snapshot;
  return (
    <div className="turn-review">
      <strong>{sideName(lang, opposite(snapshot.side))} · {turn.cardType ? CARD_TEXT[turn.cardType][lang][0] : t("Ход", "Move")}</strong>
      <p>{describeTurn(snapshot, lang).join(" · ")}</p>
      <div className="segmented">
        <button aria-pressed={before} className={before ? "active" : ""} onClick={() => setBefore(true)}>{t("До хода", "Before")}</button>
        <button aria-pressed={!before} className={!before ? "active" : ""} onClick={() => setBefore(false)}>{t("После хода", "After")}</button>
      </div>
      <Board2D view={board} lang={lang} flipped={flipped} selected={null} lastSquares={turn.squares}
        cardPlayed={!!turn.cardType} checkedSquare={checkedKing(board)} targets={[]} onSquare={() => {}} disabled />
    </div>
  );
}
