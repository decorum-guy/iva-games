import { LessonNav, firstStudy, replayStudy, restoreStudy, studyTarget, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { King, Pawn, name, opposite, sign, square } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl } from '@iva-games/chess-table/board'
import { BoardTools, BotOptions, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { Page } from '@iva-games/chess-table/controls'
import { invite, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { checked, create, isLight, moves, play, reach, valid } from '../core/rules'
import type { Command } from '../core/rules'
import { endText, entryText, formMark, formName, formText, mateExplanation, noMoveReason, pieceName } from './description'
import { MoveGuide, PieceInspector } from './MoveGuide'
import type { PieceInspection } from './MoveGuide'
import { exercises, advanceLesson, lessonView, startExercise } from './lesson'
import { theme } from './theme'
import { useLocalGame } from './useLocalGame'
import type { Mode } from './useLocalGame'

const entry = create()
const lines = exercises.map(x => x.moves.map(text => studyTarget(text, square)))
const firstPage = (): Page => new URLSearchParams(location.search).has('room') ? 'online' : 'menu'

export function App() {
  const { pref, change, t } = usePreference(theme.id)
  const online = useRoom(theme.id, valid)
  const [page, setPage] = useState(firstPage)
  const [lastGame, setLastGame] = useState<'local' | 'online'>(() => firstPage() === 'online' ? 'online' : 'local')
  const [confirm, setConfirm] = useState<'resign' | Mode>()
  const local = useLocalGame(page === 'local' && !confirm)
  const studying = page === 'lesson'
  const journal = useLessonJournal('two-faced', firstStudy, raw => restoreStudy(lines, raw))
  const { frame } = journal
  const { index, step: ply, promoted } = frame
  const lesson = useMemo(() => replayStudy(lines, { index, step: ply, promoted }, startExercise, advanceLesson), [index, ply, promoted])
  const finalStudy = index + 1 === lines.length
  const target = lines[index][ply]
  const [selected, setSelected] = useLessonField(journal, studying, 'selected', undefined)
  const [promotion, setPromotion] = useLessonField(journal, studying, 'promotion', undefined)
  const [inspect, setInspect] = useState(false)
  const [preview, setPreview] = useState<Move>()
  const [invalid, setInvalid] = useLessonField(journal, studying, 'invalid', false)
  const [rotate, setRotate] = useLessonField(journal, studying, 'rotate', false)
  const [guide, setGuide] = useState<{ piece: number; light: boolean; side: Side; opener: HTMLButtonElement }>()
  const inspection = useRef<PieceInspection>(null)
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
    if (studying) {
      journal.edit({ selected: undefined, promotion: undefined, inspectedSquare: undefined, invalid: false })
      inspection.current?.show(undefined, true)
      return
    }
    inspection.current?.show(undefined, true)
    setSelected(undefined); setPromotion(undefined); setPreview(undefined); setInspect(false); setInvalid(false)
  }
  function visit(next: Page) {
    if (!studying) clearSelection()
    setConfirm(undefined); setPage(next)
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
    if (!studying) clearSelection()
  }, [soundKey, state.ply, !!end])
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !(event.target instanceof Element && event.target.closest('dialog[open]'))) { clearSelection(); setConfirm(undefined) }
    }
    document.addEventListener('keydown', cancel)
    return () => document.removeEventListener('keydown', cancel)
  }, [studying])
  useEffect(() => {
    if (studying) inspection.current?.show(frame.inspectedSquare ?? selected, true)
  }, [studying, index, ply, selected, promotion, frame.inspectedSquare])
  function commitStudy(move: Move) {
    if (move.from !== target?.from || move.to !== target.to) { setInvalid(true); return }
    journal.advance({ index, step: ply + 1, promoted: move.promotion, rotate })
  }
  function submit(command: Command, seat: Side = actor) {
    if (studying && command.kind === 'move') { commitStudy(command.move); return }
    unlockSound(pref.sound); clearSelection()
    if (page === 'online') void online.submit(command)
    else if (page === 'local') local.submit(command, seat)
  }
  function chooseMove(move: Move) {
    if (inspect && preview !== move) { setPreview(move); setPromotion(undefined); return }
    submit({ kind: 'move', move })
  }
  function examine(at: number | undefined, pin = false) {
    if (!guide && !confirm) inspection.current?.show(at !== undefined && board[at] ? at : undefined, pin)
  }
  function pick(at: number) {
    if (!studying) examine(at, true)
    if (!canAct || (page === 'lesson' && exercise.done)) return
    unlockSound(pref.sound); setInvalid(false)
    if (selected === at) { clearSelection(); if (!studying) examine(at, true); return }
    if (promotion) return
    if (targets.includes(at)) {
      const match = choices.filter(m => m.to === at)
      if (match.length > 1 && studying) journal.advance({ ...frame, promotion: match, invalid: false })
      else if (match.length > 1) setPromotion(match)
      else chooseMove(match[0])
    } else if (board[at] * sign(actor) > 0 && (page !== 'lesson' || exercise.from === at)) {
      if (studying) journal.edit({ selected:at, inspectedSquare:undefined })
      else setSelected(at)
      setPreview(undefined)
    } else if (studying || !board[at] || board[at] * sign(actor) > 0) {
      if (studying) inspection.current?.show(frame.inspectedSquare ?? selected, true)
      setInvalid(true)
    }
  }
  const previewPosition = preview ? play(position, preview) : undefined
  const highlight = preview && previewPosition ? reach(previewPosition.board, preview.to)
    : studying && !exercise.done && (!finalStudy || frame.hint || invalid) ? (selected === undefined ? [exercise.from!] : [exercise.to!]) : []
  const cells = board.map((piece, at) => ({
    piece, tag: targets.includes(at) ? formMark(isLight(at)) : undefined,
    tagLabel: targets.includes(at) || (studying && piece !== 0) ? formName(isLight(at), t) : undefined,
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
  function openGuide(event: MouseEvent<HTMLButtonElement>) {
    const opener = event.currentTarget
    const at = inspection.current?.square() ?? selected
    setGuide(at === undefined || !board[at] ? { piece: Pawn, light: true, side: actor, opener }
      : { piece: Math.abs(board[at]), light: isLight(at), side: board[at] > 0 ? 'white' : 'black', opener })
  }
  const guideButton = <button type="button" className="tf-guide-link" onClick={openGuide}>{t('Справочник ходов', 'Move guide')}</button>
  const formLegend = <div className="tf-form-key">
    <span><span className="tf-emoji" aria-hidden="true">{formMark(true)}</span> {t('светлая', 'light')}</span>
    <span><span className="tf-emoji" aria-hidden="true">{formMark(false)}</span> {t('тёмная', 'dark')}</span>
  </div>
  const formGuide = <PieceInspector ref={inspection} board={board} flipped={flipped} t={t}/>
  function menu() {
    return <>
      <h1>{t('Двуликие', 'Two-Faced')}</h1>
      <p>{t('Цвет клетки меняет ход фигуры. Конь прыгает со светлой и бьёт по прямой с тёмной.', 'Moves depend on the square’s colour. Knights jump from light squares and move like rooks from dark ones.')}</p>
      <div className="ct-menu">
        {resume && <button className="ct-primary" onClick={() => { unlockSound(pref.sound); visit(resume) }}><TableIcon name="start" />{t('Продолжить', 'Continue')}</button>}
        <button className={resume ? '' : 'ct-primary'} onClick={() => visit('new')}><TableIcon name="start" />{t('Новая партия', 'New game')}</button>
        <TutorialEntry game="two-faced" language={pref.ru ? 'ru' : 'en'} resume={journal.resume}
          onStart={() => { unlockSound(pref.sound); journal.begin(); visit('lesson') }}>
          <TableIcon name="lesson" />{journal.resume ? t('Продолжить обучение','Resume tutorial') : t('Обучение', 'Tutorial')}</TutorialEntry>
        <button onClick={() => visit('friend')}><TableIcon name="friend" />{t('С другом', 'With a friend')}</button>
        <button onClick={() => visit('settings')}><TableIcon name="settings" />{t('Настройки', 'Settings')}</button>
        {local.game && (local.game.state.end || resume === 'online') && <button onClick={() => visit('local')}>{local.game.state.end ? t('Последняя партия', 'Last game') : t('К игре на устройстве', 'Open local game')}</button>}
        {hasOnline && resume !== 'online' && <button onClick={() => visit('online')}>{t('Вернуться в онлайн-комнату', 'Return to online room')}</button>}
      </div>
      <button className="ct-text" onClick={openGuide}>{t('Правила', 'Rules')}</button>
    </>
  }
  function matchPanel() {
    const hotseat = page === 'local' && local.game?.mode === 'hotseat'
    const title = end ? end.winner ? label(end.winner) + t(' победили', ' win') : t('Ничья', 'Draw')
      : hotseat ? t('Ходят ', 'To move · ') + label(position.turn).toLocaleLowerCase(pref.ru ? 'ru' : 'en')
      : actor === position.turn ? t('Ваш ход', 'Your move') : t('Ход соперника', 'Opponent’s move')
    const drawActor = hotseat && state.drawOffer ? opposite(state.drawOffer) : actor
    const actionDisabled = page === 'online' && (online.busy || online.error === 'connection')
    const mate = end?.reason === 'checkmate' ? mateExplanation(position, t) : undefined
    return <>
      <div className="tf-panel-heading"><h2>{title}</h2>{guideButton}</div>
      {end ? <>
        <p>{endText(end, t)}</p>
        {formGuide}
        {mate && <details className="ct-details tf-mate">
          <summary>{t('Почему мат?', 'Why is it checkmate?')}</summary>
          <p>{mate.intro}</p>
          <ul>{mate.checking.map(text => <li key={text}>{text}</li>)}</ul>
          {mate.threats.map(({ pieces, squares }) => <p key={pieces}><b>{squares.join(', ')}</b> — {t('под ударом', 'attacked by')} ({pieces}).</p>)}
          {!!mate.blocked.length && <p><b>{mate.blocked.join(', ')}</b> — {t('заняты своими фигурами.', 'occupied by friendly pieces.')}</p>}
          <p>{t('У других фигур тоже нет хода, который снимет шах.', 'No move by another piece can resolve the check either.')}</p>
        </details>}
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
          : noMoveReason(position, selected, t) : t('Выберите фигуру.', 'Choose a piece.')}</p>}
        {formGuide}
        {promotion && <div className="ct-promotion" aria-label={t('Превращение', 'Promotion')}>
          {promotion.map(move => <button key={move.promotion} aria-label={pieceName(move.promotion!, t)}
            title={formText(move.promotion!, isLight(move.to), t)} onClick={() => chooseMove(move)}>
            <img src={imageUrl(theme, sign(actor) * move.promotion!)} alt=""/></button>)}
        </div>}
        {selected !== undefined && <div className="ct-actions">
          {preview ? <button className="ct-primary" onClick={() => submit({kind: 'move', move: preview})}>{t('Сыграть', 'Play')} {name(preview.to)}</button>
            : !promotion && targets.length > 0 && <button aria-pressed={inspect} onClick={() => { setInspect(!inspect); setInvalid(false) }}>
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
    case 'lesson': {
      const miss = promoted !== undefined && !inCheck
      const help = !!target && (invalid || frame.hint)
      const message = miss ? t('До короля шесть клеток. На тёмном поле ферзь ходит по прямой лишь на две, ладья на одну, а слон прыгает буквой Г. Вернитесь и выберите другую фигуру.',
        'The king is six squares away. On dark squares a queen can move up to two squares along a rank, a rook just one. A bishop jumps like a knight. Try another piece.')
        : help ? exercise.hint : exercise.text
      panel = <>
        <small className="chess-study-progress">{index + 1}/{lines.length} · {target
          ? (ply ? t('Продолжение', 'Same position') : index ? t('Новый пример', 'New position') : t('Начало', 'Start')) + ' · ' + colorName(actor, t)
          : miss ? t('Без шаха', 'No check') : t('Итог', 'Result')}</small>
        <div className="tf-panel-heading">
          <h2>{exercise.title}</h2>
          {guideButton}
          {selected !== undefined && !promotion && <button className="ct-text" onClick={clearSelection}>{t('Отмена', 'Cancel')}</button>}
          {finalStudy && target && !promotion && <button className="ct-text" onClick={() => journal.edit({hint: !help, invalid: false})}>
            {help ? t('К задаче', 'Show task') : t('Подсказка', 'Hint')}</button>}
        </div>
        <p role="status">{message}</p>
        {!promotion && target && formGuide}
        {promotion && <div className="ct-promotion" aria-label={t('Превращение','Promotion')}>
          {promotion.map(move => <button key={move.promotion} aria-label={pieceName(move.promotion!, t)}
            title={formText(move.promotion!, isLight(move.to), t)} onClick={() => commitStudy(move)}>
            <img src={imageUrl(theme, sign(actor) * move.promotion!)} alt=""/></button>)}
        </div>}
        {!target && !miss && <button className="ct-primary" onClick={() => {
          if (!finalStudy) journal.advance({ index: index + 1, step: 0, rotate })
          else visit(resume ?? 'new')
        }}>{finalStudy ? resume ? t('К своей партии', 'Return to game') : t('Новая партия', 'New game') : t('Следующий этюд', 'Next exercise')}</button>}
      </>
      break
    }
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
    header={<Header navigation={studying && <LessonNav game="two-faced" ru={pref.ru} back={journal.canBack ? journal.back : undefined} restart={journal.restart} leave={() => visit('menu')} failed={journal.failed}/>}
      title={t('Двуликие', 'Two-Faced')} t={t} pref={pref} change={change}
      menu={active ? () => { if (page === 'online') online.exit(); visit('menu') } : undefined}/>}
    top={<><Player side={opposite(bottom)} title={playerName(opposite(bottom))} active={active && !end && position.turn === opposite(bottom)}/>
      {active && formLegend}</>}
    bottom={<Player side={bottom} title={playerName(bottom)} active={active && !end && position.turn === bottom}/>}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setRotate(!rotate)}/>}
    board={<Board lesson={studying} frameHighlights={studying} id={theme.id} palette={theme.palette} cells={cells} ru={pref.ru} badgeTags
      three={pref.three} flipped={flipped} lowAngle={pref.lowAngle} selected={selected} targets={targets}
      accent={highlight} danger={inCheck ? [board.indexOf(sign(position.turn) * King)] : []}
      marked={last ? [last.move.from, last.move.to] : []} motion={motion} onPick={pick} onInspect={examine}
      onInspectHold={studying ? () => journal.edit({ inspectedSquare: inspection.current?.square() }) : undefined}
      onFail={() => change('three', false)}/>}
    panel={<>{!local.saved && <p role="alert">{t('Не удалось сохранить партию в этом браузере.', 'This browser could not save the game.')}</p>}
      {panel}{!studying && invalid && <p role="status">{t('На эту клетку ходить нельзя.', 'That square is unavailable.')}</p>}
      {!confirm && (!active || (page === 'online' && (!roomReady || session.status === 'waiting'))) && formGuide}
      {guide && <MoveGuide initialPiece={guide.piece} initialLight={guide.light} initialSide={guide.side} opener={guide.opener} t={t} onDismiss={() => setGuide(undefined)}/>}
    </>}
  />
}
