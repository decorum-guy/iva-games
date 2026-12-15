import { LessonNav, firstStudy, replayStudy, restoreStudy, studyTarget, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { useEffect, useMemo, useRef, useState } from 'react'
import { King, Knight, name, opposite, sameMove, sign, square } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Board, imageUrl } from '@iva-games/chess-table/board'
import { BoardTools, BotOptions, Header, InvitePanel, Player, Table, TableIcon, colorName, networkError, usePreference } from '@iva-games/chess-table/controls'
import type { Page } from '@iva-games/chess-table/controls'
import { invite, useRoom } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { borrowed, canCapture, capturePath, checked, create, isOfficer, moves, play, reach, valid } from '../core/rules'
import type { Command } from '../core/rules'
import { endText, entryText, pieceName, routeName } from './description'
import { exercises, lessonMove, startExercise } from './lesson'
import { theme } from './theme'
import { useLocalGame } from './useLocalGame'
import type { Mode } from './useLocalGame'

const entry = create()
const lines = exercises.map(x => x.steps.map(s => studyTarget(s.move, square, s.denied)))
const firstPage = (): Page => new URLSearchParams(location.search).has('room') ? 'online' : 'menu'

export function App() {
  const { pref, change, t } = usePreference(theme.id)
  const online = useRoom(theme.id, valid)
  const [page, setPage] = useState(firstPage)
  const [lastGame, setLastGame] = useState<'local' | 'online'>(() => firstPage() === 'online' ? 'online' : 'local')
  const [confirm, setConfirm] = useState<'resign' | Mode>()
  const local = useLocalGame(page === 'local' && !confirm)
  const studying = page === 'lesson'
  const journal = useLessonJournal('borrowed-strike', firstStudy, raw => restoreStudy(lines, raw))
  const { frame } = journal
  const { index, step: ply, promoted } = frame
  const lesson = useMemo(() => replayStudy(lines, { index, step: ply, promoted }, startExercise, lessonMove), [index, ply, promoted])
  const finalStudy = index + 1 === lines.length
  const target = lines[index][ply]
  const [selected, setSelected] = useLessonField(journal, studying, 'selected', undefined)
  const [promotion, setPromotion] = useLessonField(journal, studying, 'promotion', undefined)
  const [kingMap, setKingMap] = useLessonField(journal, studying, 'kingMap', false)
  const [inspected, setInspected] = useLessonField(journal, studying, 'inspected', undefined)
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
  const canAct = active && !end && !confirm && position.turn === actor
    && (page !== 'online' || (roomReady && session.status === 'playing' && !online.busy && !['connection','protocolMismatch','roomMissing','notYourSeat'].includes(online.error)))
  const exercise = exercises[lesson.index]
  const step = exercise.steps[lesson.step]
  const legal = useMemo(() => active && !end ? moves(state) : [], [active, end, state])
  const choices = !canAct || selected === undefined ? [] : legal.filter(m => m.from === selected
    && (page !== 'lesson' || (step && step.move.slice(0,4) === name(m.from) + name(m.to))))
  const targets = [...new Set(choices.map(m => m.to))]
  const borrowedTargets = choices.filter(m => borrowed(position,m))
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
    setSelected(undefined); setPromotion(undefined); setInspected(undefined); setKingMap(false); setInvalid(false)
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
        const cue = last.borrowed ? 'ability' : last.captured ? 'capture' : 'move'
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
    submit({kind:'move',move})
  }
  function pick(at: number) {
    if (!canAct || (page === 'lesson' && !step)) return
    unlockSound(pref.sound); setInvalid(false)
    if (selected === at) { clearSelection(); return }
    if (promotion) return
    if (targets.includes(at)) {
      const match = choices.filter(m => m.to === at)
      if (match.length > 1 && studying) journal.advance({ ...frame, promotion: match, invalid: false })
      else if (match.length > 1) setPromotion(match)
      else chooseMove(match[0])
    } else if (selected !== undefined && isOfficer(board[selected]) && isOfficer(board[at]) && board[at] * sign(actor) < 0
      && (page !== 'lesson' || (step?.denied && at === square(step.move.slice(2,4))))) {
      if (studying) journal.advance({ ...frame, inspected: {from:selected,to:at}, invalid: false })
      else setInspected({from:selected,to:at})
    } else if (board[at] * sign(actor) > 0 && (page !== 'lesson' || step && square(step.move.slice(0,2)) === at)) {
      setSelected(at); setInspected(undefined); setKingMap(false)
    } else {
      setInvalid(true)
    }
  }
  const preview = inspected ?? borrowedTargets[0]
  const allowed = !!preview && legal.some(m => sameMove(m,preview))
  const path = preview && allowed ? capturePath(position,preview) : []
  const arrival = allowed && preview ? play(position,preview) : undefined
  const hint = step ? square(selected === undefined ? step.move.slice(0,2) : step.move.slice(2,4)) : undefined
  const highlight = kingMap && selected !== undefined ? reach(board,selected) : path.length ? path
    : studying && hint !== undefined && (!finalStudy || frame.hint || invalid) ? [hint] : []
  const cells = board.map((piece,at) => ({piece,
    tag:borrowedTargets.some(m => m.to === at) ? '×' : undefined,
    locked:preview?.to === at && !allowed,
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
  function targeting() {
    if (promotion) return <div className="ct-promotion" aria-label={t('Превращение','Promotion')}>
      {promotion.map(move => <button key={move.promotion} aria-label={pieceName(move.promotion!,t)} onClick={() => chooseMove(move)}>
        <img src={imageUrl(theme,sign(actor) * move.promotion!)} alt=""/></button>)}
      <button className="ct-text" onClick={clearSelection}>{t('Отмена','Cancel')}</button>
    </div>
    if (selected === undefined) return null
    const victim = preview ? board[preview.to] : 0
    if (studying) return <div className="bs-study-target">
      {kingMap ? <p>{t('Если бы король стоял на отмеченном поле, эта фигура дала бы ему шах.',
        'This piece would check a king on any marked square.')}</p> : preview && <p>
        {allowed ? pieceName(victim, t) + ' · ' + routeName(victim, t) + ' · ' + path.map(name).join(' → ')
          : t('Конь берётся прыжком. С d4 на f6 так не попасть.', 'Taking a knight requires a knight’s jump. It can’t reach f6 from d4.')}
      </p>}
      <div className="ct-actions">
        {step?.denied && preview ? <button className="ct-primary" onClick={() => commitStudy(preview)}>
          {t('Оставить ладью на d4','Keep the rook on d4')}
        </button> : !finalStudy && <button aria-pressed={kingMap} onClick={() => setKingMap(!kingMap)}>
          {kingMap ? t('Скрыть угрозы королю','Hide king attacks') : t('Показать угрозы королю','Show king attacks')}
        </button>}
        <button className="ct-text" onClick={clearSelection}>{t('Отмена','Cancel')}</button>
      </div>
    </div>
    return <div className="bs-targeting">
      <strong>{pieceName(board[selected],t)} · {name(selected)}</strong>
      {borrowedTargets.length > 1 && <div className="ct-actions" role="group" aria-label={t('Посмотреть чужой удар','Inspect borrowed strike')}>
        {borrowedTargets.map(move => <button key={move.to} aria-pressed={preview?.to === move.to} onClick={() => {
          setInspected(move); setKingMap(false)
        }}>{pieceName(board[move.to],t)} {name(move.to)} · {capturePath(position,move).map(name).join(' → ')}</button>)}
      </div>}
      <button aria-pressed={kingMap} onClick={() => setKingMap(!kingMap)}>{kingMap ? t('Скрыть угрозы королю','Hide king attacks') : t('Показать угрозы королю','Show king attacks')}</button>
      {kingMap && <p>{t('Выделены обычные атаки этой фигуры. На таком поле она дала бы шах королю.', 'Highlighted squares show the piece’s ordinary attacks. A king on one of them would be in check.')}</p>}
      {preview && <div className="bs-preview" aria-live="polite">
        <strong>{pieceName(board[preview.from],t)} {name(preview.from)} × {name(preview.to)}</strong>
        <p>{t('Цель','Target')} · {pieceName(victim,t)}. {t('Геометрия взятия','Capture geometry')} · {routeName(victim,t)}.</p>
        {allowed ? <>
          <p>{t('Путь','Path')} · {path.map(name).join(' → ')}{Math.abs(victim) === Knight ? t(' · через препятствия',' · jumps over intervening pieces') : ''}</p>
          <p>{t('После взятия','After capture')} · {pieceName(board[preview.from],t)} {name(preview.to)}. {arrival && checked(arrival)
            ? t('Шах своей обычной геометрией.', 'Check using its own geometry.')
            : t('Шаха королю нет.', 'The king is not in check.')}</p>
        </> : <>
          <p role="status">{canCapture(position,preview.from,preview.to)
            ? t('Взятие оставило бы вашего короля под шахом.', 'The capture would leave your king in check.')
            : t('Взятие недоступно по геометрии цели.', 'The target’s geometry does not allow this capture.')}</p>
        </>}
      </div>}
      <button className="ct-text" onClick={clearSelection}>{t('Отмена','Cancel')}</button>
    </div>
  }
  function menu() {
    return <>
      <h1>{t('Чужой удар', 'Borrowed Strike')}</h1>
      <p>{t('Офицер берёт офицера по правилам жертвы. Ладья может взять слона диагональю и дать шах по прямой.', 'An officer captures an officer using the victim’s movement. A rook can take a bishop diagonally and give check along a file.')}</p>
      <div className="ct-menu">
        {resume && <button className="ct-primary" onClick={() => { unlockSound(pref.sound); visit(resume) }}><TableIcon name="start" />{t('Продолжить', 'Continue')}</button>}
        <button className={resume ? '' : 'ct-primary'} onClick={() => visit('new')}><TableIcon name="start" />{t('Новая партия', 'New game')}</button>
        <TutorialEntry game="borrowed-strike" language={pref.ru ? 'ru' : 'en'} resume={journal.resume}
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
      <p>{t('Цель — мат. Офицеры — кони, слоны, ладьи и ферзи. На пустую клетку каждый ходит своим обычным способом.', 'Checkmate wins. Officers are knights, bishops, rooks and queens. Every piece travels to an empty square in its own way.')}</p>
      <p>{t('Офицер, берущий офицера, использует только движение жертвы. Коня берут прыжком. Чтобы взять слона, нужен свободный путь по диагонали, ладью — по прямой, ферзя — по любой из этих линий.', 'An officer capturing another officer uses only the victim’s geometry. Take a knight by leaping. To take a bishop use a clear diagonal, a rook a rank or file, or a queen either kind of clear ray.')}</p>
      <p>{t('После взятия ходившая фигура сохраняет тип. Королю она всегда угрожает собственным обычным ходом. Проверяйте безопасный итог каждого хода, включая ответы заимствованным взятием.', 'After a capture the mover keeps its type. It always threatens a king with its own ordinary movement. Your own king must be safe after every move, including a borrowed capture in reply to check.')}</p>
      <p>{t('Пешки и короли берут по обычным правилам. Пешку также берут собственным ходом. Превращение, взятие на проходе и рокировка действуют как в шахматах. Для рокировки король должен быть в безопасности в начале, на проходе и в конце.', 'Pawns and kings capture normally, and a pawn is captured using the attacker’s own movement. Promotion, en passant and castling follow chess rules. To castle, the king must be safe before, during and after its move.')}</p>
      <p>{t('Пат, два короля, третье повторение или сто полуходов без хода пешкой и взятия дают ничью. Также можно договориться о ничьей или сдаться.', 'Stalemate, two bare kings, the third repetition or one hundred plies without a pawn move or capture draw the game. Players may agree a draw or resign.')}</p>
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
        {inCheck && <p className="bs-hint" role="status">{t('Шах.', 'Check.')}</p>}
        {local.failed && page === 'local' && <p role="alert">{t('Движок прервал поиск.', 'Engine search interrupted.')} <button onClick={local.retry}>{t('Повторить', 'Retry')}</button></p>}
        {canAct && selected === undefined && <p>{t('Выберите фигуру.','Choose a piece.')}</p>}
        {targeting()}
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
      {!!log.length && <details className="ct-details bs-history"><summary>{t('История', 'History')} · {state.ply}</summary>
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
      const message = miss ? t('Взятие удалось, а шаха нет. После превращения новая фигура атакует короля своим обычным ходом. Вернитесь и выберите дальний удар по прямой.',
        'The capture worked, but there’s no check. The new piece attacks the king in its own way. Go back and try a long-range attack along the rank.')
        : help ? t(...step!.hint) : t(...(step?.prompt ?? exercise.result))
      panel = <>
        <small className="chess-study-progress">{index + 1}/{lines.length} · {target
          ? (ply ? t('Продолжение', 'Same position') : index ? t('Новый пример', 'New position') : t('Начало', 'Start')) + ' · ' + colorName(actor, t)
          : miss ? t('Без шаха', 'No check') : t('Итог', 'Result')}</small>
        <h2>{t(...exercise.title)}</h2>
        <p role="status">{message}</p>
        {targeting()}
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
    header={<Header navigation={studying && <LessonNav game="borrowed-strike" ru={pref.ru} back={journal.canBack ? journal.back : undefined} restart={journal.restart} leave={() => visit('menu')} failed={journal.failed}/>}
      title={t('Чужой удар', 'Borrowed Strike')} t={t} pref={pref} change={change}
      menu={active ? () => { if (page === 'online') online.exit(); visit('menu') } : undefined}/>}
    top={<><Player side={opposite(bottom)} title={playerName(opposite(bottom))} active={active && !end && position.turn === opposite(bottom)}/>
      {active && selected !== undefined && <span className="bs-legend">{t('× чужой удар','× borrowed strike')}</span>}</>}
    bottom={<Player side={bottom} title={playerName(bottom)} active={active && !end && position.turn === bottom}/>}
    controls={<BoardTools t={t} pref={pref} change={change} flipped={flipped} onFlip={() => setRotate(!rotate)}/>}
    board={<Board lesson={studying} id={theme.id} palette={theme.palette} badgeTags cells={cells} ru={pref.ru}
      three={pref.three} flipped={flipped} lowAngle={pref.lowAngle} selected={selected} targets={targets}
      link={preview && allowed && !kingMap ? {from:preview.from,to:preview.to} : undefined} accent={highlight} danger={inCheck ? [board.indexOf(sign(position.turn) * King)] : []}
      marked={last ? [last.move.from, last.move.to] : []} motion={motion} onPick={pick} onFail={() => change('three', false)}/>}
    panel={<>{!local.saved && <p role="alert">{t('Не удалось сохранить партию в этом браузере.', 'This browser could not save the game.')}</p>}
      {panel}{!studying && invalid && <p role="status">{t('На эту клетку ходить нельзя.', 'That square is unavailable.')}</p>}</>}
  />
}
