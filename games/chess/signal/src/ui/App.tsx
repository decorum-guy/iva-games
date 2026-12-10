import { ChessCameraControl, useChessCameraOpening } from '@iva-games/chess-table/camera'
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
import { lessons } from './tutorial'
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
  useChessCameraOpening(menu === null)
  const [selected, setSelected] = useState<number | null>(null),
    [promotion, setPromotion] = useState<Move[] | null>(null),
    [showNetwork, setShowNetwork] = useState(true),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const [lesson, setLesson] = useState<number | null>(null),
    [lessonState, setLessonState] = useState<GameState | null>(null),
    [lessonDone, setLessonDone] = useState(false)
  const [session, setSession] = useState<OnlineSession | null>(savedSession),
    [online, setOnline] = useState<OnlineSnapshot | null>(null),
    [onlineError, setOnlineError] = useState(''),
    [onlineBusy, setOnlineBusy] = useState(false)
  const [roomCode, setRoomCode] = useState(
      () => new URLSearchParams(location.search).get('room') ?? '',
    ),
    [playerName, setPlayerName] = useState(''),
    [copied, setCopied] = useState(false),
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
      const current = lessons[lesson]
      if (squareName(move.from) !== current.from || squareName(move.to) !== current.to) {
        setNotice(prefs.lang === 'ru' ? 'Попробуйте указанный ход.' : 'Try the indicated move.')
        return
      }
      const next = applyMove(state, move)
      cue(state, next)
      setLessonState(next)
      setLessonDone(true)
      setSelected(null)
      setPromotion(null)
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
    setLesson(null)
    setLessonState(null)
    setSelected(null)
    setNotice('')
    setDrawOffer(null)
    update('flipped', prefs.color === 'black')
  }
  function startLesson() {
    setLesson(0)
    setLessonState(lessons[0].state())
    setLessonDone(false)
    setMenu(null)
    setSelected(square(lessons[0].from))
    setNotice('')
    setShowNetwork(true)
  }
  function finishLesson() {
    setLesson(null)
    setLessonState(null)
    setLessonDone(false)
    setSelected(null)
    setMenu(started || online ? 'main' : 'new')
  }
  function nextLesson() {
    if (lesson === null) return
    if (lesson === lessons.length - 1) {
      finishLesson()
      return
    }
    const next = lesson + 1
    setLesson(next)
    setLessonState(lessons[next].state())
    setLessonDone(false)
    setSelected(square(lessons[next].from))
    setNotice('')
  }
  function undoMove() {
    if (!undo.length || online || lesson !== null) return
    let index = undo.length - 1
    if (match.mode === 'bot') while (index > 0 && undo[index].turn !== match.color) index--
    setGame(undo[index])
    setUndo(undo.slice(0, index))
    setSelected(null)
    setDrawOffer(null)
  }
  async function enterRoom(join: boolean) {
    setOnlineBusy(true)
    setOnlineError('')
    const archive = read(ROOMS) as Record<string, OnlineSession> | null
    const previous = join ? archive?.[roomCode.trim()] : null
    if (previous && typeof previous.token === 'string' && typeof previous.roomId === 'string') {
      try {
        const snapshot = await getRoom(previous)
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
    const tokenKey = `signal:pending-seat:${join ? roomCode : 'new'}`,
      token = (read(tokenKey) as string | null) || createToken()
    persist(tokenKey, token)
    try {
      const snapshot = join
        ? await joinRoom(roomCode.trim(), token, playerName)
        : await createRoom(token, playerName)
      const nextSession = {
        roomId: snapshot.roomId,
        token: snapshot.token ?? token,
        side: snapshot.side,
      }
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
      setLesson(null)
      setLessonState(null)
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
  const topSide: Side = prefs.flipped ? 'white' : 'black',
    bottomSide: Side = prefs.flipped ? 'black' : 'white'
  const playerNameFor = (side: Side) => online?.players[side]?.name || t[side]
  const boardProps = {
    state,
    checkedSquare: checked ? state.pieces.find(p => p.color === state.turn && p.kind === 'king')?.square : undefined,
    selected,
    targets: canAct
      ? moves
          .filter(
            (m) =>
              m.from === selected &&
              (lesson === null ||
                (m.from === square(lessons[lesson].from) && m.to === square(lessons[lesson].to))),
          )
          .map((m) => m.to)
      : [],
    guidance:
      lesson !== null && !lessonDone
        ? { from: square(lessons[lesson].from), to: square(lessons[lesson].to) }
        : undefined,
    onSquare,
    flipped: prefs.flipped,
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
      <main className="play-layout" data-menu={menu || undefined}>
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
          <div className={`board-frame ${prefs.view === '3d' ? 'three' : 'flat'}`}>
            {awaitingRoom ? (
              <div className="room-loading" role="status">
                {t.connecting}
              </div>
            ) : prefs.view === '3d' ? (
              <Suspense fallback={<Board2D {...boardProps} />}>
                <Board3D {...boardProps} fallback={() => update('view', '2d')} />
              </Suspense>
            ) : (
              <Board2D {...boardProps} />
            )}
            {!awaitingRoom && prefs.view === '3d' && (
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
          <div className="board-tools">{prefs.view === '3d' && <ChessCameraControl ru={prefs.lang === 'ru'} />}
            <button
              onClick={() => update('view', prefs.view === '3d' ? '2d' : '3d')}
              aria-label={`${t.view}: ${prefs.view === '3d' ? '2D' : '3D'}`}
            >
              {prefs.view === '3d' ? '2D' : '3D'}
            </button>
            <button onClick={() => setShowNetwork(!showNetwork)} aria-pressed={showNetwork}>
              {t.network}
            </button>
            <button onClick={() => update('flipped', !prefs.flipped)}>{t.flip}</button>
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
                    <button onClick={startLesson}>{t.tutorial}</button>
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
                    <button onClick={startLesson}>{t.tutorial}</button>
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
                      value={prefs.view}
                      onChange={(e) => update('view', e.target.value as Settings['view'])}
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
              {lesson !== null ? (
                <section className="lesson-card">
                  <div className="lesson-dots">
                    {lessons.map((_, i) => (
                      <span className={i <= lesson ? 'done' : ''} key={i} />
                    ))}
                  </div>
                  <h2>{lessons[lesson].title[prefs.lang]}</h2>
                  <p>
                    {lessonDone
                      ? lessons[lesson].success[prefs.lang]
                      : lessons[lesson].text[prefs.lang]}
                  </p>
                  {lessonDone ? (
                    <button className="primary" onClick={nextLesson}>
                      {lesson === lessons.length - 1 ? t.finish : t.next}
                    </button>
                  ) : (
                    <span className="lesson-move">
                      <span className="lesson-number">1</span> {lessons[lesson].from} →{' '}
                      <span className="lesson-number">2</span> {lessons[lesson].to}
                    </span>
                  )}
                  <button onClick={finishLesson}>{t.skip}</button>
                </section>
              ) : result ? (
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
                      <input
                        readOnly
                        value={`${location.origin}${location.pathname}?room=${online.roomId}`}
                        aria-label={t.invite}
                      />
                      <button
                        className="primary"
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(
                              `${location.origin}${location.pathname}?room=${online.roomId}`,
                            )
                            .then(() => setCopied(true))
                            .catch(() => setCopied(false))
                        }}
                      >
                        {copied ? t.copied : t.copy}
                      </button>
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
