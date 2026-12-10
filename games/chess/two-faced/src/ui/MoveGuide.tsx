import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Ref } from 'react'
import { Bishop, King, Knight, Pawn, Queen, Rook, name, rank, sign, square } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { imageUrl } from '@iva-games/chess-table/board'
import type { L10n } from '@iva-games/chess-table/controls'
import { isLight, positionFrom, pseudoFrom, reach } from '../core/rules'
import { formMark, formName, formText, pieceName } from './description'
import { theme } from './theme'

const roles = [Pawn, Knight, Bishop, Rook, Queen, King]
type Marks = 'both' | 'quiet' | 'capture'
const castleRoutes = [
  ['e1–g1', 'h1–f1'], ['e1–c1', 'a1–d1'], ['e8–c8', 'a8–d8'], ['e8–g8', 'h8–f8'],
]
export function FormLabel({ light, t }: { light: boolean; t: L10n }) {
  return <><span className="tf-emoji" aria-hidden="true">{formMark(light)}</span> {formName(light, t)}</>
}

function Diagram({ piece, from, side, flipped = false, t }: { piece: number; from: number; side: Side; flipped?: boolean; t: L10n }) {
  const position = positionFrom({ [name(from)]: sign(side) * piece }, side)
  const moves = new Set(pseudoFrom(position, from).map(move => move.to))
  const attacks = new Set(reach(position.board, from))
  const destinations: Record<Marks, string[]> = { both: [], quiet: [], capture: [] }
  const descriptions = {
    both: t('Ход или взятие', 'Move or capture'),
    quiet: t('Только на пустую клетку', 'Empty square only'),
    capture: t('Только взятие', 'Capture only'),
  }
  const cells = Array.from({ length: 64 }, (_, i) => {
    const at = i ^ (flipped ? 7 : 56)
    const hit = attacks.has(at)
    const mark = moves.has(at) ? hit ? 'both' : 'quiet' : hit ? 'capture' : undefined
    if (mark) destinations[mark].push(name(at))
    return <span key={at} className={'tf-diagram-cell' + (isLight(at) ? ' light' : '') + (at === from ? ' origin' : '')} data-at={name(at)} data-mark={mark}>
      {i % 8 === 0 && <small className="rank">{rank(at) + 1}</small>}
      {i >= 56 && <small className="file">{name(at)[0]}</small>}
      {at === from ? <img src={imageUrl(theme, sign(side) * piece)} alt=""/> : mark && <i className={'tf-dot ' + mark}/>}
    </span>
  })
  const groups = (Object.keys(destinations) as Marks[]).filter(key => destinations[key].length)
  const accessible = [pieceName(piece, t) + ' ' + name(from), ...groups.map(key => descriptions[key] + ' ' + destinations[key].sort().join(', '))].join('. ')
  return <figure className="tf-example">
    <div className="tf-diagram" role="img" aria-label={accessible}>{cells}</div>
    <figcaption>{groups.map(key => <span key={key}><i aria-hidden="true" className={'tf-dot ' + key}/>{descriptions[key]}</span>)}</figcaption>
  </figure>
}

export type PieceInspection = {
  show(at?: number, pin?: boolean): void
  square(): number | undefined
}

export function PieceInspector({ ref, board, flipped, t }: { ref: Ref<PieceInspection>; board: readonly number[]; flipped: boolean; t: L10n }) {
  // Pointer inspection changes only this card, so a moving 3D piece can finish its animation.
  const [hovered, setHovered] = useState<number>()
  const [pinned, setPinned] = useState<number>()
  const at = hovered ?? pinned
  const piece = at === undefined ? 0 : board[at]
  useImperativeHandle(ref, () => ({
    show(square, pin = false) {
      if (pin) setPinned(square)
      setHovered(pin ? undefined : square)
    },
    square: () => piece ? at : undefined,
  }), [at, piece])
  if (at === undefined || !piece) return null
  const side = piece > 0 ? 'white' : 'black'
  return <section className="tf-forms tf-selected-form" aria-label={t('Ходы фигуры', 'Piece moves')}>
    <div className="tf-piece-copy">
      <strong>{pieceName(piece, t)} · {name(at)}</strong>
      <span>{side === 'white' ? t('Белые', 'White') : t('Чёрные', 'Black')} · <FormLabel light={isLight(at)} t={t}/></span>
      <p>{formText(piece, isLight(at), t)}</p>
      <small>{t('Схема на пустой доске', 'Pattern on an empty board')}</small>
    </div>
    <Diagram piece={Math.abs(piece)} from={at} side={side} flipped={flipped} t={t}/>
  </section>
}

type GuideProps = { initialPiece: number; initialLight: boolean; initialSide: Side; opener: HTMLButtonElement; t: L10n; onDismiss(): void }
export function MoveGuide({ initialPiece, initialLight, initialSide, opener, t, onDismiss }: GuideProps) {
  const [piece, setPiece] = useState(initialPiece)
  const [light, setLight] = useState(initialLight)
  const [side, setSide] = useState(initialSide)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      if (el.open) el.close()
      if (opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [opener])
  return <dialog ref={dialog} className="tf-guide" aria-labelledby="tf-guide-title"
    onClose={event => { if (!event.currentTarget.open) onDismiss() }}>
    <header className="tf-guide-head">
      <h2 id="tf-guide-title">{t('Справочник ходов', 'Move guide')}</h2>
      <button type="button" className="tf-close" onClick={() => dialog.current?.close()}>{t('Закрыть', 'Close')}</button>
    </header>
    <div className="tf-guide-scroll">
      <p className="tf-guide-intro">{t('Цвет клетки под фигурой определяет её ход. Метки ⚪ и ⚫ на доске показывают, какую форму она получит после хода.', 'The colour of the square under a piece determines its move. The ⚪ and ⚫ marks on the board show the form it will take when it lands.')}</p>
      <div className="tf-role-list" role="group" aria-label={t('Фигура', 'Piece')}>
        {roles.map(role => <button key={role} type="button" aria-pressed={piece === role} onClick={() => setPiece(role)}>
          <img alt="" src={imageUrl(theme, role)}/>{pieceName(role, t)}
        </button>)}
      </div>
      <div className="tf-guide-example">
        <div className="tf-example-copy">
          <h3>{pieceName(piece, t)}</h3>
          <div className="tf-switch" role="group" aria-label={t('Цвет исходной клетки', 'Starting square colour')}>
            {[true, false].map(value => <button type="button" key={String(value)} aria-pressed={light === value} onClick={() => setLight(value)}><FormLabel light={value} t={t}/></button>)}
          </div>
          <p aria-live="polite">{formText(piece, light, t)}</p>
          {piece === Pawn && <>
            <div className="tf-pawn-side" role="group" aria-label={t('Сторона пешки', 'Pawn side')}>
              <button type="button" aria-pressed={side === 'white'} onClick={() => setSide('white')}>{t('Белые', 'White')}</button>
              <button type="button" aria-pressed={side === 'black'} onClick={() => setSide('black')}>{t('Чёрные', 'Black')}</button>
            </div>
            <p className="tf-note">{side === 'white' ? t('Белая пешка идёт к 8-й горизонтали.', 'A white pawn advances towards rank 8.') : t('Чёрная пешка идёт к 1-й горизонтали.', 'A black pawn advances towards rank 1.')}</p>
          </>}
        </div>
        <Diagram piece={piece} from={square(light ? 'e4' : 'd4')} side={side} t={t}/>
      </div>
      <details className="tf-guide-rule"><summary>{t('Ход, взятие и шах', 'Moving, capturing and check')}</summary>
        <p>{t('Наведите указатель на любую фигуру или перейдите к ней стрелками на доске. Сбоку появится схема её хода с этой клетки на пустой доске. На сенсорном экране коснитесь фигуры. Чтобы рассмотреть противника на доступной клетке взятия, удерживайте его до отпускания.', 'Point at any piece or use the arrow keys on the board to see its movement from that square on an empty board. On a touchscreen, tap a piece. To inspect an enemy you could capture, press and hold, then lift your finger.')}</p>
        <p>{t('На пути дальнего хода все промежуточные клетки должны быть пусты. Их цвет не меняет форму фигуры. На конечной клетке можно взять чужую фигуру. Перепрыгивать фигуры позволяет только ход буквой Г.', 'Sliding pieces need a clear path. The colours they cross do not change their form. They may capture an enemy on the last square. Only an L-shaped leap can jump over pieces.')}</p>
        <p>{t('Шах даёт фигура, которая уже атакует короля в своей нынешней форме. После вашего хода свой король должен быть в безопасности. Иногда фигура закрывает короля от дальнего удара, и её уход открыл бы шах. Это связка.', 'A piece gives check if its current form attacks the king. Your move must leave your king safe. A piece shielding its king from a sliding attack is pinned if moving away would expose the king.')}</p>
      </details>
      <details className="tf-guide-rule"><summary>{t('Рокировка', 'Castling')}</summary>
        <p>{t('В новой партии короли начинают на e1 и e8, ферзи на d1 и d8. В сохранённой партии с королём на d8 действуют прежние рокировки d8–b8 и d8–f8. Для рокировки король и исходная угловая ладья ещё ни разу не ходили. Между ними все клетки пусты. Король должен быть в безопасности до хода, на проходе и после перестановки ладьи. Превращённая ладья в рокировке не участвует.', 'New games place the kings on e1 and e8, and the queens on d1 and d8. Saved games with a king on d8 still use d8–b8 and d8–f8. To castle, the king and the original corner rook must never have moved. All intervening squares must be empty. The king must be safe at the start, in transit and after the rook moves. A promoted rook cannot castle.')}</p>
        <table><thead><tr><th>{t('Сторона', 'Side')}</th><th>{t('Король', 'King')}</th><th>{t('Ладья', 'Rook')}</th></tr></thead>
          <tbody>{castleRoutes.map(([king, rook], index) => <tr key={king}><td>{index < 2 ? t('Белые', 'White') : t('Чёрные', 'Black')}</td><td>{king}</td><td>{rook}</td></tr>)}</tbody>
        </table>
      </details>
      <details className="tf-guide-rule"><summary>{t('Пешка и превращение', 'Pawn advances and promotion')}</summary>
        <p>{t('Пешка ходит на одну клетку, включая первый ход. Взятия на проходе нет. На последней горизонтали выберите ферзя, ладью, слона или коня. При взятии действует исходная форма пешки, а превращённая фигура сразу получает форму конечной клетки.', 'A pawn advances one square, including on its first move. There is no en passant. On the last rank, choose a queen, rook, bishop or knight. The pawn captures using its starting form and the promoted piece immediately takes the form of its landing square.')}</p>
      </details>
      <details className="tf-guide-rule"><summary>{t('Мат, пат и ничья', 'Checkmate, stalemate and draws')}</summary>
        <p>{t('Мат — король под шахом и ни один ход команды не спасает его. При пате у стороны нет хода, а король в безопасности. Ничья также наступает при двух оставшихся королях, третьем повторении позиции или ста полуходах без взятия и хода пешкой. Можно предложить ничью или сдаться.', 'Checkmate means the king is in check and no move by its side can save it. In stalemate the side has no legal move and its king is safe. Two bare kings, the third occurrence of a position, or 100 plies without a capture or pawn move also draw the game. Players can offer a draw or resign.')}</p>
      </details>
    </div>
  </dialog>
}
