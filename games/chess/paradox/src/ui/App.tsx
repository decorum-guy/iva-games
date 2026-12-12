import { useEffect, useMemo, useRef, useState } from 'react'
import { name, sign, square } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { BoardTools, Header, Player, Table, colorName } from '@iva-games/chess-table/controls'
import { useOpenMatch } from '@iva-games/chess-table/open-match'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { apply, create, inCheck, orders, outcomes, replay, textOrder, valid } from '../core/paradox'
import type { Command, Entry, Order, State } from '../core/paradox'
import { theme } from './theme'
import { exercise } from './lesson'

const randomCoin = () => (crypto.getRandomValues(new Uint8Array(1))[0] & 1) === 1
const spec = {
  theme,
  create,
  valid,
  apply: (s: State, c: Command, p: Side) => apply(s, c, randomCoin, p),
  worker: () => new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' }),
}
export function App() {
  const m = useOpenMatch<State, Order>(spec),
    { pref, t, page } = m
  const [step, setStep] = useState(0),
    [demo, setDemo] = useState(() => exercise(0)),
    [done, setDone] = useState(false)
  const [retry, setRetry] = useState(false)
  const [from, select] = useState<number>(),
    [split, setSplit] = useState(false),
    [first, setFirst] = useState<number>()
  const [draft, setDraft] = useState<Order[]>(),
    [review, setReview] = useState<number>()
  const learning = page === 'lesson',
    state = learning ? demo : m.state
  const snapshot = useMemo(
    () => (!learning && review !== undefined ? replay(state.history, review) : state),
    [state, learning, review],
  )
  const actor = learning ? 'white' : m.player,
    layout = snapshot.position,
    last = review === undefined ? state.history.at(-1) : state.history[review - 1]
  const legal = useMemo(() => (state.end ? [] : orders(state)), [state])
  const focusOrders = legal.filter((o) => o.from === from),
    allowed = learning
      ? focusOrders.filter((o) =>
          step === 0
            ? o.kind === 'split' && o.to === square('d6') && o.twin === square('f6')
            : step === 1
              ? o.kind === 'move' && o.to === square('d5')
              : false,
        )
      : focusOrders
  const choices = allowed.filter((o) => (split ? o.kind === 'split' : o.kind === 'move'))
  const targets = Array.from(
    new Set(
      choices.flatMap((o) =>
        o.kind === 'move'
          ? [o.to]
          : first === undefined
            ? [o.to, o.twin]
            : o.to === first
              ? [o.twin]
              : o.twin === first
                ? [o.to]
                : [],
      ),
    ),
  )
  const actionable = learning ? !done : m.playable && review === undefined
  const clear = () => {
    select(undefined)
    setFirst(undefined)
    setSplit(false)
    setDraft(undefined)
  }
  useEffect(() => {
    clear()
    setReview(undefined)
  }, [page, m.state.history.length])
  const heard = useRef(state.history.length)
  useEffect(() => {
    if (heard.current !== state.history.length && (learning || page === 'local' || page === 'online') && last)
      playSound(
        theme,
        state.end
          ? 'result'
          : last.coins.length || last.order.kind === 'split'
            ? 'ability'
            : last.captured
              ? 'capture'
              : 'move',
        pref.sound,
      )
    heard.current = state.history.length
  }, [state.history.length, state.end, last, learning, page, pref.sound])
  function start(n: number) {
    setStep(n)
    setDone(false)
    setRetry(false)
    setDemo(exercise(n))
    clear()
  }
  function pick(at: number) {
    if (!actionable) return
    unlockSound(pref.sound)
    if (learning && step === 2 && from === square('e1') && at === square('e2')) {
      if (!legal.some((o) => o.from === from && o.to === at)) {
        setDone(true)
        playSound(theme, 'ability', pref.sound)
      }
      return
    }
    if (targets.includes(at)) {
      setRetry(false)
      if (split && first === undefined) {
        setFirst(at)
        return
      }
      const selected = choices.filter((o) =>
        o.kind === 'move'
          ? o.to === at
          : (o.to === first && o.twin === at) || (o.twin === first && o.to === at),
      )
      const [order] = selected
      if (
        order.kind === 'split' ||
        (selected.length === 1 && !order.promotion && outcomes(state, order).length === 1)
      ) {
        commit(order)
      } else {
        setDraft(selected)
      }
      return
    }
    clear()
    const correctSource = at === [square('e4'), square('c3'), square('e1')][step]
    if (learning) setRetry(!correctSource)
    if ((layout.board[at] ?? 0) * sign(actor) > 0 && at !== from && (!learning || correctSource)) select(at)
  }
  function commit(order: Order) {
    if (learning) {
      setDemo(apply(demo, order, () => true))
      setDone(true)
    } else m.submit(order)
    clear()
  }
  const coins = (entry: Entry | undefined) =>
    entry?.coins.length ? (
      <ol className="px-coins">
        {entry.coins.map((c) => (
          <li key={c.role}>
            <b>{name(c.kept)}</b>
            <span>
              {c.role === 'attacker' ? t('Атакующий', 'Attacker') : t('Защитник', 'Defender')} ·{' '}
              {t('исчезла', 'vanished')} {name(c.gone)}
            </span>
          </li>
        ))}
      </ol>
    ) : null
  const help = (
    <>
      <p>
        {t(
          'Цель — мат. Выберите фигуру. Для расщепления укажите две разные пустые клетки. На доске могут быть две ваши пары.',
          'Win by checkmate. Choose a piece and two different empty squares to split it. You may have two pairs.',
        )}
      </p>
      <p>
        {t(
          'Половины преграждают путь и не дают шах. При взятии сначала бросают за атакующую половину, затем за защищающуюся. Дальняя атакующая половина остаётся на месте, защитник сохраняет пару.',
          'Halves block movement and cannot give check. Resolve the attacking half first. If it stays at the far end, the defender stays paired. Otherwise resolve the defender.',
        )}
      </p>
      <p>
        {t(
          'Ваш король должен быть в безопасности при каждом возможном исходе. На проходе берут только две цельные пешки. При превращении выберите фигуру до монеты.',
          'Your king must be safe in every outcome. En passant needs two solid pawns. Choose a promotion before the coin is tossed.',
        )}
      </p>
    </>
  )
  let panel = m.entry(
    'paradox',
    t('Одна фигура, две клетки', 'One piece, two squares'),
    t(
      'Расщепите фигуру и создайте две угрозы. Монета решит, где она окажется при взятии.',
      'Split a piece to threaten from two places. A capture resolves its position with a coin.',
    ),
    help,
    () => start(0),
  )
  const names = [
    t('Расщепите коня', 'Split the knight'),
    t('Две монеты', 'Two coins'),
    t('Проверьте короля', 'Test the king'),
  ]
  if (panel === null) {
    const ended = state.end
    const heading = learning
      ? done && step === 2
        ? t('Король защищён', 'King protected')
        : names[step]
      : review !== undefined
        ? t('Повтор хода', 'Move replay')
        : ended
          ? ended.winner
            ? colorName(ended.winner, t) + t(' победили', ' win')
            : t('Ничья', 'Draw')
          : state.position.turn === actor
            ? t('Ваш ход', 'Your move')
            : t('Ход соперника', 'Opponent’s move')
    const lessonIntro = [
      t(
        'Выберите коня e4, нажмите «Расщепить» и укажите d6 и f6.',
        'Select the knight on e4, choose Split, then select d6 and f6.',
      ),
      t(
        'Новая позиция. Конём c3 попробуйте взять ладью d5. Обе фигуры расщеплены.',
        'New position. Use the knight on c3 to try capturing the rook on d5. Both are paired.',
      ),
      t(
        'Новая позиция. Выберите короля e1 и попробуйте взять половину ладьи e2.',
        'New position. Select the king on e1 and try taking the half-rook on e2.',
      ),
    ]
    const lessonAfter = [
      t(
        'Конь угрожает ферзю b7 с d6 и ладье h7 с f6.',
        'The knight threatens the queen on b7 from d6 and the rook on h7 from f6.',
      ),
      t(
        'Сначала выпала атакующая половина c3. Затем выпала цель на d5. Ладья взята.',
        'First the attacking half on c3 materialised. Then the defender appeared on d5. The rook was captured.',
      ),
      t(
        'Если выпадет h2, цельная ладья прострелит e2. Правила исключили это взятие до броска.',
        'If the rook materialises on h2 it attacks e2. The rules excluded the capture before any coin was tossed.',
      ),
    ]
    panel = (
      <>
        <h2>{heading}</h2>
        {learning && <p role="status">{done ? lessonAfter[step] : <>
          {retry && t('Попробуйте ещё раз. ', 'Try again. ')}{lessonIntro[step]}
        </>}</p>}
        {!learning && ended && (
          <p>
            {
              {
                mate: t('Мат', 'Checkmate'),
                stalemate: t('Пат', 'Stalemate'),
                kings: t('Остались короли', 'Only kings remain'),
                repeat: t('Третье повторение', 'Threefold repetition'),
                quiet: t('100 тихих ходов', '100 quiet moves'),
                resign: t('Сдача', 'Resignation'),
                agreement: t('По соглашению', 'By agreement'),
              }[ended.reason]
            }
          </p>
        )}
        {!learning && !ended && review === undefined && inCheck(state) && (
          <p className="px-check">{t('Шах', 'Check')}</p>
        )}
        {actionable && from !== undefined && !draft && (!learning || !done) && (
          <div className="ct-actions">
            {allowed.some((o) => o.kind === 'split') && (
              <button
                className={split ? 'ct-primary' : ''}
                aria-pressed={split}
                onClick={() => {
                  setSplit(!split)
                  setFirst(undefined)
                }}
              >
                {t('Расщепить', 'Split')}
              </button>
            )}
            <span className="px-prompt">
              {split
                ? first === undefined
                  ? t('Первая клетка', 'First square')
                  : t('Вторая клетка', 'Second square')
                : name(from)}
            </span>
          </div>
        )}
        {draft && actionable && (
          <div className="ct-menu">
            {draft.map((o) => (
              <button
                className="ct-primary"
                key={o.kind === 'move' ? (o.promotion ?? 0) : 'split'}
                onClick={() => commit(o)}
              >
                {o.kind === 'move' && o.promotion ? (
                  <>
                    <img className="px-promo" alt="" src={imageUrl(theme, sign(actor) * o.promotion)} />
                    {pieceLabel(sign(actor) * o.promotion, pref.ru)}
                  </>
                ) : (
                  t('Бросить монету', 'Toss the coin')
                )}{' '}
                · {textOrder(o)}
              </button>
            ))}
            <button onClick={() => setDraft(undefined)}>{t('Изменить выбор', 'Change selection')}</button>
          </div>
        )}
        {coins(last)}
        {learning && done && (
          <button className="ct-primary" onClick={() => (step < 2 ? start(step + 1) : m.menu())}>
            {step === 0
              ? t('Проба пары', 'Try a capture')
              : step === 1
                ? t('Ловушка для короля', 'King trap')
                : t('В меню', 'Back to menu')}
          </button>
        )}
        {!learning && (
          <>
            {review !== undefined && (
              <button className="ct-primary" onClick={() => setReview(undefined)}>
                {t('К партии', 'Back to match')}
              </button>
            )}
            {m.matchActions()}
            {!!state.history.length && (
              <details className="ct-details">
                <summary>
                  {t('История', 'History')} · {state.history.length}
                </summary>
                <ol>
                  {state.history.map((e, i) => (
                    <li key={i}>
                      <button
                        onClick={() => {
                          clear()
                          setReview(i + 1)
                        }}
                      >
                        {textOrder(e.order)}
                      </button>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </>
        )}
      </>
    )
  }
  const bottom = m.flipped ? 'black' : 'white'
  const links =
    learning && step === 2 && done
      ? [...snapshot.pairs, [square('h2'), square('e2')] as [number, number]]
      : snapshot.pairs
  const halves = new Set(snapshot.pairs.flat())
  return (
    <Table
      theme={theme}
      page={page}
      header={
        <Header
          title={t('Парадокс', 'Paradox')}
          t={t}
          pref={pref}
          change={m.change}
          menu={m.active ? m.menu : undefined}
        />
      }
      top={
        <Player
          side={bottom === 'white' ? 'black' : 'white'}
          title={m.label(bottom === 'white' ? 'black' : 'white')}
          active={layout.turn !== bottom}
        />
      }
      bottom={<Player side={bottom} title={m.label(bottom)} active={layout.turn === bottom} />}
      controls={<BoardTools t={t} pref={pref} change={m.change} flipped={m.flipped} onFlip={m.flip} />}
      board={
        <Board
          id={theme.id}
          palette={theme.palette}
          ru={pref.ru}
          three={pref.three}
          flipped={m.flipped}
          lowAngle={pref.lowAngle}
          cells={layout.board.map((piece, at) => ({
            piece,
            fragment: halves.has(at),
            tag: halves.has(at) ? '½' : undefined,
            tagLabel: halves.has(at) ? t('Половина расщеплённой фигуры', 'Half of a split piece') : undefined,
          }))}
          links={links}
          selected={from}
          targets={targets}
          marked={last ? [last.order.from, last.order.to] : []}
          accent={
            first !== undefined
              ? [first]
              : learning && !done && from === undefined
                ? [[square('e4'), square('c3'), square('e1')][step]]
                : []
          }
          danger={learning && step === 2 && done ? [square('e2'), square('h2')] : []}
          motion={last?.order.kind === 'move' ? [last.order] : []}
          onPick={pick}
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
