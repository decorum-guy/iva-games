import { LessonNav, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { ChessCameraControl, useBoardView } from '@iva-games/chess-table/camera'
import { useDirectInvitation, InviteAddress, rememberSeat } from "@iva-games/chess-guide/invitation";
import { ChessCollectionLink } from '@iva-games/chess-guide/collection-link';
import { RulesText } from '@iva-games/chess-guide'
import { guide } from './rules'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  applyMove,
  canClaimDraw,
  claimDraw,
  createGame,
  inCheck,
  legalMoves,
  network,
  pieceAt,
  resign,
  square,
  squareName,
  validateState,
} from '../core'
import type { GameState, Move, Side } from '../core'
import { presets } from '../engine/search'
import type { EngineAction } from '../engine/search'
import { createRoom, createToken, getRoom, joinRoom, sendCommand } from '../online/client'
import { adoptSnapshot, sameSession } from '../online/adoption'
import type { Command, OnlineSession, OnlineSnapshot } from '../online/protocol'
import { Board2D } from './Board2D'
import { PieceIcon, pieceNames } from './PieceIcon'
import { playCue, unlockAudio } from './audio'
import { text } from './i18n'
import { firstSignal, fitsTask, lessons, openingReport, readSignalFrame, signalBoard } from './tutorial'
import { Modal } from './Modal'
import './signal.css'
const Board3D = lazy(() => import('./Board3D').then((m) => ({ default: m.Board3D })))
const SAVE = 'signal:save:1',
  SETTINGS = 'signal:settings:1',
  ROOM = 'signal:room:1',
  PENDING = 'signal:pending-command:1',
  ROOMS = 'signal:rooms:1'
type Settings = {
  lang: 'ru' | 'en'
  sound: boolean
  view: '3d' | '2d'
  level: number
  color: Side
  mode: 'bot' | 'local'
  flipped: boolean
}
const defaults: Settings = {
  lang: 'ru',
  sound: true,
  view: '3d',
  level: 3,
  color: 'white',
  mode: 'bot',
  flipped: false,
}
function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function hasStored(key: string) {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return false
  }
}
function settings(): Settings {
  const value = read(SETTINGS) as Partial<Settings> | null
  return {
    ...defaults,
    ...(value && typeof value === 'object'
      ? {
          lang: value.lang === 'en' ? 'en' : 'ru',
          sound: value.sound !== false,
          view: value.view === '2d' ? '2d' : '3d',
          level:
            typeof value.level === 'number' && value.level >= 1 && value.level <= 10
              ? Math.floor(value.level)
              : 3,
          color: value.color === 'black' ? 'black' : 'white',
          mode: value.mode === 'local' ? 'local' : 'bot',
          flipped: !!value.flipped,
        }
      : {}),
  }
}
function saved() {
  const data = read(SAVE) as {
    state?: GameState
    mode?: Settings['mode']
    color?: Side
    level?: number
    undo?: GameState[]
  } | null
  return data && validateState(data.state)
    ? {
        state: data.state,
        undo: Array.isArray(data.undo) ? data.undo.filter(validateState).slice(-60) : [],
        mode: data.mode === 'local' ? ('local' as const) : ('bot' as const),
        color: data.color === 'black' ? ('black' as const) : ('white' as const),
        level:
          typeof data.level === 'number' && data.level >= 1 && data.level <= 10
            ? Math.floor(data.level)
            : 3,
      }
    : null
}
function savedSession() {
  const s = read(ROOM) as OnlineSession | null
  return s &&
    typeof s.roomId === 'string' &&
    typeof s.token === 'string' &&
    /^[A-Za-z0-9_-]{43}$/.test(s.token) &&
    (s.side === 'white' || s.side === 'black')
    ? s
    : null
}
export function App() {
  const initial = useRef(saved()),
    [prefs, setPrefs] = useState<Settings>(() => ({
      ...settings(),
      ...(initial.current
        ? { mode: initial.current.mode, color: initial.current.color, level: initial.current.level }
        : {}),
    })),
    t = text[prefs.lang]
  const [match, setMatch] = useState({
    mode: initial.current?.mode ?? prefs.mode,
    color: initial.current?.color ?? prefs.color,
    level: initial.current?.level ?? prefs.level,
  })
  const [game, setGame] = useState<GameState>(initial.current?.state ?? createGame),
    [undo, setUndo] = useState<GameState[]>(initial.current?.undo ?? []),
    [started, setStarted] = useState(!!initial.current)
  const [menu, setMenu] = useState<'main' | 'new' | 'friend' | 'settings' | null>(
      initial.current || savedSession() ? null : 'new',
    ),
    [modal, setModal] = useState<'rules' | 'history' | 'replace' | 'resign' | null>(null)
  const [gameSelection, setSelected] = useState<number | null>(null),
    [promotion, setPromotion] = useState<Move[] | null>(null),
    [gameLinks, setShowNetwork] = useState(true),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const journal = useLessonJournal('signal',firstSignal,readSignalFrame)
  const [learning, setLearning] = useState(false)
  const frame = journal.frame
  const lesson = learning ? frame.index : null
  const lessonState = useMemo(() => learning ? signalBoard(frame) : null,[learning,frame])
  const lessonDone = !!frame.move
  const selected = learning ? frame.selected ?? null : gameSelection
  const showNetwork = learning ? !frame.hidden : gameLinks
  const flipped = learning ? !!frame.flipped : prefs.flipped
  const [session, setSession] = useState<OnlineSession | null>(savedSession),
    [online, setOnline] = useState<OnlineSnapshot | null>(null),
    [onlineError, setOnlineError] = useState(''),
    [onlineBusy, setOnlineBusy] = useState(false)
  const [roomCode, setRoomCode] = useState(
      () => new URLSearchParams(location.search).get('room') ?? '',
    ),
    [playerName, setPlayerName] = useState(''),
    [drawOffer, setDrawOffer] = useState<Side | null>(null)
  const [reducedMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const awaitingRoom = !!session && !online && lesson === null
  const state = lessonState ?? online?.state ?? game,
    activeSession = lesson === null ? session : null
  const sessionRef = useRef(session)
  sessionRef.current = session
  const soundEnabled = useRef(prefs.sound)
  soundEnabled.current = prefs.sound
  const lastOnline = useRef<OnlineSnapshot | null>(null)
  const net = useMemo(
    () => ({ white: network(state, 'white'), black: network(state, 'black') }),
    [state],
  )
  const moves = useMemo(() => legalMoves(state), [state]),
    checked = inCheck(state),
    selectedPiece = selected === null ? undefined : pieceAt(state, selected)
  const canAct =
    lesson !== null
      ? !lessonDone
      : online
        ? online.status === 'playing' && online.side === state.turn && !onlineBusy
        : !session &&
          started &&
          !menu &&
          !busy &&
          (match.mode === 'local' || state.turn === match.color)
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setPrefs((p) => ({ ...p, [key]: value }))
  const boardView = useBoardView(prefs.view, view => update('view', view))
  const persist = useCallback((key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
      return true
    } catch {
      setNotice('saveError')
      return false
    }
  }, [])
  useEffect(() => {
    persist(SETTINGS, prefs)
    document.documentElement.lang = prefs.lang
    document.title = `${t.title} · Iva Games`
  }, [prefs, persist, t.title])
  useEffect(() => {
    if (started)
      persist(SAVE, { state: game, undo, mode: match.mode, color: match.color, level: match.level })
  }, [game, undo, started, match, persist])
  useEffect(() => {
    if (!initial.current && hasStored(SAVE)) setNotice('recoverError')
    if (roomCode && !session) setMenu('friend')
  }, [])
  const erase = (key: string) => {
    try {
      localStorage.removeItem(key)
    } catch {
      setNotice('saveError')
    }
  }
  const acceptSnapshot = useCallback((next: OnlineSnapshot, requested: OnlineSession) => {
    setOnline((current) => adoptSnapshot(current, next, requested, sessionRef.current))
  }, [])
  const refreshOnline = useCallback(async () => {
    if (!session) return
    try {
      const next = await getRoom(session)
      if (sameSession(sessionRef.current, session)) {
        acceptSnapshot(next, session)
        setOnlineError('')
      }
    } catch (e) {
      if (sameSession(sessionRef.current, session))
        setOnlineError(e instanceof Error ? e.message : 'connection')
    }
  }, [session, acceptSnapshot])
  useEffect(() => {
    if (!session) return
    void refreshOnline()
    const timer = setInterval(() => {
      if (!document.hidden) void refreshOnline()
    }, 1200)
    return () => clearInterval(timer)
  }, [session, refreshOnline])
  useEffect(() => {
    if (!session) return
    const pending = read(PENDING) as {
      roomId?: string
      revision?: number
      command?: Command
      id?: string
    } | null
    if (
      pending?.roomId === session.roomId &&
      typeof pending.revision === 'number' &&
      pending.command &&
      typeof pending.id === 'string'
    ) {
      void sendCommand(session, pending.revision, pending.command, pending.id)
        .then((s) => {
          acceptSnapshot(s, session)
          if (sameSession(sessionRef.current, session)) erase(PENDING)
        })
        .catch((e: unknown) => {
          if (
            sameSession(sessionRef.current, session) &&
            e instanceof Error &&
            e.message !== 'connection'
          )
            erase(PENDING)
          void refreshOnline()
        })
    }
  }, [session, refreshOnline])
  function cue(before: GameState, after: GameState) {
    const last = after.history.at(-1)
    void playCue(
      after.result
        ? 'finish'
        : last?.move.promotion
          ? 'promotion'
          : inCheck(after)
            ? 'check'
            : last?.captured
              ? 'capture'
              : 'move',
      prefs.sound,
    )
    const delta =
      network(after, before.turn).connected.length - network(before, before.turn).connected.length
    if (delta && !after.result && !last?.captured)
      setTimeout(
        () => void playCue(delta > 0 ? 'connect' : 'disconnect', soundEnabled.current),
        150,
      )
  }
  useEffect(() => {
    const previous = lastOnline.current
    if (
      online &&
      previous?.roomId === online.roomId &&
      (online.state.ply > previous.state.ply || (online.state.result && !previous.state.result))
    )
      cue(previous.state, online.state)
    lastOnline.current = online
  }, [online?.revision, online?.roomId])
  function commit(next: GameState) {
    cue(game, next)
    setUndo((u) => [...u, game].slice(-60))
    setGame(next)
    setDrawOffer(null)
    setSelected(null)
    setPromotion(null)
  }
  const runOnline = async (command: Command) => {
    if (!session || !online || onlineBusy) return
    const id = crypto.randomUUID()
    persist(PENDING, { roomId: session.roomId, revision: online.revision, command, id })
    setOnlineBusy(true)
    try {
      const next = await sendCommand(session, online.revision, command, id)
      acceptSnapshot(next, session)
      if (!sameSession(sessionRef.current, session)) return
      erase(PENDING)
      setOnlineError('')
      setSelected(null)
      setPromotion(null)
    } catch (e) {
      if (!sameSession(sessionRef.current, session)) return
      const message = e instanceof Error ? e.message : 'connection'
      setOnlineError(message)
      if (message !== 'connection') erase(PENDING)
      await refreshOnline()
    } finally {
      if (sameSession(sessionRef.current, session)) setOnlineBusy(false)
    }
  }
  function execute(move: Move) {
    unlockAudio()
    if (lesson !== null) {
      if (!fitsTask(lesson,move)) {
        journal.edit({retry:true})
        return
      }
      const next = applyMove(state, move)
      cue(state, next)
      journal.advance({index:lesson,move,flipped,hidden:!showNetwork,
        selected: lesson === 1 ? square('d8') : lesson === 2 ? square('a5') : move.to})
      return
    }
    if (online) {
      void runOnline(move)
      return
    }
    commit(applyMove(game, move))
  }
  function onSquare(n: number) {
    if (menu) return
    unlockAudio()
    const options =
      selected === null || !canAct || state.result
        ? []
        : moves.filter((m) => m.from === selected && m.to === n)
    if (options.length) {
      if (options.length > 1) {
        setPromotion(options)
        return
      }
      execute(options[0])
      return
    }
    const piece = pieceAt(state, n)
    if (learning) {
      if (piece && selected !== n && (lessonDone || piece.color === state.turn || lesson === 2 && n === square('a5'))) {
        journal.edit({selected:n,retry:false})
      } else if (selected === n) journal.edit({selected:undefined,retry:false})
      else if (!lessonDone) journal.edit({retry:true})
      return
    }
    setSelected(piece && selected !== n ? n : null)
    setPromotion(null)
    void playCue('select', prefs.sound)
  }
  useEffect(() => {
    if (
      lesson !== null ||
      online ||
      session ||
      menu ||
      !started ||
      match.mode !== 'bot' ||
      game.turn === match.color ||
      game.result
    )
      return
    const worker = new Worker(new URL('../engine/search.worker.ts', import.meta.url), {
        type: 'module',
      }),
      id = crypto.randomUUID()
    let alive = true
    setBusy(true)
    worker.onmessage = (
      event: MessageEvent<{ id: string; action: EngineAction | null; error?: boolean }>,
    ) => {
      if (!alive || event.data.id !== id) return
      setBusy(false)
      if (event.data.error || !event.data.action) {
        setNotice(
          prefs.lang === 'ru'
            ? 'Не удалось выбрать ход. Откройте меню и продолжите.'
            : 'Could not choose a move. Open the menu and continue.',
        )
        return
      }
      const action = event.data.action
      commit('kind' in action ? claimDraw(game) : applyMove(game, action))
    }
    const timer = setTimeout(() => worker.postMessage({ id, state: game, level: match.level }), 350)
    return () => {
      alive = false
      clearTimeout(timer)
      worker.terminate()
      setBusy(false)
    }
  }, [game, match, started, menu, lesson, online, session])
  function startNew() {
    if ((started && !game.result) || (online && online.status !== 'finished')) {
      setModal('replace')
      return
    }
    replaceGame()
  }
  function replaceGame() {
    setMatch({ mode: prefs.mode, color: prefs.color, level: prefs.level })
    setGame(createGame())
    setUndo([])
    setStarted(true)
    setMenu(null)
    setModal(null)
    sessionRef.current = null
    setSession(null)
    setOnline(null)
    erase(ROOM)
    setLearning(false)
    setSelected(null)
    setNotice('')
    setDrawOffer(null)
    update('flipped', prefs.color === 'black')
  }
  function startLesson() {
    journal.begin()
    setLearning(true)
    setMenu(null)
    setNotice('')
    setPromotion(null)
  }
  function leaveLesson(setup = false) {
    setLearning(false)
    setMenu(setup ? 'new' : started || online ? 'main' : 'new')
  }
  function lessonCard(index: number) {
    const current = lessons[index], lang = prefs.lang, ru = lang === 'ru'
    const say = (a: string,b: string) => ru ? a : b
    const final = index === lessons.length - 1
    const report = final && lessonDone ? openingReport(state) : undefined
    const response = index === 1 && lessonDone && !frame.reply
    const message = frame.reply ? say(
      'Ладья с d8 видела своего короля по восьмому ряду. Этого хватило, чтобы взять коня. После каждого хода обе армии заново проверяют связь.',
      'The rook on d8 could see its king along the back rank, so it could take the knight. Both networks update after every move.') :
      report && !report.solved ? (report.lost.length ?
        say('Вне сети — ','Cut off at ') + report.lost.join(', ') +
        say('. Прежняя защита исчезла. Попробуйте более короткий шаг или другую пешку.',
          '. Those pieces lost their link. Try a shorter step or another pawn.') :
        say('Все 16 на связи. Но слоны по-прежнему заперты своими пешками. Освободите одну из их диагоналей.',
          'All 16 are connected, but your pawns still block both bishops. Clear one of their diagonals.')) :
      lessonDone ? current.success[lang] :
      frame.retry || frame.hint ? current.retry[lang] :
      index === 2 && selected === square('a5') ? say('Ладья связана с королём через слона. Выберите белого коня и разорвите эту цепь.',
        'The rook reaches its king through the bishop. Select the white knight and cut that chain.') :
      current.text[lang]
    return <section className="lesson-card" data-lesson={index+1}>
      <div className="lesson-dots" aria-hidden="true">
        {lessons.map((_, i) => <span className={i <= index ? 'done' : ''} key={i}/>)}
      </div>
      <h2>{current.title[lang]}</h2>
      <p role="status">{message}</p>
      {!lessonDone && <button onClick={() => journal.edit({hint:!frame.hint, retry:false})}>
        {frame.hint ? say('К задаче','Task') : say('Подсказка','Hint')}
      </button>}
      {response && <button className="primary" onClick={() => {
        const next = {...frame,reply:true,selected:square('d5')}
        cue(state,signalBoard(next))
        journal.advance(next)
      }}>{say('Показать ответ чёрных','Show Black’s reply')}</button>}
      {lessonDone && !response && !final && <button className="primary" onClick={() => journal.advance({
        index:index+1,flipped,hidden:!showNetwork,selected:index === 0 ? square('c3') : undefined,
      })}>{t.next}</button>}
      {report?.solved && <div className="signal-lesson-actions">
        <button className="primary" onClick={() => leaveLesson(true)}>{t.newGame}</button>
        <button onClick={() => {journal.finish();leaveLesson()}}>{t.finish}</button>
      </div>}
      {report && !report.solved && <button className="primary" onClick={journal.back}>{say('Попробовать иначе','Try another move')}</button>}
      <LessonNav game="signal" ru={ru} restart={journal.restart} back={journal.canBack ? journal.back :
        frame.retry || frame.hint ? journal.restart : undefined} failed={journal.failed} leave={() => leaveLesson()}/>
    </section>
  }
  const tutorialEntry = <TutorialEntry game="signal" language={prefs.lang} onStart={startLesson} resume={journal.resume}>
    {journal.resume ? prefs.lang === 'ru' ? 'Продолжить обучение' : 'Resume tutorial' : t.tutorial}
  </TutorialEntry>
  function undoMove() {
    if (!undo.length || online || lesson !== null) return
    let index = undo.length - 1
    if (match.mode === 'bot') while (index > 0 && undo[index].turn !== match.color) index--
    setGame(undo[index])
    setUndo(undo.slice(0, index))
    setSelected(null)
    setDrawOffer(null)
  }
  useDirectInvitation(id=>{
    if(!id){setMenu('friend');setOnlineError('missing');return}
    setMenu('friend')
    void enterRoom(true,id)
  })
  async function enterRoom(join: boolean, requested=roomCode.trim()) {
    setOnlineBusy(true)
    setOnlineError('')
    const archive = read(ROOMS) as Record<string, OnlineSession> | null
    const previous = join ? (session?.roomId===requested?session:archive?.[requested]) : null
    if (previous && typeof previous.token === 'string' && typeof previous.roomId === 'string') {
      try {
        const snapshot = await getRoom(previous)
        rememberSeat("signal",session,previous)
        persist(ROOM, previous)
        sessionRef.current = previous
        setSession(previous)
        acceptSnapshot(snapshot, previous)
        setMenu(null)
        update('flipped', snapshot.side === 'black')
        setOnlineBusy(false)
        return
      } catch {
        /* Expired archived seats may be joined with a fresh identity. */
      }
    }
    const tokenKey = `signal:pending-seat:${join ? requested : 'new'}`,
      token = (read(tokenKey) as string | null) || createToken()
    persist(tokenKey, token)
    try {
      const snapshot = join
        ? await joinRoom(requested, token, playerName)
        : await createRoom(token, playerName)
      const nextSession = {
        roomId: snapshot.roomId,
        token: snapshot.token ?? token,
        side: snapshot.side,
      }
      rememberSeat("signal",session,nextSession)
      persist(ROOM, nextSession)
      persist(
        ROOMS,
        Object.fromEntries(
          [
            ...Object.entries(archive ?? {}).filter(([id]) => id !== nextSession.roomId),
            [nextSession.roomId, nextSession],
          ].slice(-20),
        ),
      )
      erase(tokenKey)
      sessionRef.current = nextSession
      setSession(nextSession)
      acceptSnapshot(snapshot, nextSession)
      setMenu(null)
      setSelected(null)
      setLearning(false)
      update('flipped', snapshot.side === 'black')
    } catch (e) {
      setOnlineError(e instanceof Error ? e.message : 'connection')
    } finally {
      setOnlineBusy(false)
    }
  }
  function leaveRoom() {
    sessionRef.current = null
    setSession(null)
    setOnline(null)
    setOnlineError('')
    erase(ROOM)
    const url = new URL(location.href)
    url.searchParams.delete('room')
    history.replaceState(null, '', url)
    setMenu(started || online ? 'main' : 'new')
  }
  const topSide: Side = flipped ? 'white' : 'black',
    bottomSide: Side = flipped ? 'black' : 'white'
  const playerNameFor = (side: Side) => learning ? t[side] : online?.players[side]?.name || t[side]
  const boardProps = {
    state,
    checkedSquare: checked ? state.pieces.find(p => p.color === state.turn && p.kind === 'king')?.square : undefined,
    selected,
    targets: canAct ? moves.filter(m => m.from === selected).map(m => m.to) : [],
    guidance: lesson !== null && !lessonDone && frame.hint ?
      {from:square(lessons[lesson].from), to:square(lessons[lesson].to)} : undefined,
    onSquare,
    flipped,
    showNetwork,
    lang: prefs.lang,
    reducedMotion,
  }
  const last = state.history.at(-1),
    result = state.result,
    resultTitle = result ? (result.winner ? `${t[result.winner]} ${t.won}` : t.draw) : ''
  const opponent =
    match.mode === 'bot' ? `${t.bot} · ${t.level.toLowerCase()} ${match.level}/10` : t.black
  const status = awaitingRoom
    ? t.connecting
    : lesson !== null
      ? `${t.lesson} ${lesson + 1}/${lessons.length}`
      : online?.status === 'waiting'
        ? t.waiting
        : result
          ? resultTitle
          : busy
            ? t.thinking
            : `${t.turn}: ${t[state.turn]}${checked ? ' · ' + t.check : ''}`
  const selectedConnected =
    selectedPiece && net[selectedPiece.color].connected.includes(selectedPiece.id)
  const noticeText = notice ? (notice in t ? t[notice as keyof typeof t] : notice) : ''
  const matchSummary = (
    <div className="match-summary" data-has-move={!!last}>
      <div className="move-caption">
        {last ? (
          <>
            <span>
              {t.moveCount} {Math.ceil(state.ply / 2)}
            </span>
            <strong>
              {squareName(last.move.from)} — {squareName(last.move.to)}
            </strong>
            <small>
              {last.connectedAfter - last.connectedBefore > 0 ? '+' : ''}
              {last.connectedAfter - last.connectedBefore} {t.connected}
            </small>
          </>
        ) : (
          <span>{t.how}</span>
        )}
      </div>
      {!online && (
        <p className="opponent-label">
          {match.mode === 'bot' ? opponent : t.local}
        </p>
      )}
    </div>
  )
  return (
    <div className="signal-app">
      <header className="topbar">
        <a className="brand" href="/" aria-label={t.catalogue}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="21" r="3" />
            <path
              d="M8 15a11 11 0 0 1 16 0M3 10a18 18 0 0 1 26 0M16 24v5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <span>{t.title}</span>
        </a>
        <span className="topline">{t.subtitle}</span>
        <nav>
          <button
            onClick={() => {
              if (learning) { leaveLesson(); return }
              setMenu(menu ? null : 'main')
              setSelected(null)
            }}
          >
            {t.menu}
          </button>
          <button
            className="language"
            onClick={() => update('lang', prefs.lang === 'ru' ? 'en' : 'ru')}
            aria-label={t.language}
          >
            {prefs.lang === 'ru' ? 'EN' : 'RU'}
          </button>
        </nav>
      </header>
      <main className="play-layout" data-menu={menu || undefined} data-teaching={learning || undefined}>
        <section className="table-area" aria-label={t.view}>
          <div className="player-row">
            <span className={`player-marker ${topSide}`} />
            <strong>{playerNameFor(topSide)}</strong>
            <span className="connection-count">
              {awaitingRoom
                ? '—'
                : `${net[topSide].connected.length}/${state.pieces.filter((p) => p.color === topSide).length} ${t.connected}`}
            </span>
          </div>
          <div ref={boardView.host} className={`board-frame ${boardView.view === '3d' ? 'three' : 'flat'}`}>
            {awaitingRoom ? (
              <div className="room-loading" role="status">
                {t.connecting}
              </div>
            ) : boardView.view === '3d' ? (
              <Suspense fallback={<Board2D {...boardProps} />}>
                <Board3D {...boardProps} fallback={boardView.fallback} />
              </Suspense>
            ) : (
              <Board2D {...boardProps} />
            )}
            {!awaitingRoom && boardView.view === '3d' && (
              <div className="board-access">
                <Board2D {...boardProps} />
              </div>
            )}
            {menu && <div className="board-veil" aria-hidden="true" />}
          </div>
          <div className="player-row">
            <span className={`player-marker ${bottomSide}`} />
            <strong>{playerNameFor(bottomSide)}</strong>
            <span className="connection-count">
              {awaitingRoom
                ? '—'
                : `${net[bottomSide].connected.length}/${state.pieces.filter((p) => p.color === bottomSide).length} ${t.connected}`}
            </span>
          </div>
          <div className="board-tools">{boardView.view === '3d' && <ChessCameraControl ru={prefs.lang === 'ru'} />}
            <button
              onClick={boardView.toggle}
              aria-label={`${t.view}: ${boardView.view === '3d' ? '2D' : '3D'}`}
            >
              {boardView.view === '3d' ? '2D' : '3D'}
            </button>
            <button onClick={() => learning ? journal.edit({hidden:showNetwork}) : setShowNetwork(!showNetwork)} aria-pressed={showNetwork}>
              {t.network}
            </button>
            <button onClick={() => learning ? journal.edit({flipped:!flipped}) : update('flipped', !prefs.flipped)}>{t.flip}</button>
            <button
              className="sound-button"
              onClick={() => {
                unlockAudio()
                update('sound', !prefs.sound)
              }}
              aria-pressed={prefs.sound}
              aria-label={`${t.sound}: ${prefs.sound ? t.on : t.off}`}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 9h4l5-4v14l-5-4H3z" />
                {prefs.sound ? (
                  <path d="M16 8q5 4 0 8M19 5q8 7 0 14" fill="none" />
                ) : (
                  <path d="m16 9 6 6m0-6-6 6" />
                )}
              </svg>
            </button>
          </div>
        </section>
        <aside className="command-panel">
          {noticeText && (
            <p role="status" className="notice">
              {String(noticeText)}
            </p>
          )}
          {menu ? (
            <>
              <div className="panel-heading">
                <ChessCollectionLink lang={prefs.lang} />
                <h1>
                  {menu === 'main'
                    ? t.title
                    : menu === 'new'
                      ? t.newGame
                      : menu === 'friend'
                        ? t.friend
                        : t.settings}
                </h1>
              </div>
              {menu === 'main' && (
                <>
                  <p className="intro">{t.how}</p>
                  {started || online ? (
                    <button className="primary" onClick={() => setMenu(null)}>
                      {t.continue}
                    </button>
                  ) : (
                    <button className="primary" onClick={() => setMenu('new')}>
                      {t.newGame}
                    </button>
                  )}
                  <div className="menu-list">
                    {started && <button onClick={() => setMenu('new')}>{t.newGame}</button>}
                    <button onClick={() => setModal('rules')}>{t.rules}</button>
                    {tutorialEntry}
                    <button onClick={() => setMenu('friend')}>{t.friend}</button>
                    <button onClick={() => setMenu('settings')}>{t.settings}</button>
                  </div>
                </>
              )}
              {menu === 'new' && (
                <>
                  {prefs.mode === 'bot' && <>
                    <label>
                      {t.level}
                      <select
                        value={prefs.level}
                        onChange={(e) => update('level', Number(e.target.value))}
                      >
                        {presets.map((p) => (
                          <option value={p.level} key={p.level}>
                            {p.level}/10 · ≈{p.elo} {t.engineElo}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>}
                  <button className="primary" onClick={startNew}>
                    {t.start}
                  </button>
                  <details>
                    <summary>{t.other}</summary>
                    <label>
                      {t.color}
                      <select
                        value={prefs.color}
                        onChange={(e) => update('color', e.target.value as Side)}
                      >
                        <option value="white">{t.white}</option>
                        <option value="black">{t.black}</option>
                      </select>
                    </label>
                    <label>
                      {t.friend}
                      <select
                        value={prefs.mode}
                        onChange={(e) => update('mode', e.target.value as Settings['mode'])}
                      >
                        <option value="bot">{t.bot}</option>
                        <option value="local">{t.local}</option>
                      </select>
                    </label>
                    <p className="intro">{t.how}</p>
                  </details>
                  <div className="menu-list compact">
                    <button onClick={() => setModal('rules')}>{t.rules}</button>
                    {tutorialEntry}
                    <button onClick={() => setMenu('friend')}>{t.friend}</button>
                    <button onClick={() => setMenu('settings')}>{t.settings}</button>
                    {started && <button onClick={() => setMenu(null)}>{t.continue}</button>}
                  </div>
                </>
              )}
              {menu === 'friend' && (
                <>
                  <button
                    className="secondary"
                    onClick={() => {
                      update('mode', 'local')
                      setMenu('new')
                    }}
                  >
                    {t.local}
                  </button>
                  <div className="online-form">
                    <h3>{t.online}</h3>
                    <label>
                      {t.name}
                      <input
                        maxLength={32}
                        value={playerName}
                        placeholder={prefs.lang === 'ru' ? 'Игрок' : 'Player'}
                        onChange={(e) => setPlayerName(e.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={onlineBusy}
                      onClick={() => void enterRoom(false)}
                    >
                      {onlineBusy ? t.connecting : t.create}
                    </button>
                    <label>
                      {t.room}
                      <input
                        value={roomCode}
                        maxLength={80}
                        onChange={(e) => setRoomCode(e.target.value)}
                        autoComplete="off"
                      />
                    </label>
                    <button
                      className="secondary"
                      disabled={onlineBusy || !roomCode.trim()}
                      onClick={() => void enterRoom(true)}
                    >
                      {t.join}
                    </button>
                    {onlineError && (
                      <p className="notice" role="alert">
                        {t[onlineError as 'connection'] ?? t.connection}
                      </p>
                    )}
                  </div>
                  <button onClick={() => setMenu('main')}>{t.back}</button>
                </>
              )}
              {menu === 'settings' && (
                <>
                  <label>
                    {t.language}
                    <select
                      value={prefs.lang}
                      onChange={(e) => update('lang', e.target.value as Settings['lang'])}
                    >
                      <option value="ru">Русский</option>
                      <option value="en">English</option>
                    </select>
                  </label>
                  <label>
                    {t.view}
                    <select
                      value={boardView.view}
                      onChange={(e) => boardView.select(e.target.value as Settings['view'])}
                    >
                      <option value="3d">3D</option>
                      <option value="2d">2D</option>
                    </select>
                  </label>
                  <label className="toggle">
                    <input
                      type="checkbox"
                      checked={prefs.sound}
                      onChange={(e) => {
                        unlockAudio()
                        update('sound', e.target.checked)
                      }}
                    />
                    {t.sound}
                  </label>
                  <button
                    className="primary"
                    onClick={() => setMenu(started || online ? null : 'new')}
                  >
                    {t.back}
                  </button>
                  <button onClick={() => setModal('rules')}>{t.rules}</button>
                </>
              )}
            </>
          ) : (
            <>
              <div className="status" aria-live="polite">
                <span className={`status-light ${checked ? 'warning' : ''}`} />
                <h1>{status}</h1>
              </div>
              {lesson !== null ? lessonCard(lesson) : result ? (
                <section className="result-card">
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <path
                      d="M28 14h44v26c0 16-11 29-22 29S28 56 28 40zm22 55v14M32 87h36M28 23H13v17c0 13 13 17 20 17m39-34h15v17c0 13-13 17-20 17"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                    />
                  </svg>
                  <h2>{resultTitle}</h2>
                  <p>{t[result.reason]}</p>
                  <button
                    className="primary"
                    onClick={() => (online ? void enterRoom(false) : setMenu('new'))}
                  >
                    {t.rematch}
                  </button>
                  <button onClick={() => setModal('history')}>{t.history}</button>
                </section>
              ) : (
                <>
                  {online?.status === 'waiting' ? (
                    <div className="invite-panel">
                      <p>{t.invite}</p>
                      <InviteAddress game="signal" roomId={online.roomId} ru={prefs.lang==="ru"}/>
                      <p>
                        {t.room}: <strong>{online.roomId}</strong>
                      </p>
                    </div>
                  ) : (
                    <>
                      <section className="inspector">
                        {selectedPiece ? (
                          <>
                            <div className="inspector-piece">
                              <PieceIcon
                                kind={selectedPiece.kind}
                                color={selectedPiece.color}
                                connected={!!selectedConnected}
                              />
                              <div>
                                <h2>
                                  {pieceNames[prefs.lang][selectedPiece.kind]}{' '}
                                  <span>{squareName(selectedPiece.square)}</span>
                                </h2>
                                <p>{selectedConnected ? t.connected : t.offline}</p>
                              </div>
                            </div>
                            <p>{selectedConnected ? t.canAttack : t.quietOnly}</p>
                          </>
                        ) : (
                          <>
                            <div className="relay-emblem" aria-hidden="true">
                              <span />
                              <span />
                              <span />
                            </div>
                            <h2>{t.choosePiece}</h2>
                            <p>{t.linkHint}</p>
                          </>
                        )}
                      </section>
                      {matchSummary}
                    </>
                  )}
                  {drawOffer && (
                    <button
                      className="secondary"
                      onClick={() => {
                        commit({ ...game, result: { winner: null, reason: 'agreement' } })
                        setDrawOffer(null)
                      }}
                    >
                      {t.accept}
                    </button>
                  )}
                  {online?.state.drawOffer && online.state.drawOffer !== online.side && (
                    <button
                      className="secondary"
                      onClick={() => void runOnline({ kind: 'accept-draw' })}
                    >
                      {t.accept}
                    </button>
                  )}
                  <div className="game-actions">
                    <button onClick={() => setModal('rules')}>{t.rules}</button>
                    <button onClick={() => setModal('history')}>{t.history}</button>
                    {!online && undo.length > 0 && (
                      <button disabled={busy} onClick={undoMove}>
                        {t.undo}
                      </button>
                    )}
                    {canClaimDraw(state) && (
                      <button
                        disabled={!canAct}
                        onClick={() =>
                          online ? void runOnline({ kind: 'claim-draw' }) : commit(claimDraw(game))
                        }
                      >
                        {t.claim}
                      </button>
                    )}
                    {(online || match.mode === 'local') && (
                      <button
                        disabled={!!drawOffer}
                        onClick={() =>
                          online ? void runOnline({ kind: 'offer-draw' }) : setDrawOffer(game.turn)
                        }
                      >
                        {drawOffer ? t.offered : t.offer}
                      </button>
                    )}
                    <button onClick={() => setModal('resign')}>{t.resignAction}</button>
                  </div>
                </>
              )}
              {onlineError && (
                <p role="alert" className="notice">
                  {t[onlineError as 'connection'] ?? t.connection}
                  <button onClick={() => void refreshOnline()}>{t.retry}</button>
                </p>
              )}
              {activeSession && (
                <button className="leave-room" onClick={leaveRoom}>
                  {t.leave}
                </button>
              )}
            </>
          )}

        </aside>
      </main>
      {modal && (
        <Modal
          title={
            modal === 'rules'
              ? t.rules
              : modal === 'history'
                ? t.history
                : modal === 'replace'
                  ? t.newGame
                  : t.resignAction
          }
          closeLabel={t.close}
          onClose={() => setModal(null)}
        >
          {modal === 'rules' && (
            <div className="rules-copy">
              <RulesText language={prefs.lang} {...guide[prefs.lang]} />
              <p className="credits">
                {prefs.lang === 'ru' ? 'Звуки' : 'Audio'}: Kenney · CC0.{' '}
                {prefs.lang === 'ru' ? 'Модели и оформление' : 'Models and design'}: Iva Games.
              </p>
            </div>
          )}
          {modal === 'history' && (
            <>
              {matchSummary}
              <ol className="history-list">
                {state.history.map((h, i) => (
                  <li key={i}>
                    <span>{t[h.color]}</span>
                    <PieceIcon kind={h.piece} color={h.color} />
                    <strong>
                      {squareName(h.move.from)} — {squareName(h.move.to)}
                    </strong>
                    {h.captured && <span>× {pieceNames[prefs.lang][h.captured]}</span>}
                    {h.move.promotion && <span>↑ {pieceNames[prefs.lang][h.move.promotion]}</span>}
                  </li>
                ))}
              </ol>
            </>
          )}
          {modal === 'replace' && (
            <>
              <p>{t.confirmNew}</p>
              <div className="dialog-actions">
                <button onClick={() => setModal(null)}>{t.cancel}</button>
                <button className="primary" onClick={replaceGame}>
                  {t.replace}
                </button>
              </div>
            </>
          )}
          {modal === 'resign' && (
            <>
              <p>{t.resignConfirm}</p>
              <div className="dialog-actions">
                <button onClick={() => setModal(null)}>{t.cancel}</button>
                <button
                  className="primary"
                  onClick={() => {
                    if (online) void runOnline({ kind: 'resign' })
                    else commit(resign(game, match.mode === 'bot' ? match.color : game.turn))
                    setModal(null)
                  }}
                >
                  {t.resignAction}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
      {promotion && (
        <Modal title={t.promotion} closeLabel={t.cancel} onClose={() => setPromotion(null)}>
          <div className="promotion-options">
            {promotion.map((m) => (
              <button key={m.promotion} onClick={() => execute(m)}>
                <PieceIcon kind={m.promotion!} color={state.turn} />
                <span>{pieceNames[prefs.lang][m.promotion!]}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
