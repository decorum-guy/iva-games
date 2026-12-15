import { LessonNav, firstStudy, replayStudy, restoreStudy, studyTarget, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useMemo, useRef, useState } from 'react'
import { King, initialPosition, name, opposite, reach, sign, square } from '@chess-2/engine-sdk/geometry'
import { checked, sameMove } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl } from '@iva-games/chess-table/board'
import { BoardTools, BotOptions, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { Page } from '@iva-games/chess-table/controls'
import { invite, read, write, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { create, moves, play, preview, pseudoMoves, valid } from '../core/rules'
import type { Command, Pair } from '../core/rules'
import { endText, entryText, pieceName } from './description'
import { exercises, lessonMove, startExercise } from './lesson'
import { theme } from './theme'
import { useLocalGame } from './useLocalGame'
import type { Mode } from './useLocalGame'

const entry = create(1)
const starts = initialPosition().board
const lines = exercises.map(x => [studyTarget(x.move, square, x.reject)])
const firstPage = (): Page => new URLSearchParams(location.search).has('room') ? 'online' : 'menu'

export function App() {
  const { pref, change, t } = usePreference(theme.id)
  const online = useRoom(theme.id, valid)
  const [page, setPage] = useState(firstPage)
  const [lastGame, setLastGame] = useState<'local' | 'online'>(() => firstPage() === 'online' ? 'online' : 'local')
  const [confirm, setConfirm] = useState<'resign' | Mode>()
  const local = useLocalGame(page === 'local' && !confirm)
  const studying = page === 'lesson'
  const journal = useLessonJournal('doubles', firstStudy, raw => restoreStudy(lines, raw))
  const { frame } = journal
  const { index, step: ply, promoted } = frame
  const lesson = useMemo(() => replayStudy(lines, { index, step: ply, promoted }, startExercise, lessonMove), [index, ply, promoted])
  const finalStudy = index + 1 === lines.length
  const target = lines[index][ply]
  const [selected, setSelected] = useLessonField(journal, studying, 'selected', undefined)
  const [promotion, setPromotion] = useLessonField(journal, studying, 'promotion', undefined)
  const [inspected, setInspected] = useLessonField(journal, studying, 'inspected', undefined)
  const [attemptedForbidden, setAttemptedForbidden] = useLessonField(journal, studying, 'attemptedForbidden', false)
  const [inspectPair, setInspectPair] = useLessonField(journal, studying, 'inspectPair', undefined)
  const [review, setReview] = useState(false)
  const [acceptedRoomDeal, setAcceptedRoomDeal] = useState(() => read<string>('iva-table.doubles.reviewed', ''))
  const [invalid, setInvalid] = useLessonField(journal, studying, 'invalid', false)
  const [rotate, setRotate] = useLessonField(journal, studying, 'rotate', false)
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
  const roomDeal = page === 'online' ? (session?.roomId ?? '') + '/' + JSON.stringify(state.initialPairs) : ''
  const dealRequired = !end && (page === 'local' ? !local.game?.dealSeen : page === 'online' && acceptedRoomDeal !== roomDeal)
  const showDeal = (review || dealRequired) && (page === 'local' || page === 'online')
  const canAct = active && !end && !confirm && !showDeal && position.turn === actor
    && (page !== 'online' || (roomReady && session.status === 'playing' && !online.busy && !['connection','protocolMismatch','roomMissing','notYourSeat'].includes(online.error)))
  const exercise = exercises[lesson.index]
  const legal = useMemo(() => active && !end ? moves(state) : [], [active, end, state])
  const choices = useMemo(() => {
    if (!canAct || selected === undefined) return []
    return pseudoMoves(position).filter(m => m.from === selected
      && (legal.some(action => sameMove(action,m)) || !!preview(position,m).victim)
      && (page !== 'lesson' || (!lesson.done && exercise.move.slice(0,4) === name(m.from) + name(m.to))))
  }, [canAct,selected,position,legal,page,lesson.done,exercise.move])
  const targets = [...new Set(choices.map(m => m.to))]
  const last = log.at(-1)
  const inCheck = checked(position)
  const flippedBySeat = page === 'online' ? actor === 'black' : page === 'local' && local.game?.mode === 'engine' && actor === 'black'
  const flipped = flippedBySeat !== rotate
  const bottom = flipped ? 'black' : 'white'

  function clearSelection() {
    if (studying) {
      journal.edit({ selected: undefined, promotion: undefined, inspected: undefined, inspectPair: undefined,
        attemptedForbidden: false, kingMap: false, invalid: false })
      return
    }
    setSelected(undefined); setPromotion(undefined); setInspected(undefined); setAttemptedForbidden(false); setInspectPair(undefined); setInvalid(false)
  }
  function visit(next: Page) {
    if (!studying) clearSelection()
    setConfirm(undefined); setReview(false); setPage(next)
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
    if (page === 'online' && end) { setAcceptedRoomDeal(''); write('iva-table.doubles.reviewed', '') }
    const prior = previous.current
    if (active && prior.key === soundKey) {
      if (!prior.ended && end) playSound(theme, 'result', pref.sound)
      else if (state.ply > prior.ply && last) {
        const cue = last.losses.length > 1 ? 'ability' : last.losses.length ? 'capture' : 'move'
        playSound(theme, cue, pref.sound)
      }
    }
    previous.current = { key: soundKey, ply: state.ply, ended: !!end }
    if (!studying) clearSelection()
  }, [soundKey, state.ply, !!end])
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { clearSelection(); setConfirm(undefined) }
    }
    document.addEventListener('keydown', cancel)
    return () => document.removeEventListener('keydown', cancel)
  }, [studying])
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
    if (!studying) setPromotion(undefined)
    if (legal.some(candidate => sameMove(candidate,move))) submit({kind:'move',move})
    else if (studying) journal.advance({ ...frame, inspected: move, attemptedForbidden: true, invalid: false })
    else { setInspected(move); setAttemptedForbidden(true) }
  }
  function pick(at: number) {
    if (!canAct || (page === 'lesson' && lesson.done)) return
    unlockSound(pref.sound); setInvalid(false)
    if (selected === at) { clearSelection(); return }
    if (promotion) return
    if (targets.includes(at)) {
      const match = choices.filter(m => m.to === at)
      if (match.length > 1 && studying) journal.advance({ ...frame, promotion: match, invalid: false })
      else if (match.length > 1) setPromotion(match)
      else chooseMove(match[0])
    } else if (board[at] * sign(actor) > 0 && (page !== 'lesson' || square(exercise.move.slice(0,2)) === at)) {
      setSelected(at); setInspected(undefined); setAttemptedForbidden(false); setInspectPair(undefined)
    } else {
      setInvalid(true)
    }
  }
  // Promotion choices share a target and the same two prospective losses.
  const captures = choices.flatMap((move, index) => {
    if (choices.findIndex(m => m.to === move.to) !== index) return []
    const {victim, twin} = preview(position,move)
    return victim ? [{move, victim, twin}] : []
  })
  const proposal = inspected ?? captures[0]?.move
  const impact = proposal ? preview(position,proposal) : null
  const forbidden = proposal !== undefined && !legal.some(m => sameMove(m,proposal))
  const future = proposal && forbidden ? play(position,proposal) : null
  const exposedKing = future?.board.indexOf(sign(actor) * King)
  const attacker = future && exposedKing !== undefined ? future.board.findIndex((p,at) =>
    p * sign(actor) < 0 && reach(future.board,at).includes(exposedKing)) : -1
  const pairs = position.pairs
  const visiblePairs = showDeal ? state.initialPairs : pairs
  const visibleBoard = showDeal ? starts : board
  const pairAt = (at?: number) => visiblePairs.find(p => p.white === at || p.black === at)
  const activePair = visiblePairs.find(p => p.id === inspectPair) ?? pairAt(impact?.victim ? impact.victim.at : selected)
  const draftHint = studying && !lesson.done && (!finalStudy || frame.hint || invalid) ? square(exercise.move.slice(selected === undefined ? 0 : 2,selected === undefined ? 2 : 4)) : undefined
  const highlight = activePair ? [activePair.white,activePair.black] : draftHint === undefined ? [] : [draftHint]
  const pairNumber = (p: Pair) => state.initialPairs.findIndex(original => original.id === p.id) + 1
  const cells = visibleBoard.map((piece, at) => {
    const pair = pairAt(at)
    return {
      piece, tag:pair ? String(pairNumber(pair)) : undefined,
      tagLabel:studying && pair ? t('Пара ', 'Pair ') + pairNumber(pair) : undefined,
      locked:impact?.victim?.at === at || impact?.twin?.at === at,
    }
  })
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
  function showPairs(initial: boolean) {
    const list = initial ? state.initialPairs : position.pairs
    const pieces = initial ? starts : board
    return <ol className="db-pairs">{list.map(p => <li key={p.id}><button
      aria-pressed={inspectPair === p.id} onClick={() => setInspectPair(inspectPair === p.id ? undefined : p.id)}>
      <b>{pairNumber(p)}</b> {pieceName(pieces[p.white],t)} {name(p.white)} ↔ {pieceName(pieces[p.black],t)} {name(p.black)}
    </button></li>)}</ol>
  }
  function finishReview() {
    if (page === 'local' && !local.game?.dealSeen) local.acceptDeal()
    if (page === 'online') { setAcceptedRoomDeal(roomDeal); write('iva-table.doubles.reviewed',roomDeal) }
    setReview(false); clearSelection()
  }
  function dealPanel() {
    return <><h2>{t('Открытый жребий','Open draw')}</h2>
      <p>{t('Слева белые, справа чёрные. При взятии любой фигуры пары исчезает и её двойник.', 'White is on the left, Black on the right. Taking either member of a pair also removes its partner.')}</p>
      {showPairs(true)}
      <button className="ct-primary" onClick={finishReview}>{t('К доске','To board')}</button>
    </>
  }
  function actionPreview() {
    if (promotion) return <div className="ct-promotion" aria-label={t('Превращение','Promotion')}>
      {promotion.map(move => <button key={move.promotion} aria-label={pieceName(move.promotion!,t)} onClick={() => chooseMove(move)}>
        <img src={imageUrl(theme, sign(actor) * move.promotion!)} alt=""/></button>)}
      <button className="ct-text" onClick={clearSelection}>{t('Отмена','Cancel')}</button>
    </div>
    if (!proposal || !impact?.victim) return selected !== undefined && <button className="ct-text" onClick={clearSelection}>{t('Отмена','Cancel')}</button>
    const victim = impact.victim, twin = impact.twin
    return <div className="db-preview" aria-live="polite">
      {captures.length > 1 && <div className="ct-actions" role="group" aria-label={t('Посмотреть цену взятия','Inspect capture cost')}>
        {captures.map(({move, victim, twin}) => <button key={move.to} aria-pressed={proposal.to === move.to} onClick={() => {
            setInspected(move); setAttemptedForbidden(false); setInspectPair(undefined)
          }}>{name(move.to)} · {pieceName(victim.piece,t)} {name(victim.at)}{twin && ' ↔ ' + pieceName(twin.piece,t) + ' ' + name(twin.at)}
            {!legal.some(candidate => sameMove(candidate,move)) && t(' · запрещено',' · forbidden')}</button>)}
      </div>}
      <strong>{studying ? t('Цена взятия', 'Cost of') : pieceName(board[proposal.from],t)} {name(proposal.from)} × {name(proposal.to)}</strong>
      <p className="db-loss">{studying ? t('Соперник','Opponent') : t('У соперника исчезнет','Opponent loses')} · {pieceName(victim.piece,t)} {name(victim.at)}</p>
      <p className="db-loss">{twin ? (studying ? t('Вы','You') : t('У вас исчезнет','You lose')) + ' · ' + pieceName(twin.piece,t) + ' ' + name(twin.at)
        : t('У жертвы нет живого двойника.','The victim has no living partner.')}</p>
      {!studying && impact.mutual && <p>{t('Берущая фигура исчезнет. Клетка назначения останется пустой.','Your capturing piece will vanish, leaving the destination empty.')}</p>}
      {forbidden && (!studying || attemptedForbidden) && <p role="status">{t('Взятие запрещено.','Capture forbidden.')} {attacker >= 0 && exposedKing !== undefined
        ? pieceName(board[attacker],t) + ' ' + name(attacker) + t(' будет атаковать вашего короля на ', ' would attack your king on ') + name(exposedKing) + '.'
        : t('Король остался бы под шахом.','Your king would be in check.')}</p>}
      {forbidden && attemptedForbidden && page === 'lesson' && exercise.reject && <button className="ct-primary" onClick={() => {
        commitStudy(proposal)
      }}>{t('Оставить заслон','Keep the shield')}</button>}
      <button className="ct-text" onClick={clearSelection}>{t('Отмена','Cancel')}</button>
    </div>
  }
  function menu() {
    return <>
      <h1>{t('Двойники', 'Doubles')}</h1>
      <p>{t('Шесть пар связывают армии. Возьмёте фигуру из пары — потеряете её двойника на своей стороне.', 'Six pairs link the armies. Capture one partner and the other disappears from your side.')}</p>
      <div className="ct-menu">
        {resume && <button className="ct-primary" onClick={() => { unlockSound(pref.sound); visit(resume) }}><TableIcon name="start" />{t('Продолжить', 'Continue')}</button>}
        <button className={resume ? '' : 'ct-primary'} onClick={() => visit('new')}><TableIcon name="start" />{t('Новая партия', 'New game')}</button>
        <TutorialEntry game="doubles" language={pref.ru ? 'ru' : 'en'} resume={journal.resume}
          onStart={() => { unlockSound(pref.sound); journal.begin(); visit('lesson') }}>
          <TableIcon name="lesson" />{journal.resume ? t('Продолжить обучение','Resume tutorial') : t('Обучение', 'Tutorial')}</TutorialEntry>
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
      <p>{t('Цель — мат. Пешки, офицеры и король ходят по обычным шахматным правилам. Перед первым ходом игроки видят шесть пар.', 'Checkmate wins. Pieces move as in chess. Players see six pairs before the first move.')}</p>
      <p>{t('В двух парах одна ставка в разные стороны: ферзь и пешка, ладья и пешка либо ферзь и конь. Четыре другие пары равны по цене. Короли играют без двойников.', 'Two pairs share an opposite stake: queen and pawn, rook and pawn, or queen and knight. The other four pairs match in value. Kings have no partners.')}</p>
      <p>{t('При взятии уберите жертву и её двойника с текущей клетки. Если взяли собственного двойника, исчезнут обе фигуры и конечная клетка останется пустой. Король должен быть в безопасности после обоих снятий.', 'Remove the victim and its partner from their current squares. Capturing your own partner removes both pieces; the destination is empty. Your king must be safe after both losses.')}</p>
      <p>{t('При взятии на проходе двойника определяет снятая пешка. Исчезнувшая ладья теряет право рокировки. При превращении выжившая пешка сохраняет пару.', 'For en passant use the captured pawn’s partner. A removed rook loses its castling right. A surviving promoted pawn keeps its partner.')}</p>
      <p>{t('Пат, два короля, третье повторение или сто полуходов без хода пешкой и взятия дают ничью. Также можно договориться о ничьей или сдаться.', 'Stalemate, two bare kings, the third repetition or one hundred plies without a pawn move or capture draw the game. Players may agree a draw or resign.')}</p>
      {back}
    </>
  }
  function matchPanel() {
    if (showDeal) return dealPanel()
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
        {inCheck && <p className="db-hint" role="status">{t('Шах.', 'Check.')}</p>}
        {local.failed && page === 'local' && <p role="alert">{t('Движок прервал поиск.', 'Engine search interrupted.')} <button onClick={local.retry}>{t('Повторить', 'Retry')}</button></p>}
        {canAct && !proposal && !promotion && <p>{selected === undefined ? t('Выберите фигуру. Номера на доске обозначают пары.', 'Choose a piece. Matching numbers show partners.')
          : t('Выберите цель. При взятии можно проверить обе потери.', 'Choose a destination. Captures let you inspect both losses.')}</p>}
        {actionPreview()}
        {state.drawOffer && <p role="status">{label(state.drawOffer)} {t('предлагают ничью.', 'offer a draw.')}</p>}
      </>}
      <details className="ct-details"><summary>{t('Живые пары','Living pairs')} · {pairs.length}</summary>
        {showPairs(false)}<button className="ct-text" onClick={() => {clearSelection(); setReview(true)}}>{t('Начальный жребий','Initial draw')}</button>
      </details>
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
      {!!log.length && <details className="ct-details db-history"><summary>{t('История', 'History')} · {state.ply}</summary>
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
    case 'lesson': {
      const miss = promoted !== undefined && !inCheck
      const help = !!target && (invalid || frame.hint)
      const message = miss ? t('Связь с пешкой h7 сохранилась, но шаха нет. Нужен дальний удар вдоль ряда. Вернитесь к выбору фигуры.',
        'The link to h7 survived, but there’s no check. Go back and pick a piece with long range along the rank.')
        : attemptedForbidden ? t('Сохраните ладью.', 'Save your rook.')
        : help ? t(...exercise.hint)
        : t(...(lesson.done ? exercise.result : selected !== undefined ? exercise.selected : exercise.intro))
      panel = <>
        <small className="chess-study-progress">{index + 1}/{lines.length} · {target
          ? (ply ? t('Продолжение', 'Same position') : index ? t('Новый пример', 'New position') : t('Начало', 'Start')) + ' · ' + colorName(actor, t)
          : miss ? t('Без шаха', 'No check') : t('Итог', 'Result')}</small>
        <h2>{t(...exercise.title)}</h2>
        <p role="status">{message}</p>
        {actionPreview()}
        {finalStudy && target && !promotion && <button className="ct-text" onClick={() => journal.edit({hint: !help, invalid: false})}>
          {help ? t('К задаче', 'Show task') : t('Подсказка', 'Hint')}</button>}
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
    header={<Header navigation={studying && <LessonNav game="doubles" ru={pref.ru} back={journal.canBack ? journal.back : undefined} restart={journal.restart} leave={() => visit('menu')} failed={journal.failed}/>}
      title={t('Двойники', 'Doubles')} t={t} pref={pref} change={change}
      menu={active ? () => { if (page === 'online') online.exit(); visit('menu') } : undefined}/>}
    top={<><Player side={opposite(bottom)} title={playerName(opposite(bottom))} active={active && !end && position.turn === opposite(bottom)}/>
      {active && <span className="db-linked">{t('Живых пар', 'Living pairs')} · {pairs.length}</span>}</>}
    bottom={<Player side={bottom} title={playerName(bottom)} active={active && !end && position.turn === bottom}/>}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setRotate(!rotate)}/>}
    board={<Board lesson={studying} id={theme.id} palette={theme.palette} badgeTags cells={cells} ru={pref.ru}
      three={pref.three} flipped={flipped} lowAngle={pref.lowAngle} selected={selected} targets={targets}
      link={activePair ? {from:activePair.white,to:activePair.black} : undefined} accent={highlight} danger={!showDeal && inCheck ? [board.indexOf(sign(position.turn) * King)] : []}
      marked={!showDeal && last ? [last.move.from, last.move.to] : []} motion={showDeal ? [] : motion} onPick={pick} onFail={() => change('three', false)}/>}
    panel={<>{!local.saved && <p role="alert">{t('Не удалось сохранить партию в этом браузере.', 'This browser could not save the game.')}</p>}
      {panel}{!studying && invalid && <p role="status">{t('На эту клетку ходить нельзя.', 'That square is unavailable.')}</p>}</>}
  />
}
