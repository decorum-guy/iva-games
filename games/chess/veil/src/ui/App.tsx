import { LessonNav, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useMemo, useRef, useState } from 'react'
import { initialPosition, name, opposite, sign, square, King } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { BoardTools, BotOptions, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { Page, L10n } from '@iva-games/chess-table/controls'
import { invite, read, write, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { areas, apply, create, moves, valid, validView, view } from '../core/veil'
import type { Command, End, Entry, State } from '../core/veil'
import { first, lessonBoard, lessonHint, lessonMove, restore } from './lesson'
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
  const studying = page === 'lesson'
  const journal = useLessonJournal('veil', first, restore)
  const lesson = journal.frame
  const scene = useMemo(() => lessonBoard(lesson), [lesson])
  const [selected, setSelected] = useLessonField(journal, studying, 'selected', undefined)
  const [recon, setRecon] = useLessonField(journal, studying, 'recon', false)
  const [promotion, setPromotion] = useState<Move[]>()
  const [flip, setFlip] = useLessonField(journal, studying, 'flip', false)
  const [lostSave, setLostSave] = useState(false)
  const [confirm, setConfirm] = useState<'new' | 'hotseat' | 'resign'>()
  const autostart = useRef(false)
  const heard = useRef('')
  const session = online.snapshot
  const side = page === 'online' && session ? session.side : page === 'local' && local
    ? local.mode === 'engine' ? local.side : local.state.position.turn : 'white'
  const state = studying ? scene : local?.state ?? entry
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
  const targets = chooseFrom.map(move => move.to).filter(at => !studying || lesson.step === 4 || at === square('e3'))
  const opponentName = (c: Side) => {
    if (page === 'online' && session?.players[c]) return session.players[c]?.name
    if (page === 'local' && local?.mode === 'engine') return c === side ? t('Вы', 'You') : t('Движок', 'Engine') + ' ' + local.level
    return label(c)
  }
  const guestName = (c: Side) => label(c)
  const pendingLink = online.direct
  function go(next: Page) {
    if (!studying) { setSelected(undefined); setRecon(false) }
    setPage(next); setPromotion(undefined); setConfirm(undefined)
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
    if (!studying && selected !== undefined && (map.turn !== side || map.end)) setSelected(undefined)
  }, [map.ply, map.scout, map.end, map.viewer, map.turn, pref.sound, last, active, blocked, lesson.step, page, session?.roomId, selected, side])

  function submit(command: Command) {
    unlockSound(pref.sound)
    if (studying) {
      const next = lessonMove(lesson, command)
      if (next) journal.advance(next)
      else journal.edit({hint:true})
      return
    }
    setSelected(undefined); setPromotion(undefined); setRecon(false)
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
    if (studying && (lesson.compare || ![1, 4].includes(lesson.step))) {
      if (lesson.step === 0 && !lesson.compare) journal.edit({hint:true})
      return
    }
    if (targets.includes(at)) {
      const match = chooseFrom.filter(move => move.to === at)
      if (match.length > 1) setPromotion(match)
      else if (match[0]) submit({ kind: 'move', move: match[0] })
      return
    }
    if (studying && at !== lessonHint[lesson.step]) { journal.edit({hint:true}); return }
    if (studying) journal.edit({hint:false})
    setSelected((map.board[at] ?? 0) * sign(side) > 0 && selected !== at ? at : undefined)
  }

  const nav = () => { if (active && !studying) setReturn(page); go('menu') }
  const back = <button className="ct-text" onClick={() => go('menu')}>{t('Назад', 'Back')}</button>
  const hasOnline = !!online.seat && (!session || session.status !== 'finished')
  const continuing = returnPage === 'online' ? hasOnline : local && !local.state.end
  const otherContinue = returnPage !== 'online' && hasOnline
  const showError = online.error && <p role="alert">{networkError(online.error, t)}</p>
  const lessonText = [
    [t('Разглядите путь пешки','Check the pawn’s path'), recon
      ? t('Выберите центр так, чтобы участок 3 × 3 открыл обе клетки перед пешкой. После разведки останется ход.', 'Pick a centre that reveals both squares in front of the pawn in one 3 × 3 area. You’ll still get to move.')
      : t('Пешка видит наискось. Прямо впереди туман. Решите, пройдёт ли она на две клетки. Потратьте один из двух зарядов на разведку.', 'The pawn sees diagonally. Fog lies straight ahead. Can it advance two squares? Spend one of your two scout charges to find out.')],
    [t('Конь на e4', 'Knight on e4'), t('Конь закрывает второй шаг. Пешка берёт только наискось, а e3 свободна. Продвиньте пешку в этот же ход.',
      'The knight blocks the double step. Pawns only capture diagonally and e3 is clear. Advance the pawn on this same turn.')],
    [t('Ещё видно', 'Still in sight'), t('Пешка на e3. Участок останется видимым до конца ответа чёрных. Сравните, что запомнит доска, если конь останется или уйдёт.',
      'Your pawn reached e3. You can still see the area through Black’s reply. Compare what the board remembers if the knight stays or leaves.')],
    [t('Участок погас', 'The sector faded'), t('Чёрные сходили в тумане. Бледный конь и цифра 2 отмечают, где вы его видели на втором ходу. Он может уйти незаметно. Четыре своих хода с перемещением без разведки вернут заряд.',
      'Black moved in the fog. The faded knight and the 2 mark its last sighting on move two. It can slip away unseen. Four moves without scouting restore a charge if a piece actually moves each time.')],
    [t('Выиграйте одним ходом', 'Win in one move'), t('Новый пример. У белых снова два заряда, но ладья уже видит до первой преграды. Найдите победу без разведки.',
      'New position. White has two charges again, but the rook already sees up to its first blocker. Win without scouting.')],
    [t('Король взят', 'King captured'), t('Ладья дошла до g7 и сняла короля. В «Завесе» можно оставить своего короля под ударом, если успеете взять чужого первым.',
      'The rook reached g7 and captured the king. In Veil you can leave your own king under attack if you capture the other king first.')],
  ][lesson.step]
  const comparison = lesson.compare && {
    blind: [t('Наугад в туман', 'Into the fog'), t('Пешка шла на e4, но остановилась на e3. Второй шаг перекрыт, а кто мешает, по-прежнему неизвестно. Ход потрачен. Вернитесь и разведайте путь.',
      'The pawn tried for e4 but stopped on e3. Something blocked the second step, and its identity is still hidden. The turn is spent. Go back and scout.')],
    miss: [t('Часть пути скрыта', 'Part of the route is hidden'), t('Заряд потрачен, а весь путь проверить не удалось. За ход можно открыть только один участок. Вернитесь и попробуйте центр e4.',
      'You spent a charge without clearing the whole route. You can only scout once per turn. Go back and try centring on e4.')],
    escape: [t('След исчез', 'The trace is gone'), t('Вы успели увидеть, как конь покинул e4, но в тумане потеряли его из виду. На пустой e4 не осталось отметки. Вернитесь и сравните другой ответ.',
      'You saw the knight leave e4, then lost it in the fog. There’s no old mark on e4 because you saw it empty. Go back and compare the other reply.')],
    short: [t('Король ещё на доске', 'The king is still in play'), t('Ладья остановилась на другой клетке. Здесь шах не заставляет отвечать. Вернитесь и возьмите короля ходом ладьи.',
      'Your rook landed elsewhere. Check forces no reply in Veil. Go back and capture the king with your rook.')],
  }[lesson.compare]
  const help = [
    t('Нажмите «Разведка» и укажите e4. Тогда в поле зрения попадут и e3, и e4.', 'Choose Scout and tap e4 to see both e3 and e4.'),
    t('Белая пешка e2 не может взять коня прямо. Сделайте один шаг на e3.', 'The e2 pawn can’t capture straight ahead. Take one step to e3.'),
    '', '', t('Видимый король g7 стоит на одной линии с ладьёй g1. Возьмите его сразу.', 'The king on g7 is in line with your g1 rook. Capture it now.'),
  ][lesson.step]
  let panel
  if (page === 'menu') panel = <>
    <h1>{t('Найдите короля', 'Find the king')}</h1>
    <p>{t('Видно только то, что под ударом ваших фигур. Разведайте участок и сыграйте по открывшейся карте.', 'See the squares your pieces attack. Scout a sector, then move with what you discover.')}</p>
    <div className="ct-menu">
      {continuing && <button className="ct-primary" onClick={() => { unlockSound(pref.sound); go(returnPage === 'online' ? 'online' : 'local') }}><TableIcon name="start" />{t('Продолжить', 'Continue')}</button>}
      {otherContinue && <button onClick={() => { setReturn('online'); go('online') }}>{t('Вернуться в онлайн-комнату', 'Return to online room')}</button>}
      <button className={continuing ? '' : 'ct-primary'} onClick={() => go('new')}><TableIcon name="start" />{t('Новая партия', 'New game')}</button>
      <TutorialEntry game="veil" language={pref.ru ? 'ru' : 'en'} resume={journal.resume}
        onStart={() => { unlockSound(pref.sound); journal.begin(); go('lesson') }}>
        <TableIcon name="lesson" />{journal.resume ? t('Продолжить обучение','Resume tutorial') : t('Обучение', 'Tutorial')}</TutorialEntry>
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
    <small>{lesson.step < 4 ? t('1/2 · Путь в тумане','1/2 · Into the fog') : t('2/2 · Охота','2/2 · The hunt')} · {t('Белые','White')}</small>
    <h2>{comparison?.[0] ?? lessonText[0]}</h2><p role="status">{comparison?.[1] ?? (lesson.hint ? help : lessonText[1])}</p>
    {!comparison && <>
      {lesson.step === 0 && <>
        <button className="ct-primary veil-ability" onClick={() => recon ? journal.back() : journal.advance({step:0,recon:true,flip})}>
          <span><TableIcon name="scout" />{recon ? t('Отменить выбор', 'Cancel selection') : t('Разведка', 'Scout')}</span> <b>{map.charges}/2</b>
        </button>
        {!recon && <button className="ct-text" onClick={() => journal.advance({step:0,compare:'blind',flip})}>{t('А если пойти вслепую?', 'Try the double step blind')}</button>}
      </>}
      {lesson.step === 2 && <>
        <button className="ct-primary" onClick={() => journal.advance({...lesson,step:3})}>{t('Показать ответ чёрных', 'Show Black’s reply')}</button>
        <button className="ct-text" onClick={() => journal.advance({...lesson,step:3,compare:'escape'})}>{t('Если конь уйдёт', 'If the knight moves')}</button>
      </>}
      {lesson.step === 3 && <button className="ct-primary" onClick={() => journal.advance({step:4,flip})}>{t('Открыть позицию с королём', 'Open the king exercise')}</button>}
      {lesson.step === 4 && <button className="ct-text" onClick={() => journal.edit({hint:!lesson.hint})}>{lesson.hint ? t('К задаче','Show task') : t('Подсказка','Hint')}</button>}
      {lesson.step === 5 && <div className="ct-menu">
        <button className="ct-primary" onClick={() => {journal.finish(); go(returnPage)}}>{returnPage === 'menu' ? t('В меню', 'Back to menu') : t('К своей партии', 'Return to your game')}</button>
        <button onClick={() => go('new')}>{t('Новая партия','New game')}</button>
      </div>}
    </>}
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
  const spotlight = studying && !lesson.compare && selected === undefined && (lesson.step === 1 || lesson.hint)
    ? lessonHint[lesson.step] ?? undefined : undefined
  return <Table theme={theme} page={page}
    header={<Header navigation={studying && <LessonNav game="veil" ru={pref.ru} back={journal.canBack ? journal.back : undefined} restart={journal.restart} leave={nav} failed={journal.failed}/>}
      title={t('Завеса', 'Veil')} t={t} pref={pref} change={change} menu={active ? nav : undefined} />}
    top={<><Player side={opposite(bottom)} title={opponentName(opposite(bottom)) ?? label(opposite(bottom))} active={active && !blocked && map.turn === opposite(bottom)} />
      <div className="veil-legend"><span><i className="watch" />{t('Обзор', 'Visible')}</span><span><i className="fog" />{t('Туман', 'Fog')}</span></div></>}
    bottom={<Player side={bottom} title={opponentName(bottom) ?? label(bottom)} active={active && !blocked && map.turn === bottom}>
      {active && !blocked && side === bottom && <span className="veil-charge" aria-label={t('Заряды разведки', 'Scout charges') + ' ' + map.charges}>
        <b aria-hidden="true">{'●'.repeat(map.charges) + '○'.repeat(2 - map.charges)}</b>
      </span>}
    </Player>}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setFlip(!flip)} />}
    board={blocked ? <div className="ct-stage"><div className="veil-private"><div /></div></div>
      : <Board lesson={studying} id={theme.id} palette={theme.palette} cells={cells} ru={pref.ru} three={pref.three} flipped={flipped}
        lowAngle={pref.lowAngle} selected={selected} targets={targets} pickTile={recon}
        accent={map.scout !== null ? areas[map.scout] : spotlight === undefined ? [] : [spotlight]}
        danger={map.end?.reason === 'king' && last?.to !== undefined && Math.abs(last.loss?.piece ?? 0) === King ? [last.to] : []}
        marked={[last?.from, last?.to].filter((at): at is number => at !== undefined)}
        motion={visibleFrom} onPick={pick} onFail={() => change('three', false)} />}
    panel={<>{lostSave && <p role="alert">{t('Браузер не сохранил партию.', 'The browser could not save this game.')}</p>}{panel}</>}
  />
}
