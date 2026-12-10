import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useMemo, useRef, useState } from 'react'
import { King, name, opposite, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl } from '@iva-games/chess-table/board'
import { BoardTools, BotOptions, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { Page } from '@iva-games/chess-table/controls'
import { invite, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { checked, create, isLight, moves, play, reach, valid } from '../core/rules'
import type { Command } from '../core/rules'
import { endText, entryText, formText, pieceName } from './description'
import { advanceLesson, lessonView, startExercise } from './lesson'
import { theme } from './theme'
import { useLocalGame } from './useLocalGame'
import type { Mode } from './useLocalGame'

const entry = create()
const firstPage = (): Page => new URLSearchParams(location.search).has('room') ? 'online' : 'menu'

export function App() {
  const { pref, change, t } = usePreference(theme.id)
  const online = useRoom(theme.id, valid)
  const [page, setPage] = useState(firstPage)
  const [lastGame, setLastGame] = useState<'local' | 'online'>(() => firstPage() === 'online' ? 'online' : 'local')
  const [confirm, setConfirm] = useState<'resign' | Mode>()
  const local = useLocalGame(page === 'local' && !confirm)
  const [lesson, setLesson] = useState(startExercise)
  const [selected, setSelected] = useState<number>()
  const [promotion, setPromotion] = useState<Move[]>()
  const [inspect, setInspect] = useState(false)
  const [preview, setPreview] = useState<Move>()
  const [invalid, setInvalid] = useState(false)
  const [rotate, setRotate] = useState(false)
  const joined = useRef<string | undefined>(undefined)
  const session = online.snapshot
  const roomReady = !!session && session.roomId === online.seat?.roomId
  const state = page === 'online' ? (roomReady ? session.state : entry)
    : page === 'lesson' ? lesson.state : page === 'local' ? local.game?.state ?? entry : entry
  const { position, end, log } = state
  const board = position.board
  const active = page === 'online' || page === 'lesson' || page === 'local'
  const actor = page === 'online' ? session?.side ?? 'white'
    : page === 'local' && local.game?.mode === 'engine' ? local.game.side : position.turn
  const canAct = active && !end && !confirm && position.turn === actor
    && (page !== 'online' || (roomReady && session.status === 'playing' && !online.busy && !['connection','protocolMismatch','roomMissing','notYourSeat'].includes(online.error)))
  const exercise = lessonView(lesson, t)
  const legal = useMemo(() => active && !end ? moves(state) : [], [active, end, state])
  const choices = !canAct || selected === undefined ? [] : legal.filter(move => move.from === selected
    && (page !== 'lesson' || (move.from === exercise.from && move.to === exercise.to)))
  const targets = [...new Set(choices.map(move => move.to))]
  const last = log.at(-1)
  const inCheck = checked(position)
  const flippedBySeat = page === 'online' ? actor === 'black' : page === 'local' && local.game?.mode === 'engine' && actor === 'black'
  const flipped = flippedBySeat !== rotate
  const bottom = flipped ? 'black' : 'white'

  function clearSelection() {
    setSelected(undefined); setPromotion(undefined); setPreview(undefined); setInspect(false); setInvalid(false)
  }
  function visit(next: Page) {
    clearSelection(); setConfirm(undefined); setPage(next)
    if (next === 'online' || next === 'local') setLastGame(next)
  }
  function enter(mode: Mode, replace = false) {
    if (!replace && local.game && !local.game.state.end) { setConfirm(mode); return }
    unlockSound(pref.sound); online.exit()
    local.start(mode, pref.side, pref.level)
    setRotate(false); visit('local')
  }
  async function connect(id?: string) {
    unlockSound(pref.sound)
    if (await online.connect(id, colorName(id === undefined ? 'white' : 'black', t))) {
      setRotate(false); visit('online')
    }
  }
  useEffect(() => {
    const id = online.direct
    if (!id || id === online.seat?.roomId || joined.current === id) return
    joined.current = id
    void connect(id)
  }, [online.direct, online.seat?.roomId])

  const matchKey = page === 'online' ? session?.roomId : page === 'lesson' ? String(lesson.index) : local.game?.id
  const soundKey = [page, matchKey].join('/')
  const previous = useRef({ key: soundKey, ply: state.ply, ended: !!end })
  useEffect(() => {
    const prior = previous.current
    if (active && prior.key === soundKey) {
      if (!prior.ended && end) playSound(theme, 'result', pref.sound)
      else if (state.ply > prior.ply && last) {
        const cue = last.captured ? 'capture' : isLight(last.move.from) !== isLight(last.move.to) ? 'ability' : 'move'
        playSound(theme, cue, pref.sound)
      }
    }
    previous.current = { key: soundKey, ply: state.ply, ended: !!end }
    clearSelection()
  }, [soundKey, state.ply, !!end])
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { clearSelection(); setConfirm(undefined) }
    }
    document.addEventListener('keydown', cancel)
    return () => document.removeEventListener('keydown', cancel)
  }, [])
  function submit(command: Command, seat: Side = actor) {
    unlockSound(pref.sound); clearSelection()
    if (page === 'online') void online.submit(command)
    else if (page === 'lesson' && command.kind === 'move') setLesson(old => advanceLesson(old, command.move))
    else if (page === 'local') local.submit(command, seat)
  }
  function chooseMove(move: Move) {
    if (inspect && preview !== move) { setPreview(move); setPromotion(undefined); return }
    submit({ kind: 'move', move })
  }
  function pick(at: number) {
    if (!canAct || (page === 'lesson' && exercise.done)) return
    unlockSound(pref.sound); setInvalid(false)
    if (selected === at) { clearSelection(); return }
    if (promotion) return
    if (targets.includes(at)) {
      const match = choices.filter(m => m.to === at)
      if (match.length > 1) setPromotion(match)
      else chooseMove(match[0])
    } else if (board[at] * sign(actor) > 0 && (page !== 'lesson' || exercise.from === at)) {
      setSelected(at); setPreview(undefined)
    } else {
      setInvalid(true)
    }
  }
  const previewPosition = preview ? play(position, preview) : undefined
  const highlight = preview && previewPosition ? reach(previewPosition.board, preview.to)
    : page === 'lesson' && !exercise.done ? (selected === undefined ? [exercise.from!] : [exercise.to!]) : []
  const cells = board.map((piece, at) => ({
    piece, tag: targets.includes(at) ? isLight(at) ? '○' : '◆' : undefined,
  }))
  const motion = last ? [last.move] : []
  if (last && Math.abs(last.piece) === King && Math.abs(last.move.from - last.move.to) === 2) {
    const row = last.move.from & ~7
    motion.push({ from: row + (last.move.to > last.move.from ? 7 : 0), to: (last.move.from + last.move.to) / 2 })
  }
  const hasOnline = !!online.seat && (!roomReady || session.status !== 'finished')
  const hasLocal = !!local.game && !local.game.state.end
  const resume = lastGame === 'online' && hasOnline ? 'online' : hasLocal ? 'local' : hasOnline ? 'online' : undefined
  const back = <button className="ct-text" onClick={() => visit('menu')}>{t('Назад', 'Back')}</button>
  const netError = online.error && <p role="alert">{networkError(online.error, t)}</p>
  const label = (side: Side) => colorName(side, t)
  const playerName = (side: Side) => page === 'online' && roomReady ? session.players[side]?.name ?? label(side)
    : page === 'local' && local.game?.mode === 'engine' ? (side === actor ? t('Вы', 'You') : t('Движок', 'Engine') + ' ' + local.game.level)
    : label(side)
  const formLegend = <div className="tf-form-key">{t('○ светлая · ◆ тёмная', '○ light · ◆ dark')}</div>
  const formGuide = selected === undefined ? null : <div className="tf-forms">
    <strong>{pieceName(board[selected], t)} · {name(selected)} <span aria-label={isLight(selected) ? t('Светлая форма', 'Light form') : t('Тёмная форма', 'Dark form')}>{isLight(selected) ? '○' : '◆'}</span></strong>
    <div><b>○</b> {formText(board[selected], true, t)}</div>
    <div><b>◆</b> {formText(board[selected], false, t)}</div>
  </div>
  function menu() {
    return <>
      <h1>{t('Двуликие', 'Two-Faced')}</h1>
      <p>{t('Цвет клетки меняет ход фигуры. Конь прыгает со светлой и бьёт по прямой с тёмной.', 'The square changes the piece. A knight leaps from light and strikes straight from dark.')}</p>
      <div className="ct-menu">
        {resume && <button className="ct-primary" onClick={() => { unlockSound(pref.sound); visit(resume) }}><TableIcon name="start" />{t('Продолжить', 'Continue')}</button>}
        <button className={resume ? '' : 'ct-primary'} onClick={() => visit('new')}><TableIcon name="start" />{t('Новая партия', 'New game')}</button>
        <TutorialEntry game="two-faced" language={pref.ru ? 'ru' : 'en'} onStart={() => { unlockSound(pref.sound); setLesson(startExercise()); setRotate(false); visit('lesson') }}><TableIcon name="lesson" />{t('Обучение', 'Tutorial')}</TutorialEntry>
        <button onClick={() => visit('friend')}><TableIcon name="friend" />{t('С другом', 'With a friend')}</button>
        <button onClick={() => visit('settings')}><TableIcon name="settings" />{t('Настройки', 'Settings')}</button>
        {local.game && (local.game.state.end || resume === 'online') && <button onClick={() => visit('local')}>{local.game.state.end ? t('Последняя партия', 'Last game') : t('К игре на устройстве', 'Open local game')}</button>}
        {hasOnline && resume !== 'online' && <button onClick={() => visit('online')}>{t('Вернуться в онлайн-комнату', 'Return to online room')}</button>}
      </div>
      <button className="ct-text" onClick={() => visit('help')}>{t('Правила', 'Rules')}</button>
    </>
  }
  function help() {
    return <>
      <h2>{t('Правила', 'Rules')}</h2>
      <p>{t('Ход выбирают по форме на исходной клетке. После хода фигура атакует из формы клетки назначения. Выигрывает тот, кто поставил мат.', 'Move using the form of the starting square. From its destination the piece attacks using its new form. Checkmate wins.')}</p>
      {Array.from({ length: 6 }, (_, index) => <details className="ct-details" key={index}>
        <summary>{pieceName(index + 1, t)}</summary><p>○ {formText(index + 1, true, t)}<br/>◆ {formText(index + 1, false, t)}</p>
      </details>)}
      <p>{t('Чёрные начинают с королём на d8 и ферзём на e8. Пешки ходят на одну клетку. На последней горизонтали выберите ферзя, ладью, слона или коня.', 'Black starts with the king on d8 and queen on e8. Pawns move one square. On the last rank, choose a queen, rook, bishop or knight.')}</p>
      <p>{t('При рокировке король, сохранивший право с угловой ладьёй, проходит две клетки. Путь между фигурами свободен, а клетки начала, прохода и финиша короля безопасны. У чёрных король идёт с d8 на b8 или f8.', 'To castle, the unmoved king takes two steps toward its eligible corner rook. Squares between them must be clear and the king must be safe before, during and after the move. Black castles from d8 to b8 or f8.')}</p>
      <p>{t('Пат, два короля, третье повторение или сто полуходов без хода пешкой и взятия дают ничью. Участники могут договориться о ничьей или сдаться.', 'Stalemate, two bare kings, the third repetition or one hundred plies without a pawn move or capture draw the game. Players may agree a draw or resign.')}</p>
      {back}
    </>
  }
  function matchPanel() {
    const hotseat = page === 'local' && local.game?.mode === 'hotseat'
    const title = end ? end.winner ? label(end.winner) + t(' победили', ' win') : t('Ничья', 'Draw')
      : hotseat ? t('Ходят ', 'To move · ') + label(position.turn).toLocaleLowerCase(pref.ru ? 'ru' : 'en')
      : actor === position.turn ? t('Ваш ход', 'Your move') : t('Ход соперника', 'Opponent’s move')
    const drawActor = hotseat && state.drawOffer ? opposite(state.drawOffer) : actor
    const actionDisabled = page === 'online' && (online.busy || online.error === 'connection')
    return <>
      <h2>{title}</h2>
      {end ? <>
        <p>{endText(end, t)}</p>
        <div className="ct-menu">
          {page === 'online' ? <button className="ct-primary" disabled={actionDisabled || session?.rematch?.includes(actor)} onClick={() => void online.submit({ kind: 'rematch' })}>
            {session?.rematch?.includes(actor) ? t('Ждём соперника', 'Waiting for opponent') : t('Реванш', 'Rematch')}
          </button> : <button className="ct-primary" onClick={() => enter(local.game?.mode ?? 'engine', true)}>{t('Реванш', 'Rematch')}</button>}
        </div>
      </> : <>
        {inCheck && <p className="tf-hint" role="status">{t('Шах.', 'Check.')}</p>}
        {local.failed && page === 'local' && <p role="alert">{t('Движок прервал поиск.', 'Engine search interrupted.')} <button onClick={local.retry}>{t('Повторить', 'Retry')}</button></p>}
        {canAct && !promotion && <p className="tf-hint">{preview ? name(preview.to) + ' · ' + pieceName(preview.promotion ?? board[preview.from], t)
          + ' · ' + formText(preview.promotion ?? board[preview.from], isLight(preview.to), t)
          : selected !== undefined ? targets.length ? t('Выберите цель. Метка показывает будущую форму.', 'Choose a destination. Its mark shows the next form.')
          : t('У этой фигуры нет законного хода.', 'This piece has no legal move.') : t('Выберите фигуру.', 'Choose a piece.')}</p>}
        {formGuide}
        {promotion && <div className="ct-promotion" aria-label={t('Превращение', 'Promotion')}>
          {promotion.map(move => <button key={move.promotion} aria-label={pieceName(move.promotion!, t)}
            title={formText(move.promotion!, isLight(move.to), t)} onClick={() => chooseMove(move)}>
            <img src={imageUrl(theme, sign(actor) * move.promotion!)} alt=""/></button>)}
        </div>}
        {selected !== undefined && <div className="ct-actions">
          {preview ? <button className="ct-primary" onClick={() => submit({kind: 'move', move: preview})}>{t('Сыграть', 'Play')} {name(preview.to)}</button>
            : !promotion && <button aria-pressed={inspect} onClick={() => { setInspect(!inspect); setInvalid(false) }}>
              {inspect ? t('Выйти из просмотра', 'Exit preview') : t('Посмотреть будущий удар', 'Preview next attack')}</button>}
          <button onClick={clearSelection}>{t('Отмена', 'Cancel')}</button>
        </div>}
        {preview && <p>{t('Отмечены клетки под ударом на доске после этого хода.', 'Highlighted squares show the piece’s attacks after this move.')}</p>}
        {state.drawOffer && <p role="status">{label(state.drawOffer)} {t('предлагают ничью.', 'offer a draw.')}</p>}
      </>}
      {page === 'online' && netError}
      <details className="ct-details">
        <summary>{t('Действия партии', 'Match actions')}</summary>
        {page === 'online' && roomReady && <InvitePanel t={t} url={invite(session.roomId)} />}
        {!end && <div className="ct-actions">
          <button disabled={actionDisabled} onClick={() => { clearSelection(); setConfirm('resign') }}>{t('Сдаться', 'Resign')}</button>
          {state.drawOffer === opposite(drawActor)
            ? <button disabled={actionDisabled} onClick={() => submit({ kind: 'accept-draw' }, drawActor)}>{t('Принять ничью', 'Accept draw')}</button>
            : <button disabled={actionDisabled || !!state.drawOffer} onClick={() => submit({ kind: 'offer-draw' })}>{t('Предложить ничью', 'Offer draw')}</button>}
        </div>}
      </details>
      {!!log.length && <details className="ct-details tf-history"><summary>{t('История', 'History')} · {state.ply}</summary>
        <ol>{log.map(e => <li key={e.ply}>{entryText(e, t)}</li>)}</ol>
      </details>}
    </>
  }

  let panel
  switch (page) {
    case 'menu': panel = menu(); break
    case 'help': panel = help(); break
    case 'new': panel = <>
      <h2>{t('Новая партия', 'New game')}</h2><BotOptions t={t} pref={pref} change={change}/>
      <div className="ct-menu"><button className="ct-primary" onClick={() => enter('engine')}>{t('Начать партию', 'Start game')}</button></div>{back}
    </>; break
    case 'friend': panel = <>
      <h2>{t('С другом', 'With a friend')}</h2>
      <div className="ct-menu"><button className="ct-primary" disabled={online.busy} onClick={() => void connect()}>{t('Создать комнату', 'Create room')}</button>
        <button onClick={() => enter('hotseat')}>{t('На одном устройстве', 'On one device')}</button>
        {online.seat && <button onClick={() => visit('online')}>{t('Открыть прежнюю комнату', 'Open previous room')}</button>}
      </div>{netError}{back}
    </>; break
    case 'settings': panel = <>
      <h2>{t('Настройки', 'Settings')}</h2>
      <label className="ct-field">{t('Язык', 'Language')} <select value={pref.ru ? 'ru' : 'en'} onChange={e => change('ru', e.target.value === 'ru')}>
        <option value="ru">Русский</option><option value="en">English</option></select></label>
      <label className="ct-field">{t('Доска', 'Board')} <select value={pref.three ? '3' : '2'} onChange={e => change('three', e.target.value === '3')}>
        <option value="2">2D</option><option value="3">3D</option></select></label>
      <label><input type="checkbox" checked={pref.sound} onChange={e => change('sound', e.target.checked)} /> {t('Звук', 'Sound')}</label>
      <div>{back}</div>
    </>; break
    case 'lesson': panel = <>
      <h2>{exercise.title}</h2><p aria-live="polite">{exercise.text}</p>
      {formGuide}
      {selected !== undefined && <button className="ct-text" onClick={clearSelection}>{t('Отмена', 'Cancel')}</button>}
      {exercise.done && <button className="ct-primary" onClick={() => {
        if (!exercise.final) { clearSelection(); setLesson(startExercise(lesson.index + 1)) }
        else if (resume) visit(resume)
        else enter('engine')
      }}>{exercise.final ? resume ? t('К своей партии', 'Return to game') : t('Начать партию', 'Start game') : t('Следующий этюд', 'Next exercise')}</button>}
    </>; break
    case 'online':
      if (!roomReady || session.status === 'waiting') {
        panel = <>
          <h2>{roomReady ? t('Ждём соперника', 'Waiting for opponent') : t('Подключение к комнате', 'Joining room')}</h2>
          {roomReady && <InvitePanel url={invite(session.roomId)} t={t}/>}
          {netError}
          {!roomReady && online.error && !online.seat && <button disabled={online.busy} onClick={() => void connect(online.direct ?? undefined)}>{t('Подключиться снова', 'Reconnect')}</button>}
          <button className="ct-text" onClick={() => { online.exit(); visit('menu') }}>{t('В меню', 'Back to menu')}</button>
        </>
        break
      }
      panel = matchPanel(); break
    case 'local': panel = matchPanel(); break
  }
  if (confirm) panel = <>
    <h2>{confirm === 'resign' ? t('Сдаться?', 'Resign?') : t('Заменить текущую партию?', 'Replace the current game?')}</h2>
    <div className="ct-menu"><button className="ct-primary" onClick={() => {
      if (confirm === 'resign') { submit({ kind: 'resign' }); setConfirm(undefined) }
      else enter(confirm, true)
    }}>{confirm === 'resign' ? t('Сдаться', 'Resign') : t('Начать новую партию', 'Start new game')}</button>
      <button onClick={() => setConfirm(undefined)}>{t('Отмена', 'Cancel')}</button>
    </div>
  </>
  return <Table theme={theme} page={page}
    header={<Header title={t('Двуликие', 'Two-Faced')} t={t} pref={pref} change={change}
      menu={active ? () => { if (page === 'online') online.exit(); visit('menu') } : undefined}/>}
    top={<><Player side={opposite(bottom)} title={playerName(opposite(bottom))} active={active && !end && position.turn === opposite(bottom)}/>
      {active && formLegend}</>}
    bottom={<Player side={bottom} title={playerName(bottom)} active={active && !end && position.turn === bottom}/>}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setRotate(!rotate)}/>}
    board={<Board id={theme.id} palette={theme.palette} cells={cells} ru={pref.ru}
      three={pref.three} flipped={flipped} lowAngle={pref.lowAngle} selected={selected} targets={targets}
      accent={highlight} danger={inCheck ? [board.indexOf(sign(position.turn) * King)] : []}
      marked={last ? [last.move.from, last.move.to] : []} motion={motion} onPick={pick} onFail={() => change('three', false)}/>}
    panel={<>{!local.saved && <p role="alert">{t('Не удалось сохранить партию в этом браузере.', 'This browser could not save the game.')}</p>}
      {panel}{invalid && <p role="status">{page === 'lesson' ? t('Попробуйте указанный в этюде ход.', 'Try the move in the exercise.')
        : t('На эту клетку ходить нельзя.', 'That square is unavailable.')}</p>}</>}
  />
}
