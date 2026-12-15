import { Component, lazy, Suspense, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, KeyboardEvent, ReactNode } from 'react';
import { cyclesRemaining, fileOf, rankOf, squareAt } from '../core';
import type { GameEvent, GameState, Piece, Square } from '../core';
import type { Translate } from '../i18n/catalog';
import type { SceneFocus, SceneMark } from '../scene/types';
import type { RoyalCue } from '../scene/royalMotion';
import type { PromotionCue } from '../scene/promotionMotion';
import { FlatPromotion } from './FlatPromotion';
import { FlatMateDebris, FlatRoyal } from './FlatRoyal';
import { PieceIcon, StateMark } from './pieces';

const BoardScene = lazy(() => import('../scene/BoardScene'));

class SceneLoaderBoundary extends Component<{ onFailure: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export interface BoardProps {
  readonly t: Translate;
  readonly state: GameState;
  readonly marks: readonly SceneMark[];
  readonly events: readonly GameEvent[];
  readonly flipped: boolean;
  readonly flat: boolean;
  readonly reducedMotion: boolean;
  readonly followSystemMotion?: boolean;
  readonly low: boolean;
  readonly limitDensity?: boolean;
  readonly motionKey: string;
  readonly cameraResetKey?: string;
  readonly onSquare: (square: Square) => void;
  readonly onDragSquare: (from: Square, to: Square) => void;
  readonly onFailure: () => void;
  readonly onReady?: () => void;
  readonly onClear: () => void;
  readonly lesson?: boolean;
  readonly canMove: boolean;
  readonly overlay?: ReactNode;
  readonly focus?: SceneFocus;
  readonly royal?: RoyalCue;
  readonly defeatedKing?: string;
  readonly promotion?: PromotionCue;
  readonly promotionContact?: { readonly events: readonly GameEvent[]; readonly startedAt: number };
}

function ariaSquare(t: Translate, square: Square, piece?: Piece) {
  return piece ? t('game.cell', {
    square, side: t(`side.${piece.side}`), piece: t(`piece.${piece.type}`), state: t(`state.${piece.affliction}`),
  }) : square;
}

const keyboardMoves: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

export function Board(props: BoardProps) {
  const { t, state, marks, flipped, onSquare } = props;
  const [focus, setFocus] = useState('e2');
  const [showFocus, setShowFocus] = useState(false);
  const pointerFocus = useRef(false);
  const flatBoard = useRef<HTMLDivElement>(null);
  const pieces = useMemo(() => new Map(state.pieces.map(piece => [piece.square, piece])), [state.pieces]);
  const fallenKing = props.flat && state.pieces.find(piece => piece.id === props.defeatedKing);
  const scenePieces = useMemo(() => state.pieces.map(piece => ({
    id: piece.id, square: piece.square, side: piece.side, kind: piece.type, affliction: piece.affliction,
    countdown: cyclesRemaining(piece, state) ?? undefined,
    exposed: piece.shameArmedAt !== null, curePending: piece.cureArmedAt !== null,
    defeated: piece.id === props.defeatedKing,
  })), [state, props.defeatedKing]);
  const activeMarks: readonly SceneMark[] = props.royal || props.promotion ? marks.filter(mark => mark.kind === 'check')
    : showFocus ? [...marks, { square: focus, kind: 'focus', keyboard: props.lesson }] : marks;
  const lesson = activeMarks.filter(mark => mark.kind === 'lesson');
  const guide = lesson.length === 2 ? (() => {
    const point = (square: Square) => [flipped ? 7.5 - fileOf(square) : fileOf(square) + .5,
      flipped ? rankOf(square) + .5 : 7.5 - rankOf(square)];
    const [x, y] = point(lesson[0].square), [tx, ty] = point(lesson[1].square);
    const distance = Math.hypot(tx - x, ty - y);
    if (distance < .9) return null;
    const dx = (tx - x) / distance, dy = (ty - y) / distance;
    const end = [tx - dx * .28, ty - dy * .28];
    return { line: `M${x + dx * .43} ${y + dy * .43}L${end[0] - dx * .15} ${end[1] - dy * .15}`,
      arrow: `M${end[0]} ${end[1]}L${end[0] - dx * .27 - dy * .14} ${end[1] - dy * .27 + dx * .14}L${end[0] - dx * .27 + dy * .14} ${end[1] - dy * .27 - dx * .14}Z` };
  })() : null;
  const counterPiece = props.flat && props.focus?.subject === 'countdown' ? pieces.get(props.focus.square) : undefined;
  const counter = counterPiece ? cyclesRemaining(counterPiece, state) : null;
  const incoming = props.promotionContact?.events.find(event => event.type === 'move');
  const departing = props.promotionContact?.events.find(event => event.type === 'capture');
  const orientation = flipped ? -1 : 1;
  const phaseDelay = props.promotionContact ? Math.max(0, performance.now() - props.promotionContact.startedAt) : 0;
  const tween = incoming?.type === 'move' ? {
    '--pawn-x': `${(fileOf(incoming.from) - fileOf(incoming.to)) * 119 * orientation}%`,
    '--pawn-y': `${(rankOf(incoming.to) - rankOf(incoming.from)) * 119 * orientation}%`,
    '--pawn-delay': `-${phaseDelay}ms`,
  } as CSSProperties : undefined;

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    const movement = keyboardMoves[event.key];
    if (movement) {
      const sign = flipped ? -1 : 1;
      const square = squareAt(fileOf(focus) + sign * movement[0], rankOf(focus) + sign * movement[1]) ?? focus;
      setFocus(square);
      setShowFocus(true);
      event.preventDefault();
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      onSquare(focus);
      setShowFocus(true);
    } else if (event.key === 'Escape') {
      props.onClear();
    }
  }

  function hideFocus(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setShowFocus(false);
  }

  return <section className={`board-stage ${props.flat ? 'flat-stage' : 'marble-stage'}`}
    data-focus-square={props.focus?.square} data-focus-subject={props.focus?.subject}
    data-counter-docked={counter !== null ? true : undefined}
    tabIndex={0} aria-label={t('game.board')} aria-describedby="board-keys" data-keyboard={showFocus}
    onPointerDownCapture={() => { pointerFocus.current = true; setShowFocus(false); }}
    onKeyDown={handleKey} onFocus={event => {
      setShowFocus(!pointerFocus.current && event.target.matches(':focus-visible'));
      pointerFocus.current = false;
    }} onBlur={event => { pointerFocus.current = false; hideFocus(event); }}>
    <span id="board-keys" className="sr-only">{t('game.keyboard')}</span>
    {showFocus && <output className="sr-only" aria-live="polite">{ariaSquare(t, focus, pieces.get(focus))}</output>}
    {props.flat ? <div className="flat-board" ref={flatBoard} data-renderer="2d" data-flat-promotion={props.promotion?.kind}>
      {Array.from({ length: 64 }, (_, index) => {
        const column = index % 8;
        const row = index >> 3;
        const file = flipped ? 7 - column : column;
        const rank = flipped ? row : 7 - row;
        const square = squareAt(file, rank)!;
        const piece = pieces.get(square);
        const defeated = Boolean(piece && piece.id === props.defeatedKing);
        const kinds = activeMarks.filter(mark => mark.square === square).map(mark => mark.kind);
        const threatened = kinds.includes('check');
        const target = kinds.includes('friendly') ? 'game.allowedFriendly'
          : kinds.includes('capture') ? 'game.allowedCapture' : kinds.includes('move') ? 'game.allowed' : null;
        const label = ariaSquare(t, square, piece);
        return <button key={square} type="button" tabIndex={-1} data-square={square}
          aria-label={target ? `${label}, ${t(target)}` : threatened ? `${label}, ${t('game.check')}` : label}
          className={`cell ${(file + rank) % 2 === 0 ? 'dark' : 'light'} ${kinds.map(kind => `mark-${kind}`).join(' ')}`}
          data-teaching-focus={props.focus?.square === square ? props.focus.subject : undefined}
          data-royal-king={props.royal?.square === square ? true : undefined}
          data-mated={defeated || undefined}
          data-promotion-piece={props.promotion?.square === square ? true : undefined}
          data-pawn-arriving={!props.reducedMotion && incoming?.type === 'move' && incoming.to === square ? true : undefined}
          style={defeated ? { '--mate-lean': column < 4 ? '86deg' : '-86deg' } as CSSProperties
            : incoming?.type === 'move' && incoming.to === square ? tween : undefined}
          draggable={props.canMove && piece?.side === state.side} onDragStart={event => event.dataTransfer.setData('text/plain', square)}
          onDragOver={event => event.preventDefault()} onDrop={event => {
            event.preventDefault();
            if (props.canMove) props.onDragSquare(event.dataTransfer.getData('text/plain'), square);
          }}
          onClick={() => { setFocus(square); onSquare(square); }}>
          {column === 0 && <span className="rank" aria-hidden="true">{rank + 1}</span>}
          {row === 7 && <span className="file" aria-hidden="true">{square[0]}</span>}
          {piece && <>
            <PieceIcon type={piece.type} side={piece.side} className={piece.affliction} threatened={threatened} />
            {piece.affliction !== 'neutral' && !(counter !== null && piece.id === counterPiece?.id) && <span className="cell-state"><StateMark state={piece.affliction} />
              {piece.affliction === 'devastated' && cyclesRemaining(piece, state)}</span>}
          </>}
        </button>;
      })}
      {guide && <svg className="flat-lesson-guide" viewBox="0 0 8 8" aria-hidden="true">
        <path d={guide.line} className="guide-outline" /><path d={guide.line} className="guide-line" />
        <path d={guide.arrow} className="guide-arrow" />
      </svg>}
      {!props.reducedMotion && departing?.type === 'capture' && <div className="flat-promotion-capture" aria-hidden="true"
        style={{ left: (flipped ? 7 - fileOf(departing.victim.square) : fileOf(departing.victim.square)) * 12.5 + '%',
          top: (flipped ? rankOf(departing.victim.square) : 7 - rankOf(departing.victim.square)) * 12.5 + '%',
          animationDelay: `-${phaseDelay}ms` }}>
        <PieceIcon type={departing.victim.type} side={departing.victim.side} />
      </div>}
      {props.promotion && <FlatPromotion cue={props.promotion} flipped={flipped} reduced={props.reducedMotion} board={flatBoard} />}
      {props.royal && <FlatRoyal cue={props.royal} flipped={flipped} board={flatBoard} />}
      {fallenKing && <FlatMateDebris piece={fallenKing} pieces={state.pieces} flipped={flipped} reduced={props.reducedMotion}
        cue={props.royal?.kind === 'mate' ? props.royal : undefined} />}
    </div> : <SceneLoaderBoundary onFailure={props.onFailure}><Suspense fallback={<div className="scene-loading" role="status">{t('settings.loadingScene')}</div>}>
      <BoardScene pieces={scenePieces} marks={activeMarks} events={props.events} flipped={flipped}
        quality={props.low ? 'low' : 'high'} limitDensity={props.limitDensity} reducedMotion={props.reducedMotion}
        followSystemMotion={props.followSystemMotion} onReady={props.onReady}
        motionKey={props.motionKey} cameraResetKey={props.cameraResetKey} loadingLabel={t('settings.loadingScene')} onFailure={props.onFailure}
        focus={props.focus} royal={props.royal} promotion={props.promotion}
        onSquare={square => { setFocus(square); onSquare(square); }} onDragSquare={props.canMove ? props.onDragSquare : undefined} />
    </Suspense></SceneLoaderBoundary>}
    {counter !== null && <div className="flat-counter" data-testid="flat-counter" aria-hidden="true">
      <StateMark state="devastated" /><strong>{counter}</strong><span>{counterPiece?.square}</span>
    </div>}
    {props.overlay}
  </section>;
}
