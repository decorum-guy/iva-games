import { useSquareKeys } from '@iva-games/chess-guide/lesson'
import { network, pieceAt, squareName } from '../core'
import type { GameState } from '../core'
import { visibleEdges } from './networkView'
import { PieceIcon, pieceNames } from './PieceIcon'
import { markerImage, markerKind } from './markers'
import type { Guidance } from './markers'
export interface BoardProps {
  state: GameState
  checkedSquare?: number
  selected: number | null
  targets: number[]
  onSquare: (n: number) => void
  flipped: boolean
  showNetwork: boolean
  lang: 'ru' | 'en'
  reducedMotion: boolean
  guidance?: Guidance
}
export function Board2D({
  state,
  selected,
  targets,
  onSquare,
  flipped,
  showNetwork,
  lang,
  guidance,
  checkedSquare,
}: BoardProps) {
  const squareKeys = useSquareKeys(flipped)
  const say = (ru: string, en: string) => lang === 'ru' ? ru : en
  const white = network(state, 'white'),
    black = network(state, 'black'),
    all = [...white.connected, ...black.connected]
  const cells = Array.from({ length: 64 }, (_, i) =>
    flipped ? 7 - (i % 8) + Math.floor(i / 8) * 8 : (i % 8) + (7 - Math.floor(i / 8)) * 8,
  )
  const pos = (n: number) => ({
    x: (flipped ? 7 - (n % 8) : n % 8) * 12.5 + 6.25,
    y: (flipped ? Math.floor(n / 8) : 7 - Math.floor(n / 8)) * 12.5 + 6.25,
  })
  const last = state.history.at(-1)?.move
  const p = selected === null ? undefined : pieceAt(state, selected)
  const edges = p ? visibleEdges(state, p, p.color === 'white' ? white : black) : []
  return (
    <div
      className="board2d"
      role="group"
      aria-label={lang === 'ru' ? 'Шахматная доска' : 'Chess board'}
    >
      {cells.map((n) => {
        const piece = pieceAt(state, n),
          active = piece && all.includes(piece.id),
          marker = markerKind(n, selected, targets, !!piece, guidance)
        return (
          <button
            key={n}
            data-square={squareName(n)}
            data-check={n === checkedSquare || undefined}
            aria-label={[
              squareName(n),
              piece && (piece.color === 'white' ? say('Белые', 'White') : say('Чёрные', 'Black')),
              piece && pieceNames[lang][piece.kind],
              piece && (active ? say('на связи', 'connected') : say('без связи', 'disconnected')),
              n === checkedSquare && say('шах', 'in check'),
              marker === 'source' && say('начало хода', 'lesson source'),
              marker === 'destination' && say('цель урока', 'lesson target'),
              marker === 'move' && say('доступный ход', 'available move'),
              marker === 'capture' && say('доступное взятие', 'available capture'),
            ].filter(Boolean).join(', ')}
            aria-pressed={selected === n}
            onClick={() => onSquare(n)}
            {...squareKeys(squareName(n))}
            className={`cell ${((n % 8) + Math.floor(n / 8)) % 2 ? 'light' : 'dark'} ${selected === n ? 'selected' : ''} ${targets.includes(n) ? 'target' : ''} ${last?.from === n || last?.to === n ? 'last' : ''}`}
          >
            {piece && <PieceIcon kind={piece.kind} color={piece.color} connected={active} />}
            {marker && (
              <img className="square-marker" src={markerImage(marker)} alt="" aria-hidden="true" />
            )}
            {n % 8 === (flipped ? 7 : 0) && (
              <span className="rank-label">{Math.floor(n / 8) + 1}</span>
            )}
            {Math.floor(n / 8) === (flipped ? 7 : 0) && (
              <span className="file-label">{squareName(n)[0]}</span>
            )}
          </button>
        )
      })}
      {showNetwork && p && (
        <svg className="network-map" viewBox="0 0 100 100" aria-hidden="true">
          {edges.map(([a, b]) => {
            const p1 = state.pieces.find((p) => p.id === a)!,
              p2 = state.pieces.find((p) => p.id === b)!,
              u = pos(p1.square),
              v = pos(p2.square)
            return (
              <line
                key={a + b}
                x1={u.x}
                y1={u.y}
                x2={v.x}
                y2={v.y}
                className={all.includes(a) ? 'linked' : 'island'}
              />
            )
          })}
        </svg>
      )}
    </div>
  )
}
