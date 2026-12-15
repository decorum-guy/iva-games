import { LessonNav, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { file, King, name, opposite, Pawn, play, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { BoardTools, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { Page } from '@iva-games/chess-table/controls'
import { invite, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { presets } from './engine'
import { makeArt, objects } from './art'
import { firstLesson, lessonActions, lessonBoard, lessons, restoreLesson } from './lessons'
import { Mechanic, RulePanel, SeamPreview, boardAt, endText, eventName } from './panels'
import { actions, actor, agentSquare, capture, inCheck, initial, key, recruiting, validView, view } from './rules'
import { pitches, themes, titles } from './themes'
import type { Action, Command, Game, State, View } from './types'
import { useMatch } from './useMatch'
import type { Mode } from './useMatch'
import './match.css'

type Replacement = { mode: Mode; position?: State }
const validFor = (id: Game) => (v: unknown): v is View => validView(v) && v.special.game === id
const validators = { market: validFor('market'), seam: validFor('seam'), impostor: validFor('impostor') }
export function App({ game, modelUrl, cover }: { game: Game; modelUrl: string; cover: string }) {
  const art = useMemo(() => makeArt(game, modelUrl), [game, modelUrl])
  const { pref, change, t } = usePreference(game)
  const theme = themes[game], title = titles[game][pref.ru ? 0 : 1]
  const [page, setPage] = useState<Page>(() => new URLSearchParams(location.search).has('room') ? 'online' : 'menu')
  const [resume, setResume] = useState<Page>('menu')
  const [replace, setReplace] = useState<Replacement>()
  const [resigning, setResigning] = useState(false)
  const local = useMatch(game, page === 'local' && !replace && !resigning)
  const room = useRoom(game, validators[game])
  const online = room.snapshot, match = local.match
  const preview = useMemo(() => initial(game), [game])
  const course = useMemo(() => lessons(game), [game])
  const isLesson = page === 'lesson'
  const journal = useLessonJournal(game, firstLesson, value => restoreLesson(course, value))
  const { frame } = journal
  const { index: exercise, phase } = frame
  const stage = course[exercise]
  const learned = phase !== 'action', done = phase === 'finish'
  const independent = exercise === course.length - 1
  const example = useMemo(() => lessonBoard(stage, frame), [stage, frame])
  const [hint, setHint] = useLessonField(journal, isLesson, 'hint', false)
  const [selected, setSelected] = useLessonField(journal, isLesson, 'selected', undefined)
  const [flip, setFlip] = useLessonField(journal, isLesson, 'flipped', false)
  const [matchPending, setMatchPending] = useState<Action[]>()
  const pending = !isLesson ? matchPending : frame.draft ? lessonActions(stage).filter(a => key(a) === frame.draft) : undefined
  function setPending(next?: Action[]) {
    if (!isLesson) setMatchPending(next)
    else if (next?.[0]) {
      const a = next[0]
      journal.advance({ ...frame, draft: key(a), selected: a.kind === 'recruit' ? a.origin : a.from, hint: false })
    } else if (frame.draft) journal.back()
  }
  const [unlocked, setUnlocked] = useState('')
  const [replay, setReplay] = useState<number>()
  const [localError, setLocalError] = useState(false)
  const joining = useRef(false)
  const soundMark = useRef('')
  const playing = ['online','local','lesson'].includes(page)
  const state = isLesson ? example : page === 'local' && match ? match.state : preview
  const viewer = isLesson ? actor(course[exercise].state) : page === 'online' && online ? online.side : page === 'local' && match?.mode === 'engine' ? match.human : actor(state)
  const map = page === 'online' && online ? online.state : view(state, viewer)
  const turn = actor(map), pos = map.position
  const passKey = match?.id + '/' + match?.revision + '/' + viewer
  const covered = page === 'local' && match?.mode === 'hotseat' && game === 'impostor' && !map.result && unlocked !== passKey
  const waiting = page === 'online' && (!online || online.status === 'waiting')
  const live = playing && !waiting && !replace && !resigning && !covered && replay === undefined
  const active = live && !map.result && (!isLesson || !learned && !done) && viewer === turn && (page !== 'online' || !room.busy && !['connection','serverError','staleRevision','roomMissing','notYourSeat','protocolMismatch','guestRequired'].includes(room.error))
  const visibleActions = active ? actions(map) : []
  const allowed = isLesson && !independent
    ? visibleActions.filter(a => lessonActions(stage).some(target => key(a) === key(target))) : visibleActions
  const choices = allowed.filter(a => a.kind !== 'recruit' && a.from === selected)
  const capturePrices = new Map<number, number>()
  const possibleSeams = new Map<number, Set<boolean>>()
  for (const move of pending ?? choices) {
    if (move.kind !== 'move') continue
    const victim = capture(pos, move)
    if (map.special.game === 'market' && victim) capturePrices.set(move.to, map.special.prices[Math.abs(victim)])
    if (map.special.game === 'seam' && Math.abs(pos.board[move.from]) === Pawn && !victim) {
      const row = rank(move.to)
      const checks = possibleSeams.get(row) ?? new Set<boolean>()
      checks.add(inCheck(play(pos, move), { game: 'seam', row }))
      possibleSeams.set(row, checks)
    }
  }
  const lessonSource = isLesson && !learned && (!independent || hint) && stage.action.kind !== 'recruit' ? stage.action.from : undefined
  const offered = !!room.seat && (!!online || !!room.direct)
  const flipped = (viewer === 'black' && playing && !waiting) !== flip
  const bottom: Side = flipped ? 'black' : 'white'
  const last = map.history.at(-1)
  const shown = replay === undefined ? pos.board : boardAt(map, replay)
  const draft = pending?.[0]
  const resetting = () => {
    if (!isLesson) { setSelected(undefined); setPending(undefined); setHint(false); setFlip(false) }
    setReplay(undefined); setLocalError(false)
  }
  const go = (next: Page) => { resetting(); setPage(next); setReplace(undefined); setResigning(false); setUnlocked('') }
  useEffect(() => {
    if (page !== 'online' || !room.direct || room.seat?.roomId === room.direct || joining.current) return
    joining.current = true
    void room.connect(room.direct)
  }, [page, room])
  useEffect(() => {
    if (page !== 'lesson') { setSelected(undefined); setMatchPending(undefined); setHint(false) }
  }, [match?.id, match?.revision, online?.roomId, online?.revision, page])
  const stamp = page === 'local' ? match?.id : page === 'online' ? online?.roomId : 'lesson-' + exercise
  useEffect(() => {
    const marker = [stamp, map.history.length, map.result?.reason ?? '', isLesson ? exercise : ''].join('/')
    if (!playing || !last || marker === soundMark.current) return
    soundMark.current = marker
    playSound(theme, map.result ? 'result' : last.move.kind === 'reveal' || last.previousRow !== last.row ? 'ability' : last.captured ? 'capture' : 'move', pref.sound)
  }, [playing, stamp, map.history.length, map.result, last, theme, pref.sound, isLesson, exercise])
  function launch(mode: Mode, position?: State, confirmed = false) {
    if (match && !match.state.result && !confirmed) { setReplace({ mode, position }); return }
    if (isLesson && done) journal.finish()
    local.start(mode, position ? actor(position) : pref.side, pref.level, position)
    go('local')
  }
  function tutorial() {
    setResume(page === 'online' ? 'online' : match && !match.state.result ? 'local' : 'menu')
    journal.begin(); go('lesson')
  }
  async function connect() {
    go('online'); joining.current = true; unlockSound(pref.sound)
    await room.connect()
  }
  function submit(command: Command) {
    unlockSound(pref.sound)
    if (isLesson) {
      if (command.kind === 'move' || command.kind === 'reveal' || command.kind === 'recruit') {
        if (lessonActions(stage).some(a => key(a) === key(command))) {
          journal.advance({ index: exercise, phase: 'after', choice: key(command), flipped: flip })
        } else if (stage.variation?.from === 'before' && key(command) === key(stage.variation.action)) {
          journal.advance({ index: exercise, phase: 'variation', flipped: flip })
        } else setHint(true)
      }
      return
    }
    setSelected(undefined); setPending(undefined); setLocalError(false)
    if (page === 'online') void room.submit(command)
    else if (match) void local.issue(command, viewer, match).catch(() => setLocalError(true))
  }
  function pick(at: number) {
    if (!active || draft) return
    unlockSound(pref.sound)
    if (recruiting(map)) {
      const selection = allowed.find(a => a.kind === 'recruit' && a.origin === at)
      if (selection) {
        if (!isLesson) { setSelected(at); setHint(false) }
        setPending([selection])
      }
      else setHint(true)
      return
    }
    const moves = choices.filter(a => a.kind !== 'recruit' && a.to === at)
    if (moves.length) {
      const m = moves[0]
      if (m.kind === 'recruit') return
      if (moves.length > 1 || m.kind === 'reveal') setPending(moves)
      else submit(m)
      return
    }
    if (selected === at) { setSelected(undefined); return }
    const canSelect = allowed.some(a => a.kind !== 'recruit' && a.from === at)
    setSelected(canSelect ? at : undefined); setHint(!canSelect && isLesson)
  }
  function nextLesson() {
    if (independent) journal.advance({ ...frame, phase: 'finish' })
    else journal.advance({ index: exercise + 1, phase: 'action', flipped: flip })
  }
  const line = phase === 'variation' && stage.variation ? stage.variation.result
    : phase === 'reply' && stage.reply ? stage.reply.result : learned ? stage.after : hint ? stage.retry : stage.instruction
  const canCompare = stage.variation && (stage.variation.from === 'before' ? !learned : phase === 'after')
  const tutorialLabel = journal.resume ? t('Продолжить обучение','Resume tutorial') : t('Обучение','Tutorial')
  function backToMenu() {
    if (page === 'online') room.exit()
    if (playing && !isLesson) setResume(page)
    go('menu')
  }
  const back = <button className="ct-text" onClick={backToMenu}>{t('В меню','Back to menu')}</button>
  const guestError = room.error && <p role="alert">{networkError(room.error,t)}</p>
  const hasSaved = !!match && !match.state.result
  const primaryText = t('Новая партия','New game')
  let panel: ReactNode
  if (page === 'menu') panel = <>
    <img className="match-frontispiece" src={cover} alt=""/>
    <h1>{title}</h1><p className="match-pitch">{t(pitches[game][0], pitches[game][1])}</p>
    <div className="ct-menu">
      {hasSaved ? <><button className="ct-primary" onClick={() => go('local')}><TableIcon name="start"/>{t('Продолжить','Continue')}</button>
        <button onClick={() => go('new')}>{primaryText}</button></> :
        <button className="ct-primary" onClick={() => go('new')}><TableIcon name="start"/>{primaryText}</button>}
      <TutorialEntry game={game} language={pref.ru ? 'ru' : 'en'} onStart={tutorial} resume={journal.resume}><TableIcon name="lesson"/>{tutorialLabel}</TutorialEntry>
      <button onClick={() => go('friend')}><TableIcon name="friend"/>{t('С другом','With a friend')}</button>
      <button onClick={() => go('settings')}><TableIcon name="settings"/>{t('Настройки','Settings')}</button>
      {offered && <button onClick={() => go('online')}>{t('Вернуться в комнату','Return to room')}</button>}
      {match?.state.result && <button onClick={() => go('local')}>{t('Последняя партия','Last game')}</button>}
    </div>
  </>
  if (page === 'new') panel = <><h2>{t('Против движка','Against the engine')}</h2>
    <label className="ct-field">{t('Сложность','Difficulty')}<select value={pref.level} onChange={e => change('level', Number(e.target.value))}>
      {presets.map(p => <option key={p.id} value={p.id}>{p.id}/10 · ≈{p.elo} Elo</option>)}</select></label>
    <p>{t('Оценки Elo предварительные, по внутренней шкале игры.','Approximate Elo uses this game’s provisional internal scale.')}</p>
    <details className="ct-details"><summary>{t('Выбор цвета','Choose side')}</summary><label className="ct-field">{t('Ваш цвет','Your pieces')}
      <select value={pref.side} onChange={e => change('side', e.target.value as Side)}>{(['white','black'] as const).map(s =>
        <option value={s} key={s}>{colorName(s,t)}</option>)}</select></label></details>
    <div className="ct-menu"><button className="ct-primary" onClick={() => launch('engine')}>{t('Начать партию','Start game')}</button>{back}</div></>
  if (page === 'settings') panel = <><h2>{t('Настройки','Settings')}</h2><div className="ct-menu">
    <button onClick={() => change('ru', !pref.ru)}>{pref.ru ? 'English' : 'Русский'}</button>
    <button onClick={() => change('sound', !pref.sound)}>{pref.sound ? t('Выключить звук','Mute sound') : t('Включить звук','Enable sound')}</button>
    <button onClick={() => go('help')}>{t('Правила','Rules')}</button>{back}</div></>
  if (page === 'help') panel = <><RulePanel game={game} t={t}/>{back}</>
  if (page === 'friend') panel = <><h2>{t('С другом','With a friend')}</h2><div className="ct-menu">
    <button className="ct-primary" onClick={() => launch('hotseat')}>{t('На одном устройстве','On one device')}</button>
    <button onClick={() => void connect()}>{t('Создать комнату','Create room')}</button>
    {room.seat && <button onClick={() => go('online')}>{t('Вернуться в комнату','Return to room')}</button>}{back}</div></>
  if (waiting) panel = <><h2>{online ? t('Ждём соперника','Waiting for opponent') : t('Подключение','Connecting')}</h2>
    {online && <InvitePanel url={invite(online.roomId)} t={t}/>}
    {guestError}{room.error && !online && <button onClick={() => void room.connect(room.direct ?? undefined)}>{t('Подключиться снова','Reconnect')}</button>}{back}</>
  if (playing && !waiting) {
    const selectAgent = recruiting(map)
    const heading = map.result ? endText(map.result, t) : selectAgent ? (turn === viewer ? t('Выберите агента','Choose your agent') : t('Соперник выбирает агента','Opponent is choosing a recruit'))
      : inCheck(pos, map.special) ? t('Шах','Check') + ' · ' + colorName(turn,t)
      : t('Ход','To move') + ' · ' + colorName(turn,t)
    if (covered) panel = <><h2>{t('Передайте устройство','Pass the device')}</h2><p>{colorName(viewer,t)}</p>
      <button className="ct-primary" onClick={() => setUnlocked(passKey)}>{t('Открыть доску','Open board')}</button></>
    else if (replay !== undefined) panel = <><h2>{t('Повтор партии','Replay')}</h2>
      <p>{replay ? eventName(map.history[replay-1]) : t('Начало позиции','Starting position')} · {replay}/{map.history.length}</p>
      <label className="ct-field">{t('Ход повтора','Replay ply')}<input type="range" min="0" max={map.history.length} value={replay} onChange={e => setReplay(Number(e.target.value))}/></label>
      <div className="ct-actions"><button disabled={replay === 0} onClick={() => setReplay(replay-1)}>←</button>
        <button disabled={replay >= map.history.length} onClick={() => setReplay(replay+1)}>→</button></div>
      <button onClick={() => setReplay(undefined)}>{t('К партии','Back to match')}</button></>
    else panel = <>
      {isLesson && <small className="match-progress">{exercise+1}/{course.length} · {phase === 'variation' ? t('Другой выбор','Another choice') : phase === 'reply' ? t('Ответ чёрных','Black replies') : t(...stage.context)}</small>}
      <h2>{isLesson ? done ? t('Урок завершён','Lesson complete') : t(...stage.title) : heading}</h2>
      {isLesson && !done && !pending && <p role="status">{t(...line)}</p>}
      {!isLesson && !map.result && selectAgent && <p>{active ? t('Коснитесь одного из четырёх исходных чужих коней и слонов.','Select one of the four original enemy knights and bishops.') :
        t('Соперник выбирает агента.','The other player is choosing a recruit.')}</p>}
      {!isLesson && page === 'local' && match?.mode === 'engine' && viewer !== turn && !map.result && <p role="status">{t('Движок обдумывает ход…','Engine is thinking…')}</p>}
      {(!isLesson || !pending && !done) && <Mechanic v={map} viewer={viewer} t={t} ru={pref.ru}/>}
      {selected !== undefined && possibleSeams.size > 0 && <SeamPreview from={selected} rows={possibleSeams} t={t}/>}
      {!isLesson && hint && <p role="status">{t('Выберите исходного коня или слона соперника.','Choose an original enemy knight or bishop.')}</p>}
      {pending && <div className="match-choice">
        {pending.length > 1 ? <><strong>{t('Выберите превращение','Choose promotion')}</strong><div className="ct-promotion">{pending.map(a => a.kind === 'move' &&
          <button key={a.promotion} aria-label={pieceLabel(sign(turn)*a.promotion!,pref.ru)} onClick={() => submit(a)}>
            <img src={imageUrl({...theme,flipped},sign(turn)*a.promotion!)} alt=""/></button>)}</div></> :
          draft && draft.kind !== 'move' && <><p>{draft.kind === 'recruit' ? t('Тайный выбор','Secret choice') + ' · ' + name(draft.origin)
            : t('Переход под прикрытие','Defect under cover') + ' · ' + name(draft.from)+' → '+name(draft.to)}</p>
            <button className="ct-primary" onClick={() => submit(draft)}>{t('Подтвердить','Confirm')}</button></>}
        <button className="ct-text" onClick={() => {setPending(undefined); if (!isLesson) setSelected(undefined)}}>{t('Отмена','Cancel')}</button>
      </div>}
      {isLesson && <>
        {!pending && !done && <>
          {phase === 'after' && stage.reply
            ? <button className="ct-primary" onClick={() => journal.advance({ ...frame, phase: 'reply' })}>{t('Показать ответ чёрных','Show Black’s reply')}</button>
            : learned && phase !== 'variation' && <button className="ct-primary" onClick={nextLesson}>{independent ? t('Завершить урок','Finish lesson') : t('Дальше','Next')}</button>}
          {canCompare && stage.variation && <button className="ct-text" onClick={() => journal.advance({
            index: exercise, phase: 'variation', choice: frame.choice, flipped: flip,
          })}>{t(...stage.variation.label)}</button>}
          {independent && !learned && <button className="ct-text" onClick={() => setHint(!hint)}>
            {hint ? t('К задаче','Show task') : t('Подсказка','Hint')}</button>}
        </>}
        {done && <div className="ct-menu">
          <button className="ct-primary" onClick={() => launch('engine',example)}>{t('Сыграть из этой позиции','Play from this position')}</button>
          <button onClick={() => go('new')}>{primaryText}</button>
          {resume !== 'menu' && <button onClick={() => go(resume)}>{t('К своей партии','Return to your game')}</button>}
        </div>}
      </>}
      {!isLesson && selected !== undefined && pos.board[selected] !== 0 && !draft && <p className="match-sitter">
        {pieceLabel(pos.board[selected],pref.ru)} · {objects[game][Math.abs(pos.board[selected])-1][pref.ru?0:1]}</p>}
      {!isLesson && last && !pending && <p className="match-last">{t('Последний ход','Last move')} · {eventName(last)}</p>}
      {!isLesson && map.result && <button className="ct-primary" disabled={page === 'online' && (room.busy || online?.rematch?.includes(viewer))}
        onClick={() => page === 'online' ? void room.submit({kind:'rematch'}) : launch(match?.mode ?? 'engine')}>
        {online?.rematch?.includes(viewer) && page === 'online' ? t('Ждём соперника','Waiting for opponent') : t('Реванш','Rematch')}</button>}
      {!isLesson && <details className="ct-details"><summary>{t('Действия партии','Match actions')}</summary><div className="ct-menu">
        {page === 'online' && online && <InvitePanel url={invite(online.roomId)} t={t}/>}
        {!!map.history.length && <button onClick={() => { resetting(); setReplay(map.history.length) }}>{t('Повтор партии','Replay')}</button>}
        {!map.result && <button onClick={() => setResigning(true)}>{t('Сдаться','Resign')}</button>}
        {!map.result && (page === 'online' || match?.mode === 'hotseat') && <button disabled={map.offer === viewer} onClick={() =>
          submit({kind: map.offer === opposite(viewer) ? 'accept-draw' : 'offer-draw'})}>{map.offer === opposite(viewer) ? t('Принять ничью','Accept draw') : t('Предложить ничью','Offer draw')}</button>}
        <TutorialEntry game={game} language={pref.ru ? 'ru' : 'en'} onStart={tutorial} resume={journal.resume}>{tutorialLabel}</TutorialEntry></div></details>}
      {page === 'online' && guestError}
      {page === 'local' && local.botError && <button onClick={local.retry}>{t('Повторить поиск движка','Retry engine search')}</button>}
      {localError && <p role="alert">{t('Позиция изменилась. Выберите ход ещё раз.','The position changed. Choose your move again.')}</p>}
    </>
  }
  if (replace || resigning) panel = <><h2>{replace ? t('Заменить текущую партию?','Replace the current game?') : t('Сдаться?','Resign?')}</h2>
    <div className="ct-menu"><button className="ct-primary" onClick={() => {
      if (replace) launch(replace.mode, replace.position, true)
      else { submit({kind:'resign'}); setResigning(false) }
    }}>{replace ? t('Начать новую партию','Start new game') : t('Сдаться','Resign')}</button>
    <button onClick={() => { setResigning(false);setReplace(undefined) }}>{t('Отмена','Cancel')}</button></div></>
  const realRow = map.special.game === 'seam' && playing ? map.special.row : null
  const ends = (r: number | null) => r === null ? [] : [8*r,8*r+7]
  const agent = map.special.game === 'impostor' && !map.result ? agentSquare(map.special,viewer) : -1
  const privateMark = live && agent >= 0 ? [agent] : []
  const recruitTargets = allowed.flatMap(a => a.kind === 'recruit' ? [a.origin] : [])
  const replaying = replay !== undefined
  const sewnRow = replaying && map.special.game === 'seam'
    ? (replay ? map.history[replay-1]?.row : map.history[0]?.previousRow) ?? null : realRow
  const seamEnds = ends(sewnRow)
  const travel = !replaying && playing && !waiting && last ? [last.move.from, ...(last.path ?? [])] : []
  const cross = travel.findIndex((at, i) => i > 0 && Math.abs(file(at) - file(travel[i - 1])) === 7)
  const motion = playing && !waiting && !replaying && last ? [{ ...last.move, wrap: cross < 0 ? 0 : file(travel[cross]) === 0 ? 1 : -1 }] : undefined
  const top = opposite(bottom)
  function player(side: Side) {
    const label = page === 'online' && online?.players[side] ? online.players[side]!.name : colorName(side,t)
    const bot = page === 'local' && match?.mode === 'engine' && side !== match.human
    return <Player side={side} title={bot ? t('Движок','Engine')+' · ≈'+presets[match!.level-1].elo+' Elo' : label} active={playing && !map.result && turn === side}>
      {game === 'market' && map.special.game === 'market' && !replaying && <b className="match-score">{map.special.score[side]} {t('очк.','pts')}</b>}
    </Player>
  }
  return <Table theme={theme} page={page}
    header={<Header navigation={isLesson && <LessonNav game={game} ru={pref.ru} failed={journal.failed} leave={backToMenu}
      back={replace ? () => setReplace(undefined) : journal.canBack ? journal.back : undefined}
      restart={() => { setReplace(undefined); journal.restart() }}/>}
      title={title} t={t} pref={pref} change={change} menu={playing ? backToMenu : undefined}/>}
    top={player(top)} bottom={player(bottom)}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setFlip(v => !v)}/>}
    board={covered ? <div className="ct-stage match-cover" aria-label={t('Доска закрыта','Board concealed')}><i aria-hidden="true">◇</i></div> :
      <Board lesson={isLesson} id={game} art={art} openRank={sewnRow} palette={theme.palette} cells={shown.map((piece,at) => {
        if (seamEnds.includes(at)) {
          const left = (file(at) === 0) !== flipped
          return {piece, tag: pref.three ? undefined : left ? '‹' : '›', tagLabel: t('Открытый край шва','Open seam edge')}
        }
        const price = capturePrices.get(at)
        return price === undefined ? {piece} : {piece, tag: '+' + price, tagStyle: 'price', captureTarget: true}
      })}
        ru={pref.ru} three={pref.three} lowAngle={pref.lowAngle} flipped={flipped} selected={selected}
        marked={replaying ? [] : ends(realRow)} accent={replaying ? [] : [...Array.from(possibleSeams.keys()).flatMap(ends), ...privateMark, ...(lessonSource === undefined ? [] : [lessonSource])]}
        targets={replaying ? [] : [...recruitTargets,...choices.flatMap(a => a.kind === 'recruit' ? [] : [a.to])]}
        danger={playing && !waiting && !replaying && inCheck(pos,map.special) ? [pos.board.indexOf(sign(pos.turn)*King)] : []}
        motion={motion} onPick={pick} onFail={() => change('three',false)} />}
    panel={<>{local.storageError && <p role="alert">{t('Не удалось сохранить партию в браузере.','The browser could not save the game.')}</p>}{panel}</>}/>
}
