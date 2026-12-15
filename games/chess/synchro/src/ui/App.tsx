import { LessonNav, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useMemo, useRef, useState } from 'react'
import { name, opposite, sign } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { BoardTools, BotOptions, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { L10n, Page } from '@iva-games/chess-table/controls'
import { invite, read, write, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { apply, canOrder, create, orders, valid, validView, view, weight } from '../core/synchro'
import type { Command, End, Order, Round, State } from '../core/synchro'
import { first, lessonChoice, restore, roundFor } from './lesson'
import { theme } from './theme'

type Local = { state: State; mode: 'engine' | 'hotseat'; side: Side; level: number; seed: number; covered: boolean }
const saveKey = 'iva-table.synchro.local'
const start = create()
const inbound = () => new URLSearchParams(location.search).has('room')
function localSave() {
  const saved = read<Local | null>(saveKey, null)
  return saved && valid(saved.state) ? saved : null
}
const compact = (order: Order | null) => order ? name(order.move.from) + ' → ' + name(order.move.to) : '—'
function endText(end: End, t: L10n) {
  switch (end.reason) {
    case 'king': return t('Один король пережил раунд.', 'One king survived the round.')
    case 'both-kings': return t('Оба короля погибли за один раунд.', 'Both kings fell in the same round.')
    case 'quiet': return t('50 раундов без взятия и без шага пешки.', '50 rounds without a capture or pawn move.')
    case 'repeat': return t('Третье повторение позиции.', 'The position occurred three times.')
    case 'bare': return t('На доске остались два короля.', 'Only the kings remain.')
    case 'blocked': return t('У обоих нет приказов.', 'Neither player has an order.')
    case 'resign': return t('Партия завершена сдачей.', 'The game ended by resignation.')
    case 'agreement': return t('По соглашению.', 'By agreement.')
  }
}

function Replay({ round, at, set, close, continueText, t, explanation }: {
  round: Round; at: number; set(at: number): void; close(): void; continueText: string; t: L10n; explanation?: string
}) {
  const max = round.ticks.length
  const stop = round.ticks[at - 1]
  function signal(order: Order | null) {
    return order?.mode === 'ambush' ? t('Засада', 'Ambush') + ' ' + compact(order) : compact(order)
  }
  return <>
    <h2>{at === 0 ? t('Приказы вскрыты', 'Orders revealed') : t('Такт', 'Tick') + ' ' + at + '/' + max}</h2>
    <div className="sync-tracks">
      <div aria-label={colorName('white', t)}>{signal(round.orders.white)}</div>
      <div aria-label={colorName('black', t)}>{signal(round.orders.black)}</div>
    </div>
    {explanation && <p role="status">{explanation}</p>}
    {!!stop?.clashes.length && <div className="sync-report" aria-live="polite">
      {stop.clashes.map((hit, i) => <div key={i}>{name(hit.at)} · {weight[Math.abs(hit.pieces[0])]} {t('против', 'against')} {weight[Math.abs(hit.pieces[1])]} · {hit.winner ? t('победитель остановился', 'winner stopped') : t('обе фигуры сняты', 'both pieces removed')}</div>)}
    </div>}
    {!stop?.clashes.length && !!stop?.captures.length && <p>{t('Взятие на', 'Capture on')} {stop.captures.map(c => name(c.at)).join(', ')}</p>}
    <div className="sync-ruler" aria-label={t('Такты раунда', 'Round ticks')}>
      {Array.from({ length: max + 1 }, (_, step) => <button key={step} onClick={() => set(step)}
        aria-current={at === step ? 'step' : undefined} aria-label={step ? t('Такт', 'Tick') + ' ' + step : t('Вскрытие', 'Reveal')}>{step || '◈'}</button>)}
    </div>
    <div className="ct-actions">
      {at < max && <button className="ct-primary" onClick={() => set(at + 1)}>{t('Следующий такт', 'Next tick')}</button>}
      <button className={at === max ? 'ct-primary' : 'ct-text'} onClick={close}>{continueText}</button>
    </div>
  </>
}

export function App() {
  const { pref, change, t } = usePreference(theme.id)
  const room = useRoom(theme.id, validView)
  const online = room.snapshot
  const [page, setPage] = useState<Page>(() => inbound() ? 'online' : 'menu')
  const [lastPage, setLastPage] = useState<Page>('menu')
  const [local, setLocal] = useState(localSave)
  const studying = page === 'lesson'
  const journal = useLessonJournal('synchro', first, restore)
  const { frame } = journal
  const { exercise } = frame
  const { after: lesson, order } = useMemo(() => roundFor(frame), [frame])
  const lessonDone = studying && frame.done
  const [selected, setSelected] = useLessonField(journal, studying, 'selected', undefined)
  const [gameDraft, setDraft] = useState<Order[]>()
  const draft = studying ? frame.tick === undefined && order ? [order] : undefined : gameDraft
  const [gameWatch, setWatch] = useState<{ round: Round; tick: number }>()
  const watch = !studying ? gameWatch : frame.tick === undefined || lessonDone ? undefined
    : {round:lesson.history[0], tick:frame.tick}
  const [flip, setFlip] = useLessonField(journal, studying, 'flip', false)
  const [confirm, setConfirm] = useState<Local['mode'] | 'resign'>()
  const [storageError, setStorageError] = useState(false)
  const opened = useRef(false)
  const marker = useRef('')
  const state = page === 'lesson' ? lesson : page === 'local' ? local?.state ?? start : start
  const side = page === 'online' && online ? online.side : page === 'local' && local
    ? local.mode === 'engine' ? local.side : canOrder(state, 'white') ? 'white' : 'black'
    : 'white'
  const map = page === 'online' && online ? online.state : view(state, side)
  const playing = ['online', 'lesson', 'local'].includes(page)
  const covered = page === 'local' && !!local?.covered
  const looking = page === 'lesson' ? lessonChoice(exercise) : undefined
  const active = playing && map.canOrder && !watch && !covered && (page !== 'lesson' || !lessonDone)
    && (page !== 'online' || online?.status === 'playing' && !room.busy && room.error !== 'connection')
  const candidates = active && selected !== undefined && !draft
    ? orders(map.position, side).filter(order => order.move.from === selected) : []
  const flipped = (side === 'black') !== flip
  function navigate(next: Page) {
    if (!studying) setSelected(undefined)
    setDraft(undefined); setWatch(undefined); setConfirm(undefined); setPage(next)
  }
  function save(next: Local) {
    setLocal(next)
    if (!write(saveKey, next)) setStorageError(true)
  }
  function launch(mode: Local['mode'], force = false) {
    if (!force && local && !local.state.end) { setConfirm(mode); return }
    unlockSound(pref.sound)
    save({ state: create(), mode, side: pref.side, level: pref.level, seed: crypto.getRandomValues(new Uint32Array(1))[0], covered: false })
    setLastPage('local'); setFlip(false); navigate('local')
  }
  async function connect(id?: string) {
    unlockSound(pref.sound)
    if (await room.connect(id, colorName(id ? 'black' : 'white', t))) {
      setLastPage('online'); setFlip(false); navigate('online')
    }
  }
  useEffect(() => {
    if (room.direct === null || room.seat?.roomId === room.direct || opened.current) return
    opened.current = true
    void connect(room.direct)
  }, [room.direct, room.seat?.roomId])
  useEffect(() => {
    if (page !== 'local' || !local || local.mode !== 'engine') return
    const mapForBot = view(local.state, opposite(local.side))
    if (!mapForBot.canOrder) return
    const worker = new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' })
    let open = true
    worker.onmessage = ({ data }: MessageEvent<Order | null>) => {
      if (!data || !open) return
      setLocal(current => {
        if (!current || current.seed !== local.seed || current.state.round !== local.state.round
          || !canOrder(current.state, mapForBot.viewer)) return current
        const next = { ...current, state: apply(current.state, data, mapForBot.viewer) }
        write(saveKey, next)
        return next
      })
    }
    const timer = setTimeout(() => {
      worker.postMessage({ map: mapForBot, level: local.level, seed: (local.seed + mapForBot.round * 961) >>> 0 })
    }, 420)
    return () => { open = false; clearTimeout(timer); worker.terminate() }
  }, [page, local?.state.round, local?.mode, local?.seed])
  useEffect(() => {
    const key = [page, online?.roomId, local?.seed, page === 'lesson' ? exercise : '', map.round].join(':')
    if (marker.current !== key && playing && !studying) {
      const current = map.history.at(-1), previous = marker.current.split(':')
      if (current && previous.slice(0, 4).join(':') === key.split(':').slice(0, 4).join(':') && Number(previous[4]) < map.round) {
        setWatch({ round: current, tick: 0 })
        setSelected(undefined); setDraft(undefined)
        playSound(theme, 'ability', pref.sound)
      }
    }
    marker.current = key
  }, [page, online?.roomId, local?.seed, playing, exercise, map.round, map.history, pref.sound])
  function submit(action: Command) {
    unlockSound(pref.sound)
    if (studying) {
      if (action.kind === 'order') {
        playSound(theme, 'ability', pref.sound)
        journal.advance({exercise, to:action.move.to, tick:0, flip})
      }
      return
    }
    setSelected(undefined); setDraft(undefined)
    if (page === 'online') { void room.submit(action); return }
    setLocal(current => {
      if (!current) return current
      const nextState = apply(current.state, action, side)
      const next = { ...current, state: nextState,
        covered: current.mode === 'hotseat' && nextState.round === current.state.round && action.kind === 'order' }
      write(saveKey, next)
      return next
    })
  }
  function pick(at: number) {
    if (!active) return
    unlockSound(pref.sound)
    const matching = candidates.filter(order => order.move.to === at)
    if (studying) {
      if (matching.length) journal.advance({ exercise, selected, to:at, flip })
      else if (draft) journal.back()
      else if (at === looking?.from) journal.edit({selected: selected === at ? undefined : at, hint:false})
      else journal.edit({hint:true})
      return
    }
    if (matching.length) { setDraft(matching); return }
    setDraft(undefined)
    if ((map.position.board[at] ?? 0) * sign(side) > 0 && (!looking || at === looking.from) && selected !== at) setSelected(at)
    else setSelected(undefined)
  }
  const who = (s: Side) => (page === 'online' ? online?.players[s]?.name : page === 'local' && local?.mode === 'engine'
    ? s === side ? t('Вы', 'You') : t('Движок', 'Engine') + ' ' + local.level : undefined) ?? colorName(s, t)
  const error = room.error && <p role="alert">{networkError(room.error, t)}</p>
  const back = <button className="ct-text" onClick={() => navigate('menu')}>{t('Назад', 'Back')}</button>
  const continueLocal = !!local && !local.state.end
  const continueOnline = !!room.seat && online?.status !== 'finished'
  const resume = lastPage === 'online' && continueOnline ? 'online' : continueLocal ? 'local' : continueOnline ? 'online' : undefined
  let panel
  if (page === 'menu') panel = <>
    <h1>{t('Сыграйте одновременно', 'Move at the same time')}</h1>
    <p>{t('Запечатайте приказ. Вскройте оба маршрута и перехватите чужой ход.', 'Seal an order. Reveal both routes and intercept your opponent.')}</p>
    <div className="ct-menu">
      {resume && <button className="ct-primary" onClick={() => { unlockSound(pref.sound); navigate(resume) }}><TableIcon name="start" />{t('Продолжить', 'Continue')}</button>}
      <button className={resume ? '' : 'ct-primary'} onClick={() => navigate('new')}><TableIcon name="start" />{t('Новая партия', 'New game')}</button>
      <TutorialEntry game="synchro" language={pref.ru ? 'ru' : 'en'} resume={journal.resume}
        onStart={() => { unlockSound(pref.sound); journal.begin(); navigate('lesson') }}>
        <TableIcon name="lesson" />{journal.resume ? t('Продолжить обучение','Resume tutorial') : t('Обучение', 'Tutorial')}</TutorialEntry>
      <button onClick={() => navigate('friend')}><TableIcon name="friend" />{t('С другом', 'With a friend')}</button>
      <button onClick={() => navigate('settings')}><TableIcon name="settings" />{t('Настройки', 'Settings')}</button>
    </div>
    <button className="ct-text" onClick={() => navigate('help')}>{t('Правила', 'Rules')}</button>
  </>
  if (page === 'new') panel = <><h2>{t('Новая партия', 'New game')}</h2><BotOptions t={t} pref={pref} change={change} />
    <div className="ct-menu"><button className="ct-primary" onClick={() => launch('engine')}>{t('Начать партию', 'Start game')}</button></div>{back}</>
  if (page === 'friend') panel = <><h2>{t('С другом', 'With a friend')}</h2><div className="ct-menu">
    <button className="ct-primary" disabled={room.busy} onClick={() => void connect()}>{t('Создать комнату', 'Create room')}</button>
    {room.seat && <button onClick={() => { setLastPage('online'); navigate('online') }}>{t('Открыть прежнюю комнату', 'Open previous room')}</button>}
    <button onClick={() => launch('hotseat')}>{t('На одном устройстве', 'On one device')}</button>
  </div>{error}{back}</>
  if (page === 'settings') panel = <><h2>{t('Настройки', 'Settings')}</h2>
    <label className="ct-field">{t('Язык', 'Language')} <select value={pref.ru ? 'ru' : 'en'} onChange={event => change('ru', event.target.value === 'ru')}>
      <option value="ru">Русский</option><option value="en">English</option></select></label>
    <label className="ct-field">{t('Доска', 'Board')} <select value={pref.three ? '3' : '2'} onChange={event => change('three', event.target.value === '3')}>
      <option value="3">3D</option><option value="2">2D</option></select></label>
    <label><input type="checkbox" checked={pref.sound} onChange={event => change('sound', event.target.checked)} /> {t('Звук', 'Sound')}</label><div>{back}</div></>
  if (page === 'help') panel = <><h2>{t('Правила «Синхрона»', 'Synchro rules')}</h2>
    <p>{t('Оба выбирают законную цель по одной исходной доске. Пока второй приказ не подтверждён, первый видит только его автор.', 'Both players choose a legal destination on the same board. Until both orders are locked, only the author sees the first order.')}</p>
    <p>{t('Пешка идёт в засаду по пустой диагонали, если её пересекает заявленный маршрут противника. Конь и обе фигуры рокировки приземляются на первом такте. Рокировка требует обычной безопасности. Взятия на проходе нет.', 'A pawn ambushes an empty diagonal if the declared opposing path includes it. Knights and both castling pieces land on the first tick. Castling uses normal king safety. There is no en passant.')}</p>
    <p>{t('На каждом такте фигуры идут вместе. Столкновение на клетке, обмен клетками и перехват у финиша решает вес: ферзь 9, ладья 5, слон и конь 3, король 2, пешка 1. Победитель останавливается. При равном весе снимают обе фигуры.', 'Pieces move together each tick. Shared destinations, exchanges and occupied endpoints use weight: queen 9, rook 5, bishop and knight 3, king 2, pawn 1. The winner stops. Equal pieces are both removed.')}</p>
    <p>{t('Раунд доигрывают после взятия короля. Выигрывает сторона с уцелевшим королём. Два погибших короля, два оставшихся короля, повтор трижды, 50 тихих раундов или отсутствие приказов у обоих дают ничью.', 'Resolve the whole round after a king falls. The surviving king wins. Two fallen kings, two kings remaining, threefold repetition, 50 quiet rounds or no orders for either player draw.')}</p>{back}</>
  if (page === 'online' && (!online || online.status === 'waiting')) panel = <>
    <h2>{online ? t('Ждём соперника', 'Waiting for opponent') : t('Комната «Синхрона»', 'Synchro room')}</h2>
    {online ? <InvitePanel url={invite(online.roomId)} t={t} /> : room.error ? error : <p>{t('Подключаемся…', 'Connecting…')}</p>}
    {!online && room.error && !room.seat && <button onClick={() => void connect(room.direct ?? undefined)}>{t('Подключиться снова', 'Reconnect')}</button>}
    <div><button className="ct-text" onClick={() => { room.exit(); navigate('menu') }}>{t('В меню', 'Back to menu')}</button></div>
  </>
  const ready = playing && (page !== 'online' || online && online.status !== 'waiting')
  if (ready && !watch) {
    const lessonIntro = page === 'lesson' && !map.end
    const title = lessonDone ? t('Урок завершён', 'Lesson complete') : map.end
      ? map.end.winner ? colorName(map.end.winner, t) + t(' победили', ' win') : t('Ничья', 'Draw')
      : covered ? t('Передайте устройство', 'Pass the device')
      : map.pending ? t('Приказ запечатан', 'Order sealed')
      : !map.canOrder ? t('Нет приказов', 'No orders')
      : lessonIntro ? exercise === 0 ? t('Пешка в засаде', 'Pawn ambush') : t('Два короля под ударом', 'Two kings in danger')
      : t('Выберите приказ', 'Choose your order')
    const learning = draft
      ? t('Это ваш приказ. Пока он открыт, его можно изменить. После подтверждения оба маршрута откроются вместе.',
        'This is your draft. You can still change it. After confirmation the two paths will be revealed together.')
      : frame.hint ? exercise === 0
        ? t('Чёрная ладья идёт по линии a. Выберите пешку b3 и пустую диагональ a4, чтобы поставить засаду на её пути.',
          'The black rook will travel down the a-file. Select b3 and the empty diagonal square a4 to set an ambush on its path.')
        : t('Белая ладья на h7 в одном шаге от короля h8. Прикажите ей взять его. Успеет ли чёрная ладья ответить?',
          'The h7 rook is one step from the king on h8. Order the capture. Will the black rook still get there in time?')
      : exercise === 0
        ? t('Спасите короля от ладьи на линии a. В засаде пешка идёт на пустую диагональ, только если через неё пройдёт соперник. Выберите пешку и место засады.',
          'Save your king from the rook on the a-file. A pawn can ambush an empty diagonal square. It moves only if the enemy’s path includes it. Pick the pawn and a spot.')
        : t('Новая позиция. Обе ладьи угрожают королям. Какой приказ позволит белым первыми взять короля? Хватит ли этого для победы?',
          'New position. Both rooks can take a king. Find the order that lets White’s rook get there first. Is that enough to win?')
    panel = <>
      <h2>{title}</h2>
      {covered && local ? <button className="ct-primary" onClick={() => save({ ...local, covered: false })}>{t('Открыть доску', 'Open board')} · {colorName(side, t)}</button>
        : lessonDone ? <p>{t('Ничья. Оба короля пали за один раунд. Для победы ваш король должен пережить весь раунд.',
          'Draw. Both kings fell in a single round. To win, your king must survive the entire round.')}</p>
        : map.end ? <p>{endText(map.end, t)}</p>
        : map.pending ? <p>{compact(map.pending)} · {t('Ждём второй приказ.', 'Waiting for the other order.')}</p>
        : lessonIntro ? <p role="status">{learning}</p>
        : <p>{map.canOrder ? t('Назначьте фигуру и клетку. Соперник увидит приказ после вскрытия.', 'Pick a piece and a square. The opponent sees your order after reveal.') : t('В этом раунде ваши фигуры остаются на месте.', 'Your pieces stay in place this round.')}</p>}
      {draft && <div className="sync-order"><b>{compact(draft[0])} {draft[0].mode === 'ambush' ? t(' · засада', ' · ambush') : ''}</b>
        {draft.length === 1 ? <button className="ct-primary" onClick={() => submit(draft[0])}>{t('Подтвердить приказ', 'Confirm order')}</button>
          : <div className="ct-promotion">{draft.map(order => <button key={order.move.promotion} aria-label={pieceLabel(sign(side) * order.move.promotion!, pref.ru)} onClick={() => setDraft([order])}>
            <img src={imageUrl(theme, sign(side) * order.move.promotion!)} alt="" /></button>)}</div>}
        <button className="ct-text" onClick={() => { if (studying) journal.back(); else { setDraft(undefined); setSelected(undefined) } }}>{t('Отмена', 'Cancel')}</button>
      </div>}
      {lessonIntro && !draft && <button className="ct-text" onClick={() => journal.edit({hint:!frame.hint})}>
        {frame.hint ? t('К задаче','Show task') : t('Подсказка','Hint')}</button>}
      {lessonDone && <div className="ct-menu">
        <button className="ct-primary" onClick={() => {journal.finish(); navigate(resume ?? 'menu')}}>
          {resume ? t('К своей партии', 'Return to your game') : t('В меню', 'Back to menu')}</button>
        <button onClick={() => navigate('new')}>{t('Новая партия','New game')}</button>
      </div>}
      {map.end && page !== 'lesson' && <button className="ct-primary" disabled={page === 'online' && (room.busy || online?.rematch?.includes(side))}
        onClick={() => page === 'online' ? void room.submit({ kind: 'rematch' }) : launch(local?.mode ?? 'engine', true)}>
        {page === 'online' && online?.rematch?.includes(side) ? t('Ждём соперника', 'Waiting for opponent') : t('Реванш', 'Rematch')}</button>}
      {!covered && page !== 'lesson' && <details className="ct-details">
        <summary>{t('Действия партии', 'Match actions')}</summary>
        {page === 'online' && online && <InvitePanel url={invite(online.roomId)} t={t} />}
        {!map.end && <div className="ct-actions">
          <button onClick={() => setConfirm('resign')}>{t('Сдаться', 'Resign')}</button>
          {(page === 'online' || local?.mode === 'hotseat') && (map.drawOffer === opposite(side)
            ? <button onClick={() => submit({ kind: 'accept-draw' })}>{t('Принять ничью', 'Accept draw')}</button>
            : <button disabled={!!map.drawOffer} onClick={() => submit({ kind: 'offer-draw' })}>{t('Предложить ничью', 'Offer draw')}</button>)}
        </div>}
      </details>}
      {!covered && page !== 'lesson' && !!map.history.length && <details className="ct-details">
        <summary>{t('Разбор раундов', 'Round replay')}</summary>
        <div className="ct-menu">{map.history.toReversed().map(round => <button key={round.no} onClick={() => setWatch({ round, tick: 0 })}>
          {t('Раунд', 'Round')} {round.no} · {compact(round.orders.white)} / {compact(round.orders.black)}</button>)}</div>
      </details>}
      {page === 'online' && error}
    </>
  }
  function explainTick(at: number) {
    if (exercise === 2) return at
      ? t('Слон и конь пришли на d5 вместе. У обоих вес 3, поэтому исчезли оба. Остались два короля, это ничья.',
        'Bishop and knight reached d5 together. Both weigh 3, so both vanished. With only kings left it’s a draw.')
      : t('Другой пример. Слон и конь целятся на d5. Один шаг слона и прыжок коня займут по одному такту. Оба весят 3.',
        'New example. Bishop and knight both aim for d5. The bishop’s step and the knight’s leap take one tick each. Both weigh 3.')
    if (frame.to !== lessonChoice(exercise).to) {
      if (at === watch?.round.ticks.length) return t('Ладья прошла до a1 и взяла короля. Ваш приказ не перекрыл ей дорогу. Попробуйте другой.',
        'The rook reached a1 and took your king. Your order left the route clear. Try another one.')
      if (exercise === 0) return order?.mode === 'ambush'
        ? t('Засада в стороне от пути ладьи. Пешка останется на месте, пока ладья идёт к королю.',
          'The ambush misses the rook’s path. The pawn stays put as the rook closes in.')
        : t('Пешка идёт прямо, а путь ладьи по линии a свободен. Проследите за ней до конца раунда.',
          'The pawn advances, leaving the a-file clear for the rook. Follow it to the end of the round.')
      return t('Белая ладья не нацелена на короля. Сравните оба пути по тактам. Успеет ли она помешать чёрным?',
        'White’s rook isn’t targeting the king. Compare the paths one tick at a time. Can it stop Black?')
    }
    if (exercise === 0) {
      if (!at) return t('Тактом здесь называют один одновременный шаг. Ладья пройдёт через a4, поэтому засада сработает. Ладья тяжелее пешки, но при столкновении остановится.',
        'A tick is one simultaneous step. The rook’s path crosses a4, triggering the ambush. The rook is heavier, but a collision stops it.')
      if (at === 1) return t('Пешка уже на a4. Ладья пока на a7. До конца раунда пешка удерживает цель, словно всё ещё движется.',
        'The pawn is already on a4. The rook has reached a7. The pawn holds its target until the round ends and still counts in a collision.')
      if (at === 4) return t('Ладья тяжелее пешки и берёт её. Победитель столкновения останавливается на a4. Белый король на a1 спасён.',
        'The heavier rook takes the pawn. Winning the collision stops the rook on a4, saving White’s king on a1.')
      return t('Ладья приближается. При столкновении сравнят вес пешки (1) и ладьи (5). У неподвижной с начала раунда фигуры такой защиты нет.',
        'The rook closes in. The collision will compare the pawn’s weight (1) to the rook’s (5). A piece that never moved gets no such protection.')
    }
    if (!at) return t('У белой ладьи один шаг, у чёрной семь. Итог подведём, когда завершатся оба пути.',
      'White’s rook has one step, Black’s has seven. The round ends only after both paths are complete.')
    if (at === 7) return t('Оба короля взяты за один раунд. Шесть тактов преимущества не принесли победы.',
      'Both kings fell in one round. White’s six-tick head start did not win the game.')
    return t('Чёрный король взят на первом такте. Приказ его ладьи по-прежнему действует. Проследите за ней до a1.',
      'Black’s king fell on the first tick. Its rook’s order still stands. Follow it down to a1.')
  }
  if (ready && watch) {
    const more = watch.tick < watch.round.ticks.length
    const missed = frame.to !== lessonChoice(exercise).to
    panel = <>
      <Replay round={watch.round} at={watch.tick} t={t} explanation={studying ? explainTick(watch.tick) : undefined}
        set={tick => {
          if (tick !== watch.tick) {
            unlockSound(pref.sound)
            playSound(theme, watch.round.ticks[tick - 1]?.captures.length ? 'capture' : 'move', pref.sound)
            if (studying) journal.advance({ ...frame, tick })
            else setWatch({ ...watch, tick })
          }
        }}
        continueText={!studying ? t('К партии', 'Back to match') : more ? t('К концу раунда','End of round')
          : missed ? t('Другой приказ','Try another order')
          : exercise !== 1 ? t('Позиция с двумя королями', 'Two-king exercise') : t('Показать результат', 'Show result')}
        close={() => {
          if (!studying) { setWatch(undefined); return }
          if (more) journal.advance({ ...frame, tick:watch.round.ticks.length })
          else if (missed) journal.advance({exercise,flip})
          else if (exercise === 1) journal.advance({...frame,done:true})
          else journal.advance({exercise:1,flip})
        }} />
      {studying && exercise === 0 && !missed && !more && <button className="ct-text"
        onClick={() => journal.advance({exercise:2, to:lessonChoice(2).to, tick:0, flip})}>
        {t('А если вес равен?', 'What if weights match?')}</button>}
    </>
  }
  if (confirm) panel = <><h2>{confirm === 'resign' ? t('Сдаться?', 'Resign?') : t('Заменить текущую партию?', 'Replace the current game?')}</h2>
    <div className="ct-menu"><button className="ct-primary" onClick={() => {
      if (confirm === 'resign') { submit({ kind: 'resign' }); setConfirm(undefined) }
      else launch(confirm, true)
    }}>{confirm === 'resign' ? t('Сдаться', 'Resign') : t('Начать новую партию', 'Start new game')}</button>
    <button onClick={() => setConfirm(undefined)}>{t('Отмена', 'Cancel')}</button></div></>
  const tick = watch?.round.ticks[(watch?.tick ?? 0) - 1]
  const board = tick?.board ?? watch?.round.initial ?? map.position.board
  const paths = tick?.remaining ?? watch?.round.paths
  const indicate = draft?.[0].move ?? map.pending?.move
  const marks = tick?.clashes.map(hit => hit.at)
  const bottom = flipped ? 'black' : 'white'
  return <Table theme={theme} page={page}
    header={<Header navigation={studying && <LessonNav game="synchro" ru={pref.ru} back={journal.canBack ? journal.back : undefined} restart={journal.restart} leave={() => navigate('menu')} failed={journal.failed}/>}
      title={t('Синхрон', 'Synchro')} t={t} pref={pref} change={change} menu={playing ? () => { if (page !== 'lesson') setLastPage(page); navigate('menu') } : undefined} />}
    top={<><Player side={opposite(bottom)} title={who(opposite(bottom))} active={active && side !== bottom} />
      {playing && <span className="sync-round">{t('Раунд', 'Round')} {watch?.round.no ?? map.round + Number(!map.end)}</span>}</>}
    bottom={<Player side={bottom} title={who(bottom)} active={active && side === bottom} />}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setFlip(!flip)} />}
    board={covered ? <div className="ct-stage sync-curtain" aria-label={t('Приказ закрыт', 'Order concealed')} />
      : <Board lesson={studying} id={theme.id} palette={theme.palette} cells={board.map((piece, at) => {
        const clash = tick?.clashes.find(hit => hit.at === at)
        if (!clash) return { piece }
        const [white, black] = clash.pieces.map(p => weight[Math.abs(p)])
        return { piece, tag: white + '×' + black, tagStyle: 'score',
          tagLabel: white + t(' против ', ' against ') + black }
      })} ru={pref.ru} three={pref.three} flipped={flipped} lowAngle={pref.lowAngle} selected={selected}
      targets={candidates.map(order => order.move.to)} marked={paths?.black.flat()}
      accent={paths?.white.flat() ?? (indicate ? [indicate.from, indicate.to] : looking && (exercise === 0 || frame.hint) && selected === undefined && !lessonDone ? [looking.from] : [])}
      danger={marks} motion={tick?.steps} onPick={pick} onFail={() => change('three', false)} />}
    panel={<>{storageError && <p role="alert">{t('Браузер не сохранил партию.', 'The browser could not save this game.')}</p>}{panel}
    </>} />
}
