import { chessArtUrl } from '@iva-games/chess-table/art-url'
import { lazy, Suspense, useState } from 'react'
import type { BoardProps } from './Board3D'
import { file, name, rank } from '../core/position.ts'
const Three = lazy(() => import('./Board3D'))
export const pieceNames = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
const namesRu = ['', 'пешка', 'конь', 'слон', 'ладья', 'ферзь', 'король']
export function pieceLabel(v: number, ru: boolean) {
  return v
    ? ru
      ? (v > 0 ? 'Белые' : 'Чёрные') + ' · ' + namesRu[Math.abs(v)]
      : (v > 0 ? 'White ' : 'Black ') + pieceNames[Math.abs(v)]
    : ru
      ? 'пусто'
      : 'empty'
}
export function imageUrl(v: number) {
  return chessArtUrl('/assets/echo/sculpted-v1/' + (v > 0 ? 'w' : 'b') + '-' + pieceNames[Math.abs(v)] + '.webp')
}
type Props = Omit<BoardProps, 'focus'> & { ru: boolean; three: boolean }
export default function Board(p: Props) {
  const [focus, setFocus] = useState<number | null>(null),
    order = Array.from({ length: 64 }, (_, i) => (p.flipped ? i ^ 7 : i ^ 56))
  function label(n: number) {
    return [
      name(n), pieceLabel(p.board[n], p.ru),
      p.selected === n && (p.ru ? 'выбрано' : 'selected'),
      p.hint === n && (p.ru ? 'подсказка' : 'hint'),
      p.check === n && (p.ru ? 'шах' : 'in check'),
      p.targets.includes(n) && (p.ru ? 'цель' : 'destination'),
    ].filter(Boolean).join(', ')
  }
  function key(e: React.KeyboardEvent) {
    const at = focus ?? (p.flipped ? 63 : 0),
      dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'),
      dy = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown'),
      dir = p.flipped ? -1 : 1
    if (dx || dy) {
      e.preventDefault()
      const x = Math.max(0, Math.min(7, file(at) + dx * dir)),
        y = Math.max(0, Math.min(7, rank(at) + dy * dir))
      setFocus(y * 8 + x)
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onPick(at)
    }
  }
  return (
    <div
      className={'board-stage ' + (p.three ? 'three' : 'flat') + ' ' + (p.mode === 'echo' ? 'rewind' : '')}
      aria-label={p.ru ? 'Шахматная доска' : 'Chessboard'}
      role="group"
      tabIndex={0}
      onKeyDown={key}
      onPointerDownCapture={p.lesson ? () => setFocus(null) : undefined}
      onFocus={event => {
        if (event.target === event.currentTarget && event.currentTarget.matches(':focus-visible')) {
          setFocus(p.flipped ? 63 : 0)
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocus(null)
      }}
    >
      {p.three && (
        <Suspense fallback={null}>
          <Three {...p} focus={focus} />
        </Suspense>
      )}
      <div className="flat-frame">
        <div className="files">
          {order.slice(0, 8).map((n) => (
            <span key={n}>{name(n)[0]}</span>
          ))}
        </div>
        <div className="ranks">
          {order
            .filter((_, i) => i % 8 === 0)
            .map((n) => (
              <span key={n}>{rank(n) + 1}</span>
            ))}
        </div>
        <div className="flat-grid">
          {order.map((n) => (
            <button
              type="button"
              key={n}
              tabIndex={-1}
              data-square={name(n)}
              aria-label={label(n)}
              className={[
                'sq',
                (file(n) + rank(n)) % 2 ? 'light' : 'dark',
                p.selected === n ? 'selected' : '',
                p.trail.includes(n) ? 'trail' : '',
                p.check === n ? 'check' : '',
                focus === n ? 'focused' : '',
              ].join(' ')}
              onClick={(event) => {
                p.onPick(n)
                if (p.three) {
                  setFocus(n)
                  event.currentTarget.closest<HTMLElement>('.board-stage')?.focus({ preventScroll: true })
                }
              }}
            >
              {p.hint === n && <i className="lesson-hint" />}
              {p.board[n] !== 0 && <img src={imageUrl(p.board[n])} alt="" draggable="false" />}
              {p.targets.includes(n) && <i className={p.board[n] ? 'capture' : 'target'} />}
            </button>
          ))}
        </div>
      </div>
      {focus !== null && (
        <span className="sr" aria-live="polite">
          {label(focus)}
        </span>
      )}
    </div>
  )
}
