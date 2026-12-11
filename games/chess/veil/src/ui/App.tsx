import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useRef, useState } from 'react'
import { initialPosition, name, opposite, sign, square, King } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { BoardTools, BotOptions, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { Page, L10n } from '@iva-games/chess-table/controls'
import { invite, read, write, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { areas, apply, create, moves, valid, validView, view } from '../core/veil'
import type { Command, End, Entry, State } from '../core/veil'
import { beginLesson, lessonHint, lessonMove, proceed } from './lesson'
import { theme } from './theme'

type Local = { state: State; mode: 'engine' | 'hotseat'; side: Side; level: number; seed: number; handoff: boolean }
const saveKey = 'iva-table.veil.local'
function readLocal() {
  const saved = read<Local | null>(saveKey, null)
  return saved && valid(saved.state) ? saved : null
}
const entry = create(initialPosition())
const roomParam = () => new URLSearchParams(location.search).has('room')

function historyText(log: Entry, t: L10n) {
  const from = log.from === undefined ? '…' : name(log.from)
  const to = log.to === undefined ? '…' : name(log.to)
  if (log.attempted !== undefined) return t('Пешка остановилась на ', 'Pawn stopped on ') + to
  if (log.loss) return (log.from === undefined && log.to === undefined ? '' : from + ' × ' + to + ' · ')
    + t('Снята фигура на ', 'Piece taken on ') + name(log.loss.at)
  if (log.from === undefined && log.to === undefined) return t('Ход скрыт туманом', 'Move hidden by fog')
  const rook = log.rook
  return from + ' → ' + to + (rook ? ' · ' + (rook.from === undefined ? '…' : name(rook.from))
    + ' → ' + (rook.to === undefined ? '…' : name(rook.to)) : '')
}
function conclusion(end: End, t: L10n) {
  switch (end.reason) {
    case 'king': return t('Взят король.', 'The king was captured.')
    case 'limit': return t('Сделано 240 ходов.', '240 moves completed.')
    case 'blocked': return t('Нет допустимых ходов и разведок.', 'No legal moves or scouts remain.')
    case 'agreement': return t('По соглашению.', 'By agreement.')
    case 'resign': return t('Соперник сдался.', 'The opponent resigned.')
  }
}

export function App() {
  const { pref, change, t } = usePreference(theme.id)
  const online = useRoom(theme.id, validView)
  const [page, setPage] = useState<Page>(() => roomParam() ? 'online' : 'menu')
  const [returnPage, setReturn] = useState<Page>(() => roomParam() ? 'online' : 'menu')
  const [local, setLocal] = useState(readLocal)
  const [lesson, setLesson] = useState(beginLesson)
  const [selected, setSelected] = useState<number>()
  const [recon, setRecon] = useState(false)
  const [promotion, setPromotion] = useState<Move[]>()
  const [flip, setFlip] = useState(false)
  const [lostSave, setLostSave] = useState(false)
  const [confirm, setConfirm] = useState<'new' | 'hotseat' | 'resign'>()
  const autostart = useRef(false)
  const heard = useRef('')
  const session = online.snapshot
  const side = page === 'online' && session ? session.side : page === 'local' && local
    ? local.mode === 'engine' ? local.side : local.state.position.turn : 'white'
  const state = page === 'lesson' ? lesson.state : local?.state ?? entry
  const active = page === 'local' || page === 'lesson' || page === 'online'
  const map = page === 'online' && session ? session.state : view(page === 'local' || page === 'lesson' ? state : entry, side)
  const blocked = page === 'local' && local?.mode === 'hotseat' && local.handoff
  const playable = active && !blocked && !map.end && map.turn === side
    && (page !== 'online' || (session?.status === 'playing' && !online.busy && online.error !== 'connection'))
  const last = map.log.at(-1)
  const castling = last?.rook?.from !== undefined && last.rook.to !== undefined
    ? [{ from: last.rook.from, to: last.rook.to }] : []
  const flipped = (side === 'black') !== flip
  const label = (seat: Side) => colorName(seat, t)
  const chooseFrom = playable && selected !== undefined && !recon && !promotion
    ? moves(map).filter(move => move.from === selected) : []
  const lessonMoves = lesson.step === 1 ? [square('e3')] : lesson.step === 4 ? [square('g7')] : []
  const targets = chooseFrom.map(move => move.to).filter(at => page !== 'lesson' || lessonMoves.includes(at))
  const opponentName = (c: Side) => {
    if (page === 'online' && session?.players[c]) return session.players[c]?.name
    if (page === 'local' && local?.mode === 'engine') return c === side ? t('Вы', 'You') : t('Движок', 'Engine') + ' ' + local.level
    return label(c)
  }
  const guestName = (c: Side) => label(c)
  const pendingLink = online.direct
  function go(next: Page) {
    setPage(next); setSelected(undefined); setRecon(false); setPromotion(undefined); setConfirm(undefined)
  }
  function save(next: Local) {
    setLocal(next)
    if (!write(saveKey, next)) setLostSave(true)
  }
  function enter(mode: Local['mode'], replacing = false) {
    if (!replacing && local && !local.state.end) { setConfirm(mode === 'engine' ? 'new' : 'hotseat'); return }
    unlockSound(pref.sound)
    save({ state: create(), mode, side: pref.side, level: pref.level, seed: crypto.getRandomValues(new Uint32Array(1))[0], handoff: false })
    setFlip(false); setReturn('local'); go('local')
  }
  async function connect(id?: string) {
    unlockSound(pref.sound)
    const joined = await online.connect(id, guestName(id === undefined ? 'white' : 'black'))
    if (joined) { setReturn('online'); go('online'); setFlip(false) }
  }
  useEffect(() => {
    if (pendingLink === null || online.seat?.roomId === pendingLink || autostart.current) return
    autostart.current = true
    void connect(pendingLink)
  // Run once for a fresh invitation. A known seat resumes through polling.
  }, [pendingLink, online.seat?.roomId])
  useEffect(() => {
    if (page !== 'local' || !local || local.mode !== 'engine' || local.state.end || local.state.position.turn === local.side) return
    const worker = new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' })
    const mapForBot = view(local.state, opposite(local.side))
    let open = true
    worker.onmessage = ({ data }: MessageEvent<Command | null>) => {
      if (!open || !data) return
      save({ ...local, state: apply(local.state, data, mapForBot.viewer) })
    }
    const timer = setTimeout(() => {
      worker.postMessage({ map: mapForBot, level: local.level, seed: (local.seed + mapForBot.ply * 961) >>> 0 })
    }, mapForBot.scout === null ? 340 : 85)
    return () => { open = false; clearTimeout(timer); worker.terminate() }
  // The snapshot used to create the worker fixes both the bot seat and the position.
  }, [page, local])
  useEffect(() => {
    const key = [page, session?.roomId, map.ply, map.scout, map.end?.reason, map.viewer, page === 'lesson' ? lesson.step : ''].join(':')
    if (heard.current && heard.current !== key && active && !blocked) {
      if (map.end) playSound(theme, 'result', pref.sound)
      else if (map.scout !== null && map.turn === map.viewer && (!last || key.split(':')[2] === heard.current.split(':')[2])) playSound(theme, 'ability', pref.sound)
      else if (last?.loss) playSound(theme, 'capture', pref.sound)
      else if (last?.to !== undefined || last?.from !== undefined) playSound(theme, 'move', pref.sound)
    }
    heard.current = key
    if (selected !== undefined && (map.turn !== side || map.end)) setSelected(undefined)
  }, [map.ply, map.scout, map.end, map.viewer, map.turn, pref.sound, last, active, blocked, lesson.step, page, session?.roomId, selected, side])

  function submit(command: Command) {
    unlockSound(pref.sound)
    setSelected(undefined); setPromotion(undefined); setRecon(false)
    if (page === 'lesson') { setLesson(current => lessonMove(current, command)); return }
    if (page === 'online') { void online.submit(command); return }
    if (!local) return
    const actor = command.kind === 'resign' && local.mode === 'engine' ? local.side : side
    const next = apply(local.state, command, actor)
    save({ ...local, state: next, handoff: local.mode === 'hotseat' && local.state.position.turn !== next.position.turn && !next.end })
  }
  function pick(at: number) {
    if (!playable) return
    unlockSound(pref.sound)
    if (recon) { submit({ kind: 'scout', center: at }); return }
    if (page === 'lesson' && ![1, 4].includes(lesson.step)) return
    if (targets.includes(at)) {
      const match = chooseFrom.filter(move => move.to === at)
      if (match.length > 1) setPromotion(match)
      else if (match[0]) submit({ kind: 'move', move: match[0] })
      return
    }
    if (page === 'lesson' && at !== lessonHint[lesson.step]) return
    setSelected((map.board[at] ?? 0) * sign(side) > 0 && selected !== at ? at : undefined)
  }

  const nav = () => { if (active) setReturn(page); go('menu') }
  const back = <button className="ct-text" onClick={() => go('menu')}>{t('Назад', 'Back')}</button>
  const hasOnline = !!online.seat && (!session || session.status !== 'finished')
  const continuing = returnPage === 'online' ? hasOnline : local && !local.state.end
  const otherContinue = returnPage !== 'online' && hasOnline
  const showError = online.error && <p role="alert">{networkError(online.error, t)}</p>
  const lessonText = [
    [t('Откройте участок', 'Open a sector'), t('У белой пешки e2 свободные диагонали, а прямо перед ней туман. Нажмите «Разведка», затем e4.', 'The pawn on e2 sees its diagonals. The way ahead is fogged. Choose Scout, then e4.')],
    [t('Конь на e4', 'Knight on e4'), t('Разведка открыла участок 3×3. Пешка не может идти вперёд на занятую клетку. Сыграйте e2–e3 в этот же ход.', 'The scout revealed a 3×3 sector. A pawn cannot advance onto an occupied square. Play e2–e3 on the same turn.')],
    [t('Ждём ответ', 'Wait for the reply'), t('Открытый участок виден после вашего хода. Он покажет и ответ чёрных, если тот попадёт в область.', 'The sector stays visible after your move. It also shows Black’s reply if it happens in the sector.')],
    [t('Участок погас', 'The sector faded'), t('Начался ваш ход. На e4 осталась отметка о коне. Она показывает последнее наблюдение. Четыре перемещения без разведки вернут заряд.', 'Your next turn began. The mark on e4 records the knight’s last sighting. Four moves without scouting restore one charge.')],
    [t('Возьмите короля', 'Capture the king'), t('На новой позиции ладья g1 видит короля на g7. Возьмите его. Шах объявлять не нужно.', 'In a new position, the rook on g1 sees the king on g7. Capture it to win.')],
    [t('Король взят', 'King captured'), t('Вы открыли сектор, выбрали ход по разведданным и взяли короля.', 'You revealed a sector, moved using your scouting information and captured a king.')],
  ][lesson.step]
  let panel
  if (page === 'menu') panel = <>
    <h1>{t('Найдите короля', 'Find the king')}</h1>
    <p>{t('Видно только то, что под ударом ваших фигур. Разведайте участок и сыграйте по открывшейся карте.', 'See the squares your pieces attack. Scout a sector, then move with what you discover.')}</p>
    <div className="ct-menu">
      {continuing && <button className="ct-primary" onClick={() => { unlockSound(pref.sound); go(returnPage === 'online' ? 'online' : 'local') }}><TableIcon name="start" />{t('Продолжить', 'Continue')}</button>}
      {otherContinue && <button onClick={() => { setReturn('online'); go('online') }}>{t('Вернуться в онлайн-комнату', 'Return to online room')}</button>}
      <button className={continuing ? '' : 'ct-primary'} onClick={() => go('new')}><TableIcon name="start" />{t('Новая партия', 'New game')}</button>
      <TutorialEntry game="veil" language={pref.ru ? 'ru' : 'en'} onStart={() => { unlockSound(pref.sound); setLesson(beginLesson()); setFlip(false); go('lesson') }}><TableIcon name="lesson" />{t('Обучение', 'Tutorial')}</TutorialEntry>
      <button onClick={() => go('friend')}><TableIcon name="friend" />{t('С другом', 'With a friend')}</button>
      <button onClick={() => go('settings')}><TableIcon name="settings" />{t('Настройки', 'Settings')}</button>
    </div>
    <button className="ct-text" onClick={() => go('help')}>{t('Правила', 'Rules')}</button>
  </>
  if (page === 'new') panel = <>
    <h2>{t('Новая партия', 'New game')}</h2><BotOptions t={t} pref={pref} change={change} />
    <div className="ct-menu"><button className="ct-primary" onClick={() => enter('engine')}>{t('Начать партию', 'Start game')}</button></div>{back}
  </>
  if (page === 'friend') panel = <>
    <h2>{t('С другом', 'With a friend')}</h2>
    <div className="ct-menu">
      <button className="ct-primary" disabled={online.busy} onClick={() => void connect()}>{t('Создать комнату', 'Create room')}</button>
      {online.seat && <button onClick={() => { setReturn('online'); go('online') }}>{t('Открыть прежнюю комнату', 'Open previous room')}</button>}
      <button onClick={() => enter('hotseat')}>{t('На одном устройстве', 'On one device')}</button>
    </div>{showError}{back}
  </>
  if (page === 'settings') panel = <>
    <h2>{t('Настройки', 'Settings')}</h2>
    <label className="ct-field">{t('Язык', 'Language')} <select value={pref.ru ? 'ru' : 'en'} onChange={event => change('ru', event.target.value === 'ru')}>
      <option value="ru">Русский</option><option value="en">English</option>
    </select></label>
    <label className="ct-field">{t('Доска', 'Board')} <select value={pref.three ? '3' : '2'} onChange={event => change('three', event.target.value === '3')}>
      <option value="3">3D</option><option value="2">2D</option>
    </select></label>
    <label><input type="checkbox" checked={pref.sound} onChange={event => change('sound', event.target.checked)} /> {t('Звук', 'Sound')}</label>
    <div>{back}</div>
  </>
  if (page === 'help') panel = <>
    <h2>{t('Правила «Завесы»', 'Veil rules')}</h2>
    <p>{t('Вы видите свои фигуры и все клетки под их ударом. Скользящая фигура видит до первой преграды. Метка в тумане показывает последнюю замеченную фигуру и номер хода.', 'See your pieces and every square they attack. Sliding vision reaches the first obstacle. A fog marker shows the figure last seen there and its move number.')}</p>
    <p>{t('Рокировка возможна с сохранившей права ладьёй по свободной линии, включая атакованные клетки. На проходе берут, только если видели начало и конец полного двойного шага. Превращение обычное.', 'Castle with an eligible rook along a clear path, including attacked squares. En passant requires seeing both ends of a full double step. Promotion works as usual.')}</p>
    <p>{t('Скрытая преграда останавливает пешку. Если пешка не сдвинулась, двойной шаг сохраняется. Ход расходуется в любом случае.', 'A hidden obstacle stops a pawn. When the pawn stays put, it retains its double step. The attempt spends your turn.')}</p>
    <p>{t('Два заряда. Один открывает 3×3 до начала вашего следующего хода. Четыре фактических перемещения без разведки возвращают заряд. Остановка без перемещения счёт не меняет.', 'Two charges. One opens a 3×3 sector until the start of your next turn. Four actual moves without scouting restore a charge. An attempt that stays put leaves that count unchanged.')}</p>
    <p>{t('Взятие короля выигрывает. Ничья наступает после 240 ходов, по соглашению или при отсутствии приказов и зарядов.', 'Capturing a king wins. The game draws after 240 moves, by agreement or when the player to move has neither an order nor a charge.')}</p>{back}
  </>
  if (page === 'lesson') panel = <>
    <h2>{lessonText[0]}</h2><p>{lessonText[1]}</p>
    {lesson.step === 0 && <button className="ct-primary veil-ability" onClick={() => setRecon(!recon)}>
      <span><TableIcon name="scout" />{recon ? t('Отменить выбор', 'Cancel selection') : t('Разведка', 'Scout')}</span> <b>{map.charges}/2</b>
    </button>}
    {lesson.step === 2 && <button className="ct-primary" onClick={() => setLesson(proceed(lesson))}>{t('Показать ответ чёрных', 'Show Black’s reply')}</button>}
    {lesson.step === 3 && <button className="ct-primary" onClick={() => setLesson(proceed(lesson))}>{t('Открыть позицию с королём', 'Open the king exercise')}</button>}
    {lesson.step === 5 && <button className="ct-primary" onClick={() => go(returnPage)}>{returnPage === 'menu' ? t('В меню', 'Back to menu') : t('К своей партии', 'Return to your game')}</button>}
  </>
  if ((page === 'local' || page === 'online') && (page !== 'online' || session?.status === 'playing' || session?.status === 'finished')) {
    const title = map.end ? map.end.winner ? label(map.end.winner) + t(' победили', ' win') : t('Ничья', 'Draw')
      : blocked ? t('Передайте устройство', 'Pass the device')
      : recon ? t('Центр разведки', 'Scout centre')
      : map.turn === side ? t('Ваш ход', 'Your move') : t('Ход соперника', 'Opponent’s move')
    const drawActor = page === 'local' && local?.mode === 'hotseat' ? map.turn : side
    panel = <>
      <h2>{title}</h2>
      {blocked && local ? <div className="ct-menu">
        <button className="ct-primary" onClick={() => save({ ...local, handoff: false })}>{t('Открыть карту', 'Open map')} · {label(side)}</button>
      </div> : null}
      {!blocked && map.end && <>
        <p>{conclusion(map.end, t)}</p>
        <div className="ct-menu">
          {page === 'online' ? <button className="ct-primary" disabled={online.busy || session?.rematch?.includes(side)} onClick={() => void online.submit({ kind: 'rematch' })}>
            {session?.rematch?.includes(side) ? t('Ждём соперника', 'Waiting for opponent') : t('Реванш', 'Rematch')}
          </button> : <button className="ct-primary" onClick={() => enter(local?.mode ?? 'engine', true)}>{t('Реванш', 'Rematch')}</button>}
        </div>
      </>}
      {!blocked && !map.end && <>
        {promotion ? <div className="ct-promotion" aria-label={t('Превращение', 'Promotion')}>
          {promotion.map(move => <button key={move.promotion} aria-label={pieceLabel(sign(side) * move.promotion!, pref.ru)} onClick={() => submit({ kind: 'move', move })}>
            <img src={imageUrl(theme, sign(side) * move.promotion!)} alt="" /></button>)}
        </div> : <p className={map.scout === null ? '' : 'veil-brief'}>
          {recon ? t('Выберите клетку. Откроется участок 3×3.', 'Choose a square to reveal its 3×3 sector.')
            : map.scout !== null && map.turn === side ? t('Участок открыт. Сделайте ход по этой карте.', 'Sector open. Move using this map.')
            : map.turn !== side ? t('Карта покажет только наблюдаемые действия.', 'Your map shows the actions you can observe.')
            : selected !== undefined ? t('Выберите клетку назначения.', 'Choose a destination.') : t('Выберите фигуру или разведайте участок.', 'Choose a piece or scout a sector.')}
        </p>}
        <button className={recon ? 'ct-primary veil-ability' : 'veil-ability'} disabled={!playable || !!promotion || map.charges < 1 || map.scout !== null}
          onClick={() => { setSelected(undefined); setRecon(!recon) }}>
          <span><TableIcon name="scout" />{recon ? t('Отменить выбор', 'Cancel selection') : t('Разведка', 'Scout')}</span> <b>{map.charges}/2</b>
        </button>
        {map.charges < 2 && <p className="veil-note">{t('До заряда', 'Next charge')} · {map.progress}/4</p>}
        {last?.attempted !== undefined && last.side === side && <p aria-live="polite">{historyText(last, t)}</p>}
      </>}
      {page === 'online' && showError}
      {!blocked && <details className="ct-details">
        <summary>{t('Действия партии', 'Match actions')}</summary>
        {page === 'online' && session && <InvitePanel url={invite(session.roomId)} t={t} />}
        {!map.end && <div className="ct-actions">
          <button onClick={() => setConfirm('resign')}>{t('Сдаться', 'Resign')}</button>
          {(page === 'online' || local?.mode === 'hotseat') && (map.drawOffer === opposite(drawActor)
            ? <button onClick={() => submit({ kind: 'accept-draw' })}>{t('Принять ничью', 'Accept draw')}</button>
            : <button disabled={!!map.drawOffer} onClick={() => submit({ kind: 'offer-draw' })}>{t('Предложить ничью', 'Offer draw')}</button>)}
        </div>}
      </details>}
      {!blocked && map.log.length > 0 && <details className="ct-details">
        <summary>{t('История', 'History')} · {map.ply}</summary>
        <ol>{map.log.map(log => <li key={log.ply}>{historyText(log, t)}</li>)}</ol>
      </details>}
    </>
  }
  if (page === 'online' && (!session || session.status === 'waiting')) panel = <>
    <h2>{session ? t('Ждём соперника', 'Waiting for opponent') : t('Комната «Завесы»', 'Veil room')}</h2>
    {session ? <InvitePanel url={invite(session.roomId)} t={t} />
      : <p>{online.busy || !online.error ? t('Подключаемся…', 'Connecting…') : networkError(online.error, t)}</p>}
    {session && showError}
    {!session && online.error && !online.seat && <button onClick={() => void connect(pendingLink ?? undefined)}>{t('Подключиться снова', 'Reconnect')}</button>}
    <div><button className="ct-text" onClick={() => { online.exit(); go('menu') }}>{t('В меню', 'Back to menu')}</button></div>
  </>
  if (confirm) panel = <>
    <h2>{confirm === 'resign' ? t('Сдаться?', 'Resign?') : t('Заменить текущую партию?', 'Replace the current game?')}</h2>
    <div className="ct-menu"><button className="ct-primary" onClick={() => {
      if (confirm === 'resign') { submit({ kind: 'resign' }); setConfirm(undefined) }
      else enter(confirm === 'new' ? 'engine' : 'hotseat', true)
    }}>{confirm === 'resign' ? t('Сдаться', 'Resign') : t('Начать новую партию', 'Start new game')}</button>
    <button onClick={() => setConfirm(undefined)}>{t('Отмена', 'Cancel')}</button></div>
  </>
  const cells = map.board.map((piece, at) => ({
    piece: piece ?? undefined, hidden: piece === null, ghost: map.memory[at]?.piece,
    tag: map.memory[at] ? String(map.memory[at]?.ply) : undefined,
  }))
  const bottom = flipped ? 'black' : 'white'
  const visibleFrom = last?.from !== undefined && last.to !== undefined ? [{ from: last.from, to: last.to }, ...castling] : castling
  const spotlight = page === 'lesson' ? recon ? square('e4') : selected !== undefined ? undefined : lessonHint[lesson.step] ?? undefined : undefined
  return <Table theme={theme} page={page}
    header={<Header title={t('Завеса', 'Veil')} t={t} pref={pref} change={change} menu={active ? nav : undefined} />}
    top={<><Player side={opposite(bottom)} title={opponentName(opposite(bottom)) ?? label(opposite(bottom))} active={active && !blocked && map.turn === opposite(bottom)} />
      <div className="veil-legend"><span><i className="watch" />{t('Обзор', 'Visible')}</span><span><i className="fog" />{t('Туман', 'Fog')}</span></div></>}
    bottom={<Player side={bottom} title={opponentName(bottom) ?? label(bottom)} active={active && !blocked && map.turn === bottom}>
      {active && !blocked && side === bottom && <span className="veil-charge" aria-label={t('Заряды разведки', 'Scout charges') + ' ' + map.charges}>
        <b aria-hidden="true">{'●'.repeat(map.charges) + '○'.repeat(2 - map.charges)}</b>
      </span>}
    </Player>}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setFlip(!flip)} />}
    board={blocked ? <div className="ct-stage"><div className="veil-private"><div /></div></div>
      : <Board id={theme.id} palette={theme.palette} cells={cells} ru={pref.ru} three={pref.three} flipped={flipped}
        lowAngle={pref.lowAngle} selected={selected} targets={targets} pickTile={recon}
        accent={map.scout !== null ? areas[map.scout] : spotlight === undefined ? [] : [spotlight]}
        danger={map.end?.reason === 'king' && last?.to !== undefined && Math.abs(last.loss?.piece ?? 0) === King ? [last.to] : []}
        marked={[last?.from, last?.to].filter((at): at is number => at !== undefined)}
        motion={visibleFrom} onPick={pick} onFail={() => change('three', false)} />}
    panel={<>{lostSave && <p role="alert">{t('Браузер не сохранил партию.', 'The browser could not save this game.')}</p>}{panel}</>}
  />
}
