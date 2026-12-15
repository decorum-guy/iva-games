import { LessonNav, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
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
import { firstFrame, lessonBoard, restore, trial } from './lesson'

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
  const journal = useLessonJournal('paradox', firstFrame, restore)
  const { frame } = journal
  const { step, retry } = frame
  const learning = page === 'lesson'
  const done = !!frame.result
  const [from, select] = useLessonField(journal, learning, 'from', undefined)
  const [split, setSplit] = useLessonField(journal, learning, 'split', false)
  const [first, setFirst] = useLessonField(journal, learning, 'first', undefined)
  const [gameDraft, setDraft] = useState<Order[]>()
  const draft = learning ? frame.draft ? [trial(frame.right)] : undefined : gameDraft
  const [review, setReview] = useState<number>()
  const demo = useMemo(() => lessonBoard(frame), [frame])
  const state = learning ? demo : m.state
  const flipped = learning ? !!frame.flip : m.flipped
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
              ? o.kind === 'move' && o.to === trial(from === square('f3')).to
              : step === 3 && o.kind === 'move',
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
    if (!learning) clear()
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
  function pick(at: number) {
    if (!actionable || draft && learning) return
    unlockSound(pref.sound)
    if (learning && step === 2 && from === square('e1') && at === square('e2')) {
      if (!legal.some((o) => o.from === from && o.to === at)) {
        journal.advance({step, result:'unsafe', flip:flipped})
        playSound(theme, 'ability', pref.sound)
      }
      return
    }
    if (targets.includes(at)) {
      if (split && first === undefined) {
        if (learning) journal.advance({...frame,first:at,retry:false})
        else setFirst(at)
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
      } else if (learning) {
        journal.advance({...frame, draft:true, right:from === square('f3'), retry:false})
      } else {
        setDraft(selected)
      }
      return
    }
    if (learning) {
      const expected = step === 1 ? [square('c3'),square('f3')] : [square(step === 0 ? 'e4' : 'e1')]
      if (!expected.includes(at)) journal.edit({retry:true})
      else journal.edit({ from: at === from ? undefined : at, first:undefined, split:false, retry:false })
      return
    }
    clear()
    if ((layout.board[at] ?? 0) * sign(actor) > 0 && at !== from) select(at)
  }
  function commit(order: Order) {
    if (learning) {
      if (step === 0) journal.advance({step,result:'split',flip:flipped})
      if (step === 1) journal.advance({step,result:'taken',right:frame.right,flip:flipped})
      if (step === 3) journal.advance({step,result:'safe',to:order.to,flip:flipped})
      return
    }
    m.submit(order)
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
    journal.begin,
    journal.resume,
  )
  const names = [
    t('Расщепите коня', 'Split the knight'),
    t('Две монеты', 'Two coins'),
    t('Проверьте короля', 'Test the king'),
    t('Без риска', 'No gamble'),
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
      first !== undefined
        ? t('Одна цель выбрана. Укажите вторую пустую клетку для прыжка с e4. Порядок двух целей не важен.',
          'One destination is set. Pick the other empty square the knight can reach from e4. Either order works.')
        : t('Создайте угрозы ферзю и ладье одним конём. Выберите его, нажмите «Расщепить» и найдите две пустые клетки на шестом ряду.',
          'Threaten the queen and rook with one knight. Select it, choose Split and find two empty landing squares on the sixth rank.'),
      draft
        ? t('Монета выберет одну половину коня. Только если он атакует, бросим за ладью. В уроке сначала покажем удачное взятие.',
          'First toss for the knight. Toss for the rook only if the attacking half stays. This lesson shows a successful capture first.')
        : t('Новый пример. У коня и ладьи по две половины. Попробуйте взять ладью любой половиной коня. При успехе первой монеты понадобится вторая.',
          'New position. The knight and rook have two halves each. Try taking the rook with either knight half. A successful first toss leads to a second.'),
      t('Новый пример. Половина ладьи рядом с королём пока не даёт шах. Проверьте, сможет ли король взять её без риска при любом исходе.',
        'New position. A half-rook beside your king gives no check. Test whether the king can safely take it in every possible outcome.'),
      t('Та же позиция. Найдите любой безопасный шаг короля без взятия. Что станет с двумя половинами ладьи?',
        'Same position. Find any safe king move without capturing. What happens to the two halves of the rook?'),
    ]
    const hints = [
      t('Конь на e4 может прыгнуть и на d6, и на f6. После «Расщепить» укажите обе клетки по очереди.',
        'The e4 knight can reach both d6 and f6. Choose Split and select the two squares in turn.'),
      t('Линия связывает две половины одной фигуры. Возьмите ладью с c3 на d5 или с f3 на g5.',
        'A line joins the two halves of one piece. Try the capture from c3 to d5 or from f3 to g5.'),
      t('Выберите короля e1 и проверьте взятие на e2. У ладьи есть и вторая половина на h2.',
        'Select the e1 king and test the capture on e2. Remember the second half of the rook on h2.'),
      t('Избегайте e2. Король на e1 может спокойно шагнуть на соседнюю линию, например на d1.',
        'Avoid e2. The e1 king can step to the next file, for instance to d1.'),
    ]
    const lessonAfter = [
      t('Знак ½ и линия связывают половины одного коня. С d6 он может взять ферзя, а с f6 ладью. Обе половины закрывают путь, но ни одна не даёт шах.',
        'A ½ and a line link the two halves of one knight. It can try for the queen from d6 or the rook from f6. Both halves block paths, but neither gives check.'),
      frame.result === 'missed'
        ? t('В половине случаев остаётся дальняя половина коня. Ход потрачен. Ладья осталась парой, второй бросок не понадобился.',
          'Half the time the distant knight half stays. The turn is spent. The rook stays split and there is no second toss.')
        : frame.result === 'escaped'
          ? t('Конь дошёл до цели, но ладья уцелела на другом конце линии. Два независимых броска дают такой исход в одном случае из четырёх.',
            'The knight landed, but the rook survived at the other end of its line. This happens one time in four.')
          : t('Остались атакующая половина коня и ближняя половина ладьи. Конь взял ладью. Шанс двух удачных бросков подряд — один из четырёх.',
            'The attacking knight and the nearer rook both materialised. The knight captured the rook. Two successful tosses have a one-in-four chance.'),
      t('Если ладья останется на h2, она ударит по e2 вдоль второго ряда. Королю нельзя рисковать даже при одном опасном исходе. Взятие запрещено до броска.',
        'If the rook stays on h2 it will attack e2 along the rank. Even one unsafe outcome rules out the capture before any toss.'),
      t('Король в безопасности. Обе половины остались на месте. Для шага на пустое поле здесь монета не нужна.',
        'The king is safe. Both halves stayed in place. This quiet move needed no coin toss.'),
    ]
    panel = (
      <>
        <h2>{heading}</h2>
        {learning && <p role="status">{done ? lessonAfter[step] : retry ? hints[step] : lessonIntro[step]}</p>}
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
                  if (learning) journal.advance({ ...frame, split:!split, first:undefined, retry:false })
                  else { setSplit(!split); setFirst(undefined) }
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
            <button onClick={() => learning ? journal.back() : setDraft(undefined)}>{t('Изменить выбор', 'Change selection')}</button>
          </div>
        )}
        {coins(last)}
        {learning && <>
          {done && step < 3 && <button className="ct-primary" onClick={() =>
            journal.advance({ step:step === 0 ? 1 : step === 1 ? 2 : 3, flip:flipped })}>
            {step === 0 ? t('Проба пары', 'Try a capture') : step === 1
              ? t('Ловушка для короля', 'King trap') : t('Найти безопасный ход', 'Find a safe move')}
          </button>}
          {step === 1 && done && <div className="ct-actions">
            {frame.result !== 'missed' && <button onClick={() => journal.advance({...frame,result:'missed'})}>
              {t('Если конь промахнётся', 'Knight misses')}</button>}
            {frame.result !== 'escaped' && <button onClick={() => journal.advance({...frame,result:'escaped'})}>
              {t('Если ладья уйдёт', 'Rook escapes')}</button>}
            {frame.result !== 'taken' && <button onClick={() => journal.advance({...frame,result:'taken'})}>
              {t('Взятие', 'Successful capture')}</button>}
          </div>}
          {step >= 2 && !done && <button className="ct-text" onClick={() => journal.edit({retry:!retry})}>
            {retry ? t('К задаче', 'Show task') : t('Подсказка','Hint')}</button>}
          {done && step === 3 && <button className="ct-primary" onClick={() => m.openNewGame()}>
            {t('Новая партия','New game')}</button>}
          {done && step >= 2 && <button className="ct-text" onClick={() => {if (step === 3) journal.finish(); m.menu()}}>
            {t('В меню','Back to menu')}</button>}
        </>}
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
  const bottom = flipped ? 'black' : 'white'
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
          navigation={learning && <LessonNav game="paradox" ru={pref.ru} back={journal.canBack ? journal.back : undefined} restart={journal.restart} failed={journal.failed} leave={m.menu}/>}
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
              : learning && !done && from === undefined && (step === 0 || retry)
                ? [[square('e4'), square('c3'), square('e1'), square('e1')][step]]
                : []
          }
          danger={learning && step === 2 && done ? [square('e2'), square('h2')] : []}
          motion={last?.order.kind === 'move' && !(learning && frame.result === 'missed') ? [last.order] : []}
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
