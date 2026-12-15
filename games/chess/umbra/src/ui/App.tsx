import { LessonNav, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { King, name, opposite, sign, square } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { BoardTools, Header, Player, Table } from '@iva-games/chess-table/controls'
import { useOpenMatch } from '@iva-games/chess-table/open-match'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { apply, board, capturedBy, create, inCheck, orders, orderText, other, slot, valid } from '../core/umbra'
import type { Layer, Order, State } from '../core/umbra'
import { theme } from './theme'
import { first, lessonBoard, path, restore } from './lesson'
import type { MoveChoice } from './lesson'

const spec = {
  theme,
  create,
  valid,
  apply,
  worker: () => new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' }),
}
const layers = [0, 1] as const
export function App() {
  const m = useOpenMatch<State, Order>(spec),
    { page, pref, t } = m
  const learning = page === 'lesson'
  const journal = useLessonJournal('umbra', first, restore)
  const { frame } = journal
  const { step, done, retry } = frame
  const demo = useMemo(() => lessonBoard(frame), [frame])
  const [filter, setFilter] = useLessonField(journal, learning, 'filter', 'both')
  const [choice, setChoice] = useLessonField(journal, learning, 'choice', undefined)
  const [sel, select] = useLessonField(journal, learning, 'sel', undefined)
  const [decision, setDecision] = useLessonField(journal, learning, 'decision', undefined)
  const flipped = learning ? !!frame.flip : m.flipped
  const submittedSelection = useRef<typeof sel>(undefined)
  const decisionPanel = useRef<HTMLDivElement>(null)
  const crossingButton = useRef<HTMLButtonElement>(null)
  const focusAfterCancel = useRef<MoveChoice['kind'] | null>(null)
  const s = learning ? demo : m.state,
    turn = s.position.turn
  const last = s.history.at(-1),
    bottom = flipped ? 'black' : 'white'
  const layerName = (l: Layer) => (l === 0 ? t('Явь', 'Waking') : t('Тень', 'Shadow'))
  const hasAnchor = (l: Layer, at: number) => s.anchors.includes(slot(l, at))
  function clear() {
    setChoice(undefined)
    select(undefined)
    setDecision(undefined)
  }
  useEffect(() => {
    if (!learning) clear()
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
              (step === 2 && o.kind === 'shift' && o.from === square('h8')) ||
              (step === 4 && o.kind === 'shift' && o.layer === 1 && o.from === square('e3'))),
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
    if (learning) {
      const expected = path[step]
      const right = expected ? at === expected.from && layer === expected.layer
        : at === square('h8') && layer === 0 && hasAnchor(0,at) && s.end?.reason === 'mate'
      const next = { ...frame, choice:undefined, decision:undefined, sel:{at,layer}, retry:!right }
      if (step === 3 && right) journal.advance({...next,done:true})
      else if (choice !== undefined) journal.advance(next)
      else journal.edit(next)
      return
    }
    setChoice(undefined)
    setDecision(undefined)
    select({ at, layer })
  }
  function pick(at: number) {
    if (!m.active || decision || (learning && done)) return
    unlockSound(pref.sound)
    const targets = moves.filter((o) => o.to === at)
    if (targets.length) {
      if (targets.length === 1) commit(targets[0])
      else setDecision({ kind: 'promotion', to: at })
      return
    }
    const opts = available(at)
    if (!learning) clear()
    if (opts.length === 2) {
      if (learning) journal.advance({...frame,sel:undefined,choice:at,retry:false})
      else setChoice(at)
    } else if (opts.length) choose(at, opts[0])
    else if (learning) journal.edit({retry:true})
  }
  function commit(o: Order) {
    if (!active || !sel) return
    if (learning) { journal.advance({step, done:true, flip:flipped}); return }
    if (submittedSelection.current === sel) return
    submittedSelection.current = sel
    m.submit(o)
    clear()
  }
  function cancelDecision() {
    if (!decision) return
    focusAfterCancel.current = decision.kind
    if (learning) journal.back()
    else setDecision(undefined)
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
            if (learning) journal.edit({filter:f, sel:undefined, choice:undefined, retry:false})
            else { setFilter(f); clear() }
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
    journal.begin,
    journal.resume,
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
      t('Заслон из Тени', 'A shield from Shadow'),
    ]
    const instructions = [
      t('Полумесяц на a4 отмечает чёрную ладью в Тени. Займите белой ладьёй эту же клетку в Яви, чтобы закрыть сопернику выход.',
        'The crescent on a4 marks a black rook in Shadow. Occupy that square in Waking with your white rook to seal the exit.'),
      t('Продолжение. Вы за чёрных. Нажмите на клетку с двумя ладьями, выберите ту, что в Тени, и сдвиньте её на одно поле в сторону центра.',
        'Same game. Play Black. Select the square with both rooks. Pick the one in Shadow and slide one square towards the centre.'),
      t('Новый пример. Ферзь шахует чёрного короля в Яви. Все соседние поля под ударом. Найдите выход на той же координате в другом слое.',
        'New position. The queen checks Black’s king in Waking. All neighbouring squares are attacked. Find an escape on the same square in the other layer.'),
      t('Вернёмся к шаху в Яви. Теперь у чёрного короля есть якорь ⚓. Выберите его и проверьте, остался ли выход.',
        'Back to the check in Waking. This time Black’s king has an anchor ⚓. Select it to see if the escape still works.'),
      t('Новый пример. Спасите белого короля от ладьи, оставив его на месте. Помощь может прийти из другого слоя.',
        'New position. Save White’s king from the rook without moving the king. Help can come from the other layer.'),
    ]
    const hints = [
      t('Включите оба слоя. С a1 до a4 в Яви путь свободен. Чёрная ладья внизу не мешает.',
        'Show both layers. The route from a1 to a4 in Waking is clear. The rook underneath cannot block it.'),
      t('Сейчас ход чёрных. Покажите оба слоя и на a4 выберите чёрную ладью в Тени. Рядом свободна b4.',
        'It’s Black’s turn. Show both layers, pick the black rook in Shadow on a4 and slide to b4.'),
      t('Выберите чёрного короля h8 в Яви. Переход на свободную h8 в Тени выведет его из-под шаха.',
        'Select Black’s king on h8 in Waking. Crossing to the free h8 square in Shadow escapes check.'),
      t('Включите Явь и выберите короля h8. Свободной клетки в Тени недостаточно, пока у него якорь.',
        'Show Waking and select the h8 king. An empty exit in Shadow is no use while the king is anchored.'),
      t('Выберите белую ладью на e3 в Тени. Перейдите в Явь прямо между вражеской ладьёй и вашим королём.',
        'Pick the white rook on e3 in Shadow. Cross to Waking, between the enemy rook and your king.'),
    ]
    const feedback = [
      t('Две ладьи делят a4. Взятия нет, потому что они в разных слоях. Для перехода каждой нужен свободный выход.',
        'Two rooks share a4. They’re in different layers, so there’s no capture. Neither can cross into an occupied square.'),
      t('Чёрная ладья ушла на b4 в Тени. Белая осталась в Яви на a4. Теперь клетка под ней свободна.',
        'Black’s rook moved to b4 in Shadow. White’s stayed on a4 in Waking. The square beneath it is free again.'),
      t('Ферзь остался в Яви и больше не даёт шах. Якорь ⚓ удержит короля в Тени, пока сам король не сходит на другое поле.',
        'The queen stayed in Waking and no longer gives check. The anchor ⚓ keeps the king in Shadow until the king itself moves to another square.'),
      t('Мат. Чтобы снять якорь, королю нужно сходить в Яви, но все пути закрыты. Чужой ход якорь не снимет.',
        'Checkmate. Only a king move in Waking could lift its anchor, but every exit is covered. Waiting for another piece to move won’t help.'),
      t('Ладья перешла в Явь прямо на линию шаха. Король остался на месте. Якорь появился на ладье, и её обычный ход снимет его.',
        'The rook crossed into Waking and blocked the check. The king stayed put. The rook now has an anchor and can lift it with a normal move.'),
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
          !decision && <p role="status" className={done ? 'ub-outcome' : ''}>
            {done ? feedback[step] : retry ? hints[step] : instructions[step]}
          </p>
        ) : s.end ? (
          <p>{reason}</p>
        ) : inCheck(s) ? (
          <p>{t('Шах', 'Check')}</p>
        ) : null}
        {(!learning || !decision && !done) && filterControl}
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
        {sel && (!learning || !decision) && (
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
            onClick={() => {
              if (shift.layer === 1) commit(shift)
              else if (learning) journal.advance({...frame,decision:{kind:'enter-shadow'},retry:false})
              else setDecision({kind:'enter-shadow'})
            }}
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
        {learning && <>
          {done && step < 4 && <button className="ct-primary" onClick={() => journal.advance({step:step + 1,flip:flipped})}>
            {[t('Выбрать слой', 'Choose a layer'), t('Спасти короля', 'Save the king'),
              t('Сравнить с якорем', 'Compare with an anchor'), t('Защитить без подсказки', 'Try defending alone')][step]}
          </button>}
          {step === 4 && !done && <button className="ct-text" onClick={() => journal.edit({retry:!retry})}>
            {retry ? t('К задаче', 'Show task') : t('Подсказка','Hint')}</button>}
          {step === 4 && done && <button className="ct-primary" onClick={() => m.openNewGame()}>
            {t('Новая партия','New game')}</button>}
          {step >= 3 && done && <button className="ct-text" onClick={() => {if (step === 4) journal.finish(); m.menu()}}>
            {t('В меню','Back to menu')}</button>}
        </>}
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
          navigation={learning && <LessonNav game="umbra" ru={pref.ru} back={journal.canBack ? journal.back : undefined} restart={journal.restart} failed={journal.failed} leave={m.menu}/>}
          title={t('Изнанка', 'Umbra')}
          t={t}
          pref={pref}
          change={m.change}
          menu={m.active ? m.menu : undefined}
        />
      }
      top={<Player side={opposite(bottom)} title={m.label(opposite(bottom))} active={turn !== bottom} />}
      bottom={<Player side={bottom} title={m.label(bottom)} active={turn === bottom} />}
      controls={<BoardTools t={t} pref={pref} change={m.change} flipped={flipped} onFlip={learning ? () => journal.edit({flip:!flipped}) : m.flip} />}
      board={
        <Board
          lesson={learning}
          id={theme.id}
          palette={theme.palette}
          ru={pref.ru}
          three={pref.three}
          flipped={flipped}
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
          accent={learning && !done && !sel && (step !== 4 || retry) ? [path[step]?.from ?? square('h8')] : []}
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
