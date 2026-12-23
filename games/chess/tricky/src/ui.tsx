import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Chess, type Square, type Move } from 'chess.js'
import { code, type Side, type State, type End } from './core.ts'
import { glyphs } from './glyphs.ts'
export const Language = createContext(false)
export const useT = () => {
  const en = useContext(Language)
  return (ru: string, eng: string) => (en ? eng : ru)
}
const paths = {
  back: 'M20 12H4m7-7-7 7 7 7',
  close: 'M5 5l14 14M5 19 19 5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  book: 'M12 6q-5-4-10-2v15q5-2 10 2 5-4 10-2V4q-5-2-10 2v15',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  first: 'M17 5l-7 7 7 7M5 5v14',
  last: 'M7 5l7 7-7 7M19 5v14',
  on: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  off: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m-6 0 6-6',
  settings:
    'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  flip: 'M3 10a9 9 0 0 1 15-5l3 3m0-6v6h-6M21 14a9 9 0 0 1-15 5l-3-3m0 6v-6h6',
  play: 'M7 4v16l12-8-12-8Z',
  pause: 'M8 5v14M16 5v14',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 .5 6M12 7v5l3 2',
  flag: 'M5 22V4c4-5 9 4 15-1v11c-6 5-11-4-15 1',
  users: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21a8 7 0 0 1 16 0M17 5q6 3 0 7m2 3q4 1 4 6',
  copy: 'M8 8h13v13H8zM15 5V2H2v13h3',
  check: 'M3 12l6 6L21 5',
  spark: 'M12 1Q13 11 23 12 13 13 12 23 11 13 1 12 11 11 12 1Z',
  link: 'M10 8l3-3a5 5 0 0 1 7 7l-4 4m-2 0-3 3a5 5 0 0 1-7-7l4-4M8 16l8-8',
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
  chart: 'M3 20h18M5 16v-6m7 6V3m7 13v-4',
}
export type Icon = keyof typeof paths
export function I({ n }: { n: Icon }) {
  return (
    <svg
      aria-hidden
      className="svg"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill={n === 'spark' || n === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[n]} />
    </svg>
  )
}
export function Tool({
  n,
  hint,
  act,
  disabled = false,
}: {
  n: Icon
  hint: string
  act: () => void
  disabled?: boolean
}) {
  return (
    <button className="tool" aria-label={hint} title={hint} disabled={disabled} onClick={act}>
      <I n={n} />
    </button>
  )
}
export function Popup({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null),
    t = useT()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="row">
          <h2>{title}</h2>
          <Tool n="close" hint={t('Закрыть', 'Close')} act={close} />
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function useSide() {
  const t = useT()
  return (s: Side) => (s === 'white' ? t('Белые', 'White') : t('Чёрные', 'Black'))
}
export function useEnd() {
  const t = useT()
  return (e: End) =>
    ({
      mate: t('Мат', 'Checkmate'),
      stalemate: t('Пат', 'Stalemate'),
      material: t('Не хватает фигур для мата', 'Insufficient material'),
      agreed: t('По соглашению', 'By agreement'),
      record: t('Партия из PGN', 'PGN game'),
      resign:
        e.winner === 'white' ? t('Чёрные сдались', 'Black resigned') : t('Белые сдались', 'White resigned'),
      five: t('Пять повторений', 'Fivefold repetition'),
      three: t('Три повторения', 'Threefold repetition'),
      fifty: t('Правило 50 ходов', '50-move rule'),
      seventy: t('Правило 75 ходов', '75-move rule'),
    })[e.reason]
}
export const pieceName = {
  p: ['пешка', 'pawn'],
  r: ['ладья', 'rook'],
  k: ['король', 'king'],
  n: ['конь', 'knight'],
  b: ['слон', 'bishop'],
  q: ['ферзь', 'queen'],
}
export function Piece({ id }: { id: string }) {
  return (
    <svg className="pc" aria-hidden viewBox="0 0 100 100">
      <use href={'#tc-' + id} />
    </svg>
  )
}
const bank = glyphs() + glyphs(true)
export function Definitions() {
  return (
    <svg aria-hidden style={{ position: 'absolute', width: 0, height: 0 }}>
      <defs dangerouslySetInnerHTML={{ __html: bank }} />
    </svg>
  )
}
export function num(m: Move) {
  return m.before.split(' ')[5] + (m.color === 'w' ? '.' : '…')
}
export function track(s: State) {
  return s.moves.at(-1)
}
type BoardProps = {
  fen: string
  last?: string
  bottom: Side
  action?: (u: string) => void
  invalid?: () => void
  focus?: Square[]
  badge?: string
  moveNote?: { label: string; icon: ReactNode }
}
export function Board({ fen, last, bottom, action, invalid, focus = [], badge, moveNote }: BoardProps) {
  const b = new Chess(fen),
    t = useT(),
    en = useContext(Language)
  const [selected, select] = useState<Square | null>(null),
    [promote, setPromote] = useState<Move[]>([]),
    [warning, warn] = useState('')
  const dragged = useRef(false)
  const holder = useRef<HTMLDivElement>(null)
  const drag = useRef<{ from: Square; x: number; y: number; started: boolean } | null>(null)
  const [ghost, mirror] = useState<{ id: string; x: number; y: number } | null>(null)
  const legal = action && selected ? b.moves({ square: selected, verbose: true }) : []
  const white = bottom === 'white',
    letters = white ? 'abcdefgh' : 'hgfedcba',
    digits = white ? '87654321' : '12345678'
  useEffect(() => {
    select(null)
    setPromote([])
    warn('')
    mirror(null)
    drag.current = null
  }, [fen, bottom, !!action])
  useEffect(() => {
    if (!warning) return
    const id = setTimeout(() => warn(''), 600)
    return () => clearTimeout(id)
  }, [warning])
  function tap(sq: Square, from = selected) {
    if (!action) return
    const p = b.get(sq)
    if (p?.color === b.turn()) {
      select(from === sq ? null : sq)
      return
    }
    const options = from ? b.moves({ square: from, verbose: true }).filter((m) => m.to === sq) : []
    if (options.length > 1) setPromote(options)
    else if (options.length) {
      select(null)
      action(code(options[0]))
    } else {
      warn(sq)
      invalid?.()
    }
  }
  return (
    <div className="boardWrap">
      <div
        className="board"
        ref={holder}
        aria-label={t('Шахматная доска', 'Chessboard')}
        onKeyDown={(e) => {
          if (e.key === 'Escape') select(null)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !action || !e.isPrimary || !(e.buttons & 1)) return
          if (!d.started && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return
          const p = b.get(d.from)
          if (!p) return
          if (!d.started) {
            d.started = true
            select(d.from)
          }
          const rect = holder.current!.getBoundingClientRect()
          mirror({ id: p.color + p.type, x: e.clientX - rect.x, y: e.clientY - rect.y })
        }}
        onPointerCancel={() => {
          drag.current = null
          mirror(null)
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary) return
          const d = drag.current
          drag.current = null
          mirror(null)
          if (!d?.started) return
          dragged.current = true
          const to = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest('button')
            ?.getAttribute('data-sq') as Square | null
          if (to && to !== d.from) tap(to, d.from)
        }}
      >
        {Array.from({ length: 64 }, (_, i) => {
          const f = i % 8,
            r = i >> 3,
            sq = (letters[f] + digits[r]) as Square,
            p = b.get(sq)
          const active = selected === sq && !!action,
            goal = legal.some((m) => m.to === sq),
            moving = last?.slice(2, 4) === sq,
            note = moving && p && !action ? moveNote : undefined
          const check = p?.type === 'k' && p.color === b.turn() && b.isCheck()
          const label = p
            ? sq +
              ' ' +
              (p.color === 'w' ? t('Белые', 'White') : t('Чёрные', 'Black')) +
              ' ' +
              pieceName[p.type][+en]
            : sq
          return (
            <button
              key={sq}
              data-sq={sq}
              className={[
                'sq',
                (f + r) % 2 ? 'dark' : 'light',
                active && 'selected',
                goal && (p ? 'ring' : 'dot'),
                (moving || last?.slice(0, 2) === sq) && 'last',
                check && 'check',
                warning === sq && 'warning',
                focus.includes(sq) && 'hint',
                p?.color === b.turn() && action && 'pick',
                ghost && active && 'ghosted',
              ]
                .filter(Boolean)
                .join(' ')}
              tabIndex={action ? 0 : -1}
              aria-disabled={!action}
              title={note?.label}
              aria-label={note ? label + ' · ' + note.label : label}
              aria-pressed={active}
              onPointerDown={(e) => {
                dragged.current = false
                if (action && e.button === 0 && e.isPrimary && p?.color === b.turn()) {
                  drag.current = { from: sq, x: e.clientX, y: e.clientY, started: false }
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
              }}
              onClick={(e) => {
                if (e.detail === 0 || !dragged.current) tap(sq)
                dragged.current = false
              }}
            >
              {f === 0 && <small className="rank">{digits[r]}</small>}
              {r === 7 && <small className="file">{letters[f]}</small>}
              {p && (
                <span
                  key={moving ? last + fen : 'still'}
                  className={moving ? 'arrive' : ''}
                  style={
                    moving
                      ? ({
                          transformOrigin: 'center',
                          '--dx': (last!.charCodeAt(0) - sq.charCodeAt(0)) * (white ? 100 : -100) + '%',
                          '--dy': (+sq[1] - Number(last![1])) * (white ? 100 : -100) + '%',
                        } as React.CSSProperties)
                      : undefined
                  }
                >
                  <Piece id={p.color + p.type} />
                </span>
              )}
              {note && <i className="moveNote">{note.icon}</i>}
            </button>
          )
        })}
        {ghost && (
          <div className="ghost" style={{ left: ghost.x, top: ghost.y }}>
            <Piece id={ghost.id} />
          </div>
        )}
      </div>
      {badge && <div className="badge">{badge}</div>}
      {!!promote.length && (
        <Popup title={t('Замените пешку', 'Promote your pawn')} close={() => setPromote([])}>
          <div className="promotion">
            {promote.map((m) => (
              <button
                key={m.promotion}
                aria-label={pieceName[m.promotion!][+en]}
                onClick={() => {
                  action?.(code(m))
                  setPromote([])
                }}
              >
                <Piece id={m.color + m.promotion} />
              </button>
            ))}
          </div>
        </Popup>
      )}
    </div>
  )
}
