import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { King, name, opposite, sign, square } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { BoardTools, Header, Player, Table } from '@iva-games/chess-table/controls'
import { useOpenMatch } from '@iva-games/chess-table/open-match'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { apply, board, capturedBy, create, inCheck, orders, orderText, other, slot, valid } from '../core/umbra'
import type { Layer, Order, State } from '../core/umbra'
import { theme } from './theme'
import { exercise } from './lesson'

const spec = {
  theme,
  create,
  valid,
  apply,
  worker: () => new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' }),
}
const layers = [0, 1] as const
type MoveChoice = { kind: 'enter-shadow' } | { kind: 'promotion'; to: number }
export function App() {
  const m = useOpenMatch<State, Order>(spec),
    { page, pref, t } = m
  const [step, setStep] = useState(0),
    [demo, setDemo] = useState(() => exercise(0)),
    [done, setDone] = useState(false)
  const [retry, setRetry] = useState(false)
  const [filter, setFilter] = useState<'both' | Layer>('both'),
    [choice, setChoice] = useState<number>()
  const [sel, select] = useState<{ at: number; layer: Layer }>(),
    [decision, setDecision] = useState<MoveChoice>()
  const submittedSelection = useRef<typeof sel>(undefined)
  const decisionPanel = useRef<HTMLDivElement>(null)
  const crossingButton = useRef<HTMLButtonElement>(null)
  const focusAfterCancel = useRef<MoveChoice['kind'] | null>(null)
  const learning = page === 'lesson',
    s = learning ? demo : m.state,
    turn = s.position.turn
  const last = s.history.at(-1),
    bottom = m.flipped ? 'black' : 'white'
  const layerName = (l: Layer) => (l === 0 ? t('Явь', 'Waking') : t('Тень', 'Shadow'))
  const hasAnchor = (l: Layer, at: number) => s.anchors.includes(slot(l, at))
  function clear() {
    setChoice(undefined)
    select(undefined)
    setDecision(undefined)
  }
  function reset(n: number) {
    setStep(n)
    setDemo(exercise(n))
    setDone(false)
    setRetry(false)
    setFilter('both')
    clear()
  }
  useEffect(() => {
    clear()
  }, [page, s.history.length, s.end, m.room.seat?.roomId])
  useLayoutEffect(() => {
    let target: HTMLElement | null = decisionPanel.current
    if (focusAfterCancel.current === 'enter-shadow') target = crossingButton.current
    if (focusAfterCancel.current === 'promotion') target = document.querySelector<HTMLElement>('.umbra .ct-stage')
    target?.focus({ preventScroll: true })
    focusAfterCancel.current = null
  }, [decision])
  const heard = useRef(s.history.length)
  useEffect(() => {
    if (heard.current < s.history.length && last && m.active)
      playSound(
        theme,
        s.end ? 'result' : last.order.kind === 'shift' ? 'ability' : last.captured ? 'capture' : 'move',
        pref.sound,
      )
    heard.current = s.history.length
  }, [s.history.length, last, s.end, m.active, pref.sound])
  const legal = useMemo(() => (s.end ? [] : orders(s)), [s])
  const active = learning ? !done && step !== 3 : m.playable
  const actions =
    sel && active
      ? legal.filter(
          (o) =>
            o.from === sel.at &&
            o.layer === sel.layer &&
            (!learning ||
              (step === 0 && o.kind === 'move' && o.from === square('a1') && o.to === square('a4')) ||
              (step === 1 &&
                o.kind === 'move' &&
                o.layer === 1 &&
                o.from === square('a4') &&
                o.to === square('b4')) ||
              (step === 2 && o.kind === 'shift' && o.from === square('h8'))),
        )
      : []
  const moves = actions.filter((o) => o.kind === 'move'),
    shift = actions.find((o) => o.kind === 'shift')
  const destinations = decision ? [] : [...new Set(moves.map((o) => o.to))]
  const captures = new Set(moves.filter(o => capturedBy(s,o)).map(o => o.to))
  const promotions = decision?.kind === 'promotion' ? moves.filter((o) => o.to === decision.to) : []
  const available = (at: number) =>
    layers.filter((l) => (filter === 'both' || filter === l) && board(s, l)[at])
  function choose(at: number, layer: Layer) {
    setChoice(undefined)
    setDecision(undefined)
    select({ at, layer })
    if (learning) {
      const expectedSquare = [square('a1'), square('a4'), square('h8'), square('h8')][step]
      setRetry(at !== expectedSquare || layer !== (step === 1 ? 1 : 0))
    }
    if (
      learning &&
      step === 3 &&
      at === square('h8') &&
      layer === 0 &&
      hasAnchor(0, at) &&
      s.end?.reason === 'mate'
    )
      setDone(true)
  }
  function pick(at: number) {
    if (!m.active || decision) return
    unlockSound(pref.sound)
    const targets = moves.filter((o) => o.to === at)
    if (targets.length) {
      if (targets.length === 1) commit(targets[0])
      else setDecision({ kind: 'promotion', to: at })
      return
    }
    const opts = available(at)
    clear()
    if (opts.length === 2) setChoice(at)
    else if (opts.length) choose(at, opts[0])
    else if (learning) setRetry(true)
  }
  function commit(o: Order) {
    if (!active || !sel || submittedSelection.current === sel) return
    submittedSelection.current = sel
    if (learning) {
      setDemo(apply(demo, o))
      setDone(true)
    } else m.submit(o)
    clear()
  }
  function cancelDecision() {
    if (!decision) return
    focusAfterCancel.current = decision.kind
    setDecision(undefined)
  }
  function decisionKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    cancelDecision()
  }
  function desc(at: number) {
    const occupants = layers
      .filter((l) => board(s, l)[at])
      .map(
        (l) =>
          layerName(l) +
          ' · ' +
          pieceLabel(board(s, l)[at], pref.ru) +
          (hasAnchor(l, at) ? t(' · якорь', ' · anchored') : ''),
      )
      .join(' / ')
    if (!sel || !destinations.includes(at)) return occupants
    const action = sel.layer === 0 ? t('Ход в Яви', 'Move in Waking') : t('Ход в Тени', 'Move in Shadow')
    return [occupants, action].filter(Boolean).join(' · ')
  }
  const filterControl = (
    <div className="ub-layers" role="group" aria-label={t('Видимые слои', 'Visible layers')}>
      {(['both', 0, 1] as const).map((f) => (
        <button
          key={f}
          aria-pressed={filter === f}
          onClick={() => {
            setFilter(f)
            clear()
          }}
        >
          {f === 'both' ? t('Оба слоя', 'Both layers') : layerName(f)}
        </button>
      ))}
    </div>
  )
  const help = (
    <>
      <p>
        {t(
          'Цель — мат. Сделайте обычный ход внутри слоя или переведите фигуру на ту же координату другого слоя. Соперник видит оба слоя.',
          'Win by checkmate. Move within one layer or cross to the same square in the other. Both players see both layers.',
        )}
      </p>
      <p>
        {t(
          'Для перехода нужна свободная парная клетка. После перехода появляется якорь. Только обычный ход этой фигуры, включая взятие, снимает его. Заняв другую половину клетки, вы запечатаете выход.',
          'The other square must be empty to cross. Crossing anchors the piece until it moves normally, including a capture. Occupying the opposite square seals the exit.',
        )}
      </p>
      <p>
        {t(
          'Шах действует в слое короля. Переход короля или другой фигуры может спасти от шаха. Пешка сохраняет двойной шаг на родной горизонтали, а на проходе берёт только в своём слое. Король и исходная ладья теряют рокировку после перехода.',
          'Check applies in the king’s layer. Crossing the king or a defender can stop it. Pawns retain the double step on their home rank and capture en passant in their own layer. Crossing the king or an original rook forfeits castling rights.',
        )}
      </p>
    </>
  )
  let panel = m.entry(
    'umbra',
    t('Между Явью и Тенью', 'Between waking and shadow'),
    t(
      'Уведите фигуру под линию защиты. Займите выход, чтобы отрезать сопернику путь.',
      'Slip beneath a line of defenders. Occupy the opposite square to seal an escape.',
    ),
    help,
    () => reset(0),
  )
  if (!panel) {
    const reason = s.end
      ? {
          mate: t('Мат', 'Checkmate'),
          stalemate: t('Пат', 'Stalemate'),
          kings: t('Остались короли', 'Only kings remain'),
          repeat: t('Третье повторение', 'Threefold repetition'),
          quiet: t('100 тихих ходов', '100 quiet moves'),
          resign: t('Сдача', 'Resignation'),
          agreement: t('По соглашению', 'By agreement'),
        }[s.end.reason]
      : ''
    const headings = [
      t('Запечатайте выход', 'Seal the exit'),
      t('Две ладьи на a4', 'Two rooks on a4'),
      t('Побег на h8', 'Escape on h8'),
      t('Якорь на h8', 'An anchor on h8'),
    ]
    const instructions = [
      t(
        'В Яви сыграйте ладьёй a1–a4. Под ней уже стоит чёрная ладья.',
        'Move the waking rook from a1 to a4. A black rook already occupies a4 in Shadow.',
      ),
      t(
        'Нажмите a4, выберите чёрную ладью в Тени и уйдите на b4.',
        'Select a4, choose the black shadow rook and move it to b4.',
      ),
      t(
        'Чёрным шах. Выберите короля h8, нажмите «Перейти в Тень» и подтвердите переход.',
        'Black is in check. Select the king on h8, choose “Cross to Shadow” and confirm.',
      ),
      t(
        'Та же позиция. Выберите h8 и проверьте якорь короля.',
        'Same position. Select h8 and inspect the king’s anchor.',
      ),
    ]
    const feedback = [
      t(
        'На a4 стоят две ладьи. Выход чёрной ладьи закрыт сверху.',
        'The two rooks share a4. The black rook’s exit is sealed from above.',
      ),
      t(
        'Ладья ушла по Тени. Белая осталась в Яви на a4.',
        'The black rook moved through Shadow. White remains on a4 in Waking.',
      ),
      t(
        'Король спасён в Тени. У него якорь до его следующего обычного хода.',
        'The king escaped into Shadow. It stays anchored until it moves normally.',
      ),
      t(
        'Мат. Якорь запирает единственный безопасный выход в Тень.',
        'Checkmate. The anchor bars the king’s only safe escape into Shadow.',
      ),
    ]
    const heading = learning
      ? headings[step]
      : s.end
        ? s.end.winner
          ? s.end.winner === 'white'
            ? t('Белые победили', 'White wins')
            : t('Чёрные победили', 'Black wins')
          : t('Ничья', 'Draw')
        : m.player === turn
          ? t('Ваш ход', 'Your move')
          : t('Ход соперника', 'Opponent’s move')
    const sealText =
      sel && board(s, other(sel.layer))[sel.at]
        ? t('Выход запечатан', 'Exit sealed')
        : t('Выход свободен', 'Exit clear')
    panel = (
      <>
        <h2>{heading}</h2>
        {learning ? (
          <p role="status" className={done ? 'ub-outcome' : ''}>{done ? feedback[step] : <>
            {retry && t('Попробуйте ещё раз. ', 'Try again. ')}{instructions[step]}
          </>}</p>
        ) : s.end ? (
          <p>{reason}</p>
        ) : inCheck(s) ? (
          <p>{t('Шах', 'Check')}</p>
        ) : null}
        {filterControl}
        {choice !== undefined && (
          <div
            className="ct-actions ub-layer-choices"
            role="group"
            aria-label={t('Фигура на ', 'Piece on ') + name(choice)}
          >
            {available(choice).map((l) => (
              <button key={l} onClick={() => choose(choice, l)}>
                <img alt="" src={imageUrl(theme, board(s, l)[choice], l === 1)} />
                {layerName(l)} · {pieceLabel(board(s, l)[choice], pref.ru)}
              </button>
            ))}
          </div>
        )}
        {sel && (
          <p className="ub-inspect">
            <strong>
              {name(sel.at)} · {layerName(sel.layer)} · {pieceLabel(board(s, sel.layer)[sel.at], pref.ru)}
            </strong>
            <br />
            {hasAnchor(sel.layer, sel.at) ? t('С якорем', 'Anchored') : t('Без якоря', 'Unanchored')} ·{' '}
            {sealText}
          </p>
        )}
        {shift && !decision && (
          <button
            className="ct-primary"
            ref={crossingButton}
            onClick={() => shift.layer === 0 ? setDecision({ kind: 'enter-shadow' }) : commit(shift)}
          >
            {shift.layer === 0
              ? t('Перейти в Тень', 'Cross to Shadow')
              : t('Перейти в Явь', 'Cross to Waking')}
          </button>
        )}
        {shift?.layer === 0 && decision?.kind === 'enter-shadow' && (
          <div
            className="ct-menu ub-shift-confirm"
            ref={decisionPanel}
            tabIndex={-1}
            role="group"
            aria-label={t('Переход в Тень', 'Crossing to Shadow')}
            aria-describedby="ub-shift-effect"
            onKeyDown={decisionKey}
            onClickCapture={(event) => {
              // The panel can reflow beneath the pointer between clicks of a double-click.
              if (event.detail > 1) event.stopPropagation()
            }}
          >
            <p id="ub-shift-effect">
              {name(shift.from)} · {layerName(0)} → {layerName(1)}.{' '}
              {t(
                'Якорь останется до обычного хода этой фигурой.',
                'The piece stays anchored until it moves normally.',
              )}
            </p>
            <button className="ct-primary" onClick={() => commit(shift)}>
              {t('Подтвердить переход в Тень', 'Confirm crossing to Shadow')}
            </button>
            <button onClick={cancelDecision}>{t('Отмена', 'Cancel')}</button>
          </div>
        )}
        {promotions.length > 0 && (
          <div
            className="ct-menu ub-promotion"
            ref={decisionPanel}
            tabIndex={-1}
            role="group"
            aria-label={t('Превращение пешки', 'Pawn promotion')}
            onKeyDown={decisionKey}
          >
            <p>{t('Превратите пешку на ', 'Promote the pawn on ') + name(promotions[0].to)}</p>
            {promotions.map((o) =>
              o.promotion && (
                <button className="ct-primary" key={o.promotion} onClick={() => commit(o)}>
                  <img className="ub-promote" alt="" src={imageUrl(theme, o.promotion * sign(turn), o.layer === 1)} />
                  {pieceLabel(o.promotion * sign(turn), pref.ru)}
                </button>
              ),
            )}
            <button onClick={cancelDecision}>{t('Отмена', 'Cancel')}</button>
          </div>
        )}
        {learning && done && (
          <button className="ct-primary" onClick={() => (step === 3 ? m.menu() : reset(step + 1))}>
            {
              [
                t('Выбрать слой', 'Choose a layer'),
                t('Спасти короля', 'Save the king'),
                t('Сравнить с якорем', 'Compare with an anchor'),
                t('В меню', 'Back to menu'),
              ][step]
            }
          </button>
        )}
        {!learning && (
          <>
            <details className="ct-details">
              <summary>
                {t('История', 'History')} · {s.history.length}
              </summary>
              <ol>
                {s.history.map((e, i) => (
                  <li key={i}>
                    {layerName(e.order.layer)} · {orderText(e.order)}
                    {e.order.kind === 'shift' ? ' ⚓' : ''}
                  </li>
                ))}
              </ol>
            </details>
            {m.matchActions()}
          </>
        )}
      </>
    )
  }
  const kingAt = [s.position.board, s.shadow].map((b) => b.indexOf(King * sign(turn))).find((k) => k >= 0)
  return (
    <Table
      theme={theme}
      page={page}
      header={
        <Header
          title={t('Изнанка', 'Umbra')}
          t={t}
          pref={pref}
          change={m.change}
          menu={m.active ? m.menu : undefined}
        />
      }
      top={<Player side={opposite(bottom)} title={m.label(opposite(bottom))} active={turn !== bottom} />}
      bottom={<Player side={bottom} title={m.label(bottom)} active={turn === bottom} />}
      controls={<BoardTools t={t} pref={pref} change={m.change} flipped={m.flipped} onFlip={m.flip} />}
      board={
        <Board
          id={theme.id}
          palette={theme.palette}
          ru={pref.ru}
          three={pref.three}
          flipped={m.flipped}
          lowAngle={pref.lowAngle}
          cells={s.position.board.map((piece, at) => {
            const a = filter === 1 ? 0 : piece,
              b = filter === 0 ? 0 : s.shadow[at]
            const anchored = (a && hasAnchor(0, at)) || (b && hasAnchor(1, at))
            return {
              piece: a,
              shadowPiece: b,
              captureTarget: captures.has(at),
              description: desc(at),
              layerMarker: anchored ? (b ? 'both' : 'anchor') : b ? 'moon' : undefined,
              tag: [b ? '☾' : '', anchored ? '⚓' : ''].join('') || undefined,
            }
          })}
          selected={sel?.at ?? choice}
          targets={destinations}
          danger={kingAt !== undefined && inCheck(s) ? [kingAt] : []}
          marked={
            last ? (last.order.kind === 'shift' ? [last.order.from] : [last.order.from, last.order.to]) : []
          }
          accent={learning && !done && !sel ? [square(['a1', 'a4', 'h8', 'h8'][step])] : []}
          onPick={pick}
          motion={last?.order.kind === 'move' && last.order.layer === 0 ? [last.order] : []}
          onFail={() => m.change('three', false)}
        />
      }
      panel={
        <>
          {m.savingError && (
            <p role="alert">{t('Браузер не сохранил партию.', 'The browser could not save this game.')}</p>
          )}
          {panel}
        </>
      }
    />
  )
}
