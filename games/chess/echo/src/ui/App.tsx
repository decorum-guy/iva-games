import { useLessonJournal } from '@iva-games/chess-guide/lesson'
import { firstEcho, readEchoFrame, echoLesson, type Phase } from './lesson'
import { EchoTutor } from './EchoTutor'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { ChessCameraControl } from '@iva-games/chess-table/camera'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { activeCaptures, apply, material, options, origin, resign, start, tokens } from '../core/echo.ts'
import type { Action } from '../core/echo.ts'
import { checked, King, name, notation, opposite, play, sign, square } from '../core/position.ts'
import type { Side } from '../core/position.ts'
import Board, { imageUrl, pieceLabel } from './Board'
import { activate, archive, emptyRating, persist, restore } from './storage'
import type { Match, Mode } from './storage'
import { roomPattern } from './network'
import useRoom from './useRoom'

type Screen = 'home' | 'game' | 'friend' | 'settings' | 'rules' | 'lesson' | 'new' | 'archive'
type Lang = 'ru' | 'en'
interface Prefs {
  language: Lang
  three: boolean
  angle: 0 | 1 | 2
  sound: boolean
  level: number
  side: Side
  mode: Mode
}
const defaults: Prefs = {
  language: 'ru',
  three: true,
  angle: 0,
  sound: true,
  level: 4,
  side: 'white',
  mode: 'practice',
}
function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem('echo.prefs') ?? '{}')
    return {
      ...defaults,
      ...p,
      level: Math.max(1, Math.min(10, Number(p.level) || 4)),
      language: p.language === 'en' ? 'en' : 'ru',
    }
  } catch {
    return defaults
  }
}
const fresh = start()
const anchors = (n: number) => 200 + 200 * n
const marks = ['', '♙', '♘', '♗', '♖', '♕', '♔']
function moveText(a: Action) {
  return name(a.from) + '–' + name(a.to) + (a.promotion ? '=' + marks[a.promotion] : '')
}
function targetFromInput(text: string) {
  try {
    const url = new URL(text, window.location.href)
    return new URLSearchParams(url.hash.slice(1)).get('room') ?? url.searchParams.get('room') ?? text.trim()
  } catch {
    return text.trim()
  }
}
function linkedRoom() {
  return new URLSearchParams(location.hash.slice(1)).get('room') ?? new URLSearchParams(location.search).get('room')
}
export default function App() {
  const lastRoomEvent = useRef<{ id: string; count: number; ended: boolean } | null>(null)
  const [pref, setPref] = useState<Prefs>(readPrefs),
    [screen, setScreen] = useState<Screen>('home'),
    [match, setMatch] = useState<Match | null>(null),
    [rating, setRating] = useState(emptyRating),
    [loaded, setLoaded] = useState(false)
  const [matchSelected, select] = useState<number | null>(null),
    [matchReplacing, setReplacing] = useState(false),
    [matchPending, setPending] = useState<Action | null>(null),
    [promote, setPromote] = useState<Action[]>([]),
    [matchFlipped, flip] = useState(false),
    [error, setError] = useState('')
  const [online, setOnline] = useState(false),
    [roomInput, setRoomInput] = useState(() => linkedRoom() ?? ''),
    [copied, setCopied] = useState(false)
  const [savedGames, setSavedGames] = useState<Match[]>([])
  const [confirm, setConfirm] = useState<'new' | 'resign' | null>(null),
    [history, setHistory] = useState(false),
    [returnTo, setReturnTo] = useState<Screen>('home')
  const invitation = useRef(linkedRoom())
  const attemptedInvite = useRef<string | null>(null)
  const [visible, setVisible] = useState(() => !document.hidden)
  const [busy, setBusy] = useState(false),
    saving = useRef(false),
    soundRef = useRef(pref.sound),
    audioCache = useRef(new Map<string, HTMLAudioElement>()),
    selectionVersion = useRef(''),
    gameRef = useRef(match)
  gameRef.current = match
  soundRef.current = pref.sound
  const net = useRoom(),
    ru = pref.language === 'ru',
    t = (ruText: string, en: string) => (ru ? ruText : en)
  const journal = useLessonJournal('echo',firstEcho,readEchoFrame)
  const frame = journal.frame
  const lesson = screen === 'lesson',
    course = useMemo(() => echoLesson(lesson ? frame : firstEcho), [lesson, frame]),
    selected = lesson ? frame.selected ?? null : matchSelected,
    replacing = lesson ? course.replacing : matchReplacing,
    pending = lesson ? course.pending : matchPending,
    flipped = lesson ? !!frame.flipped : matchFlipped,
    network = online && !!net.snap,
    game = lesson ? course.board : network ? net.snap!.state : (match?.state ?? fresh)
  const localMode = match?.mode ?? 'practice',
    side = game.pos.turn,
    seat = network ? net.snap!.side : (match?.human ?? pref.side)
  const isPlay = screen === 'game' || lesson,
    readOnly =
      !isPlay ||
      !!game.result ||
      busy ||
      net.busy ||
      (!lesson &&
        (network ? net.snap!.status !== 'playing' || seat !== side : localMode !== 'local' && side !== seat))
  const context = origin(game, replacing ? 'echo' : 'move')
  const choices = useMemo(() => options(game, replacing ? 'echo' : 'move'), [game, replacing]),
    canEcho = useMemo(() => options(game, 'echo').length > 0, [game])
  const shownBoard = useMemo(
    () => (pending ? play(context, pending).board : context.board),
    [pending, context],
  )
  const last = game.journal.at(-1),
    past = last ? [last.action.from, last.action.to] : []
  const checkedKing = !pending && checked(context) ? context.board.indexOf(sign(context.turn) * King) : -1
  const clear = useCallback(() => {
    select(null)
    setReplacing(false)
    setPending(null)
    setPromote([])
  }, [])
  const cue = useCallback((id: string) => {
    if (!soundRef.current) return
    try {
      let a = audioCache.current.get(id)
      if (!a) {
        a = new Audio('/assets/echo/' + id + '.wav')
        a.volume = 0.58
        audioCache.current.set(id, a)
      }
      a.currentTime = 0
      void a.play().catch(() => {})
    } catch {
      /* Audio is optional. */
    }
  }, [])
  useEffect(() => {
    if (!network || !net.snap) {
      lastRoomEvent.current = null
      return
    }
    const { roomId, state } = net.snap,
      old = lastRoomEvent.current,
      count = state.journal.length,
      ended = !!state.result
    if (old?.id === roomId) {
      const event = state.journal.at(-1)
      if (ended && !old.ended) cue('end')
      else if (count > old.count && event)
        cue(
          event.action.kind === 'echo'
            ? 'echo'
            : checked(state.pos)
              ? 'check'
              : event.captured
                ? 'capture'
                : 'move',
        )
    }
    lastRoomEvent.current = { id: roomId, count, ended }
  }, [network, net.snap, cue])
  useEffect(() => {
    document.documentElement.lang = pref.language
    document.title = ru ? 'Эхо · Iva Games' : 'Echo · Iva Games'
    try {
      localStorage.setItem('echo.prefs', JSON.stringify(pref))
    } catch {
      /* settings stay in this tab */
    }
  }, [pref, ru])
  useEffect(() => {
    let mounted = true
    restore()
      .then((x) => {
        if (mounted) {
          setMatch(x.match)
          setRating(x.rating)
        }
      })
      .catch(() => {
        if (mounted) setError('storage')
      })
      .finally(() => {
        if (mounted) setLoaded(true)
      })
    const id = linkedRoom()
    if (id !== null) {
      setScreen('friend')
      setRoomInput(id)
    }
    return () => {
      mounted = false
    }
  }, [])
  useEffect(() => {
    const id = invitation.current
    if (screen !== 'friend' || id === null || id === net.seat?.roomId || attemptedInvite.current === id) return
    attemptedInvite.current = id
    if (!roomPattern.test(id)) { setError('roomMissing'); return }
    void net.connect(id)
  }, [screen, net.seat?.roomId])
  useEffect(() => {
    if (invitation.current && invitation.current === net.seat?.roomId && net.snap && screen === 'friend') {
      invitation.current = null
      setOnline(true)
      flip(net.snap.side === 'black')
      setScreen('game')
    }
  }, [roomInput, net.seat, net.snap, screen])
  useEffect(() => {
    if (lesson) return
    const v = game.journal.length + '/' + (network ? net.snap?.revision : '') + '/' + (match?.id ?? '')
    if (selectionVersion.current !== v) {
      selectionVersion.current = v
      clear()
    }
  }, [lesson, game.journal.length, network, net.snap?.revision, match?.id, clear])
  const write = useCallback(async (m: Match, expected: number | null) => {
    if (saving.current) return false
    saving.current = true
    setBusy(true)
    try {
      const r = await persist(m, expected)
      setMatch(m)
      setRating(r)
      setError('')
      return true
    } catch {
      setError('storage')
      try {
        const x = await restore()
        setMatch(x.match)
        setRating(x.rating)
      } catch {
        /* keep last known board */
      }
      return false
    } finally {
      saving.current = false
      setBusy(false)
    }
  }, [])
  async function newGame(mode: Mode, initial = start()) {
    const m: Match = {
      id: crypto.randomUUID(),
      mode,
      level: pref.level,
      human: pref.side,
      revision: 0,
      state: initial,
    }
    if (await write(m, null)) {
      window.history.replaceState(null, '', location.pathname + location.search)
      invitation.current = null
      setOnline(false)
      setScreen('game')
      setHistory(false)
      setConfirm(null)
      flip(mode !== 'local' && pref.side === 'black')
      clear()
    }
  }
  function askNew(mode: Mode) {
    if (match && !match.state.result) {
      setPref((p) => ({ ...p, mode }))
      setConfirm('new')
    } else void newGame(mode)
  }
  const advance = useCallback(
    async (a: Action, base: Match) => {
      if (gameRef.current?.id !== base.id || gameRef.current.revision !== base.revision) return
      const next = apply(base.state, a)
      if (await write({ ...base, state: next, revision: base.revision + 1 }, base.revision)) {
        const entry = next.journal.at(-1)!
        cue(
          next.result
            ? 'end'
            : a.kind === 'echo'
              ? 'echo'
              : checked(next.pos)
                ? 'check'
                : entry.captured
                  ? 'capture'
                  : 'move',
        )
        clear()
      }
    },
    [write, clear, cue],
  )
  useEffect(() => {
    if (
      screen !== 'game' ||
      online ||
      !match ||
      match.mode === 'local' ||
      match.state.result ||
      match.human === match.state.pos.turn ||
      !visible
    )
      return
    let stopped = false
    const w = new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => w.postMessage({ state: match.state, level: match.level }), 280)
    w.onmessage = (e) => {
      if (!stopped && e.data) void advance(e.data as Action, match)
    }
    w.onerror = () => {
      if (!stopped) setError('engine')
    }
    return () => {
      stopped = true
      clearTimeout(timer)
      w.terminate()
    }
  }, [screen, online, match, advance, visible])
  useEffect(() => {
    const on = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  const errorText = (code: string) =>
    code === 'storage'
      ? t(
          'Не удалось сохранить позицию. Открыта последняя сохранённая партия.',
          'Could not save this position. The last saved game is open.',
        )
      : code === 'engine'
        ? t(
            'Движок не ответил. Вернитесь в меню и продолжите партию.',
            'Engine unavailable. Return to the menu and continue.',
          )
        : code === 'roomFull'
          ? t('Оба места в комнате заняты.', 'Both seats are taken.')
          : code === 'roomMissing'
            ? t('Комната не найдена. Проверьте ссылку.', 'Room not found. Check the link.')
            : t(
                'Не удалось получить ответ комнаты. Позиция сверяется с сервером.',
                'Room unavailable. Checking the last confirmed position.',
              )
  function tutorial() {
    clear()
    journal.begin()
    setScreen('lesson')
    setOnline(false)
    setHistory(false)
  }
  function teach(phase: Phase, chosen?: string) {
    journal.advance({phase,chosen,flipped:frame.flipped})
    if (phase === 'paid' || phase === 'test') cue('echo')
    else if (['reply','pair','counter','answer'].includes(phase)) cue('move')
  }
  function lessonPick(n: number) {
    const {phase} = frame
    if (!['open','replace','rescue'].includes(phase)) return
    if (n === selected) {
      journal.edit({selected:undefined,error:undefined})
      return
    }
    const original = game.window[0]?.move
    if (replacing && original && selected === original.from && n === original.to) {
      journal.edit({error:'repeat'})
      return
    }
    const choice = choices.find(a => a.from === selected && a.to === n)
    if (choice && phase === 'open' && notation(choice) === 'e2e4') teach('reply')
    else if (choice && phase === 'replace' && notation(choice) === 'd2d4') teach('preview','d2d4')
    else if (choice && phase === 'rescue') teach('review',notation(choice))
    else if (choices.some(a => a.from === n)) {
      journal.edit({selected:n,error:undefined})
      cue('select')
    } else journal.edit({error:'wrong'})
  }
  async function commit(a: Action) {
    if (network) {
      if (await net.command(a)) clear()
      return
    }
    if (match) await advance(a, match)
  }
  function pick(n: number) {
    if (readOnly || pending || promote.length) return
    if (lesson) return lessonPick(n)
    const dests = choices.filter((a) => a.from === selected && a.to === n)
    if (dests.length > 1) {
      setPromote(dests)
      return
    }
    if (dests.length) {
      if (replacing) setPending(dests[0])
      else void commit(dests[0])
      return
    }
    if (selected === n) {
      select(null)
      return
    }
    if (choices.some((a) => a.from === n)) {
      select(n)
      cue('select')
    }
  }
  function echo() {
    if (!canEcho || readOnly) return
    select(null)
    setPending(null)
    setPromote([])
    setReplacing((v) => !v)
  }
  function showRoom(id: string, black: boolean) {
    window.history.replaceState(null, '', '#room=' + id)
    setOnline(true)
    flip(black)
    setScreen('game')
    clear()
  }
  function menu() {
    window.history.replaceState(null, '', location.pathname + location.search)
    invitation.current = null
    setOnline(false)
    setScreen('home')
    clear()
    setConfirm(null)
  }
  function aux(view: Screen) {
    setReturnTo(screen)
    setScreen(view)
    clear()
  }
  function change<K extends keyof Prefs>(key: K, value: Prefs[K]) {
    setPref((p) => ({ ...p, [key]: value }))
  }
  const sideName = (s: Side) => (s === 'white' ? t('Белые', 'White') : t('Чёрные', 'Black'))
  function owner(s: Side) {
    if (lesson) return sideName(s)
    if (network) return s === seat ? t('Вы', 'You') : t('Соперник', 'Opponent')
    if (!isPlay || localMode === 'local') return sideName(s)
    return s === seat ? t('Вы', 'You') : t('Движок', 'Engine') + ' ' + (match?.level ?? pref.level)
  }
  const captures = useMemo(() => activeCaptures(game), [game]),
    advantage = material(game.pos)
  function player(s: Side) {
    const count = tokens(game, s),
      lead = advantage * sign(s)
    return (
      <div className={'player ' + s}>
        <span className="disc" />
        <strong>{owner(s)}</strong>
        {isPlay && owner(s) !== sideName(s) && <small>{sideName(s)}</small>}
        <span
          className="reserve"
          title={t('Доступные жетоны эха', 'Available echo tokens')}
          aria-label={sideName(s) + ' ' + t('жетонов', 'tokens') + ' ' + count}
        >
          <i className="coin" />× {count}
        </span>
        {isPlay && captures[s].length > 0 && (
          <span className="captured" aria-label={t('Взятые фигуры', 'Captured pieces')}>
            {[6, 5, 4, 3, 2, 1].map((k) => {
              const amount = captures[s].filter((n) => n === k).length
              return (
                amount > 0 && (
                  <span key={k}>
                    <img src={imageUrl(-sign(s) * k)} alt={pieceLabel(-sign(s) * k, ru)} />
                    {amount > 1 && <small>×{amount}</small>}
                  </span>
                )
              )
            })}
            {lead > 0 && <b>+{lead}</b>}
          </span>
        )}
      </div>
    )
  }
  const result = game.result,
    turnText = result
      ? result.winner
        ? sideName(result.winner) + ' ' + t('победили', 'win')
        : t('Ничья', 'Draw')
      : side === 'white'
        ? t('Ход белых', 'White to move')
        : t('Ход чёрных', 'Black to move')
  const modeName = (m: Mode) =>
    m === 'rated'
      ? t('Рейтинговая', 'Rated')
      : m === 'practice'
        ? t('Тренировка', 'Practice')
        : t('На одном устройстве', 'Pass and play')
  const reason = result?.reason
  const reasons: Record<string, [string, string]> = {
    mate: ['Мат', 'Checkmate'],
    stalemate: ['Пат', 'Stalemate'],
    quiet: ['100 ходов без взятия и хода пешкой', '100 quiet plies'],
    repetition: ['Позиция повторилась трижды', 'Threefold repetition'],
    resign: ['Партия завершена сдачей', 'Resignation'],
    agreement: ['По соглашению', 'By agreement'],
  }
  const roomLink = net.seat ? location.origin + location.pathname + '#room=' + net.seat.roomId : ''
  const help = [
    [
      t('Одна позиция, другой ход', 'Same position, different move'),
      t(
        'В свой ход нажмите «Сыграть эхо». Доска вернётся к вашему предыдущему ходу и покажет, какие два хода будут сняты. Выберите другую фигуру или другую клетку и подтвердите. Теперь отвечает соперник.',
        'On your turn choose Play echo. Preview the board before your last move and the two plies to remove. Choose a different move and confirm. Your opponent replies anew.',
      ),
    ],
    [
      t('Откуда берутся жетоны', 'When tokens arrive'),
      t(
        'У каждого два жетона сразу. Ещё по одному открывается после 8-го и 16-го своего обычного хода. Эхо расходует жетон. Отменённые решения не возвращают жетонов и не начисляют награду дважды.',
        'Each side starts with two. Earn one after your 8th and 16th ordinary decisions. An echo spends one. Rewinding never refunds tokens or awards a milestone twice.',
      ),
    ],
    [
      t('Когда можно вернуться', 'When rewinding is legal'),
      t(
        'Нужны два последних обычных хода — ваш и ответ соперника. Сразу отменить чужое эхо нельзя. Вернутся взятые фигуры, права рокировки, взятие на проходе и прежний тип превращённой пешки.',
        'The last two plies must be your ordinary move and an ordinary reply. A replacement cannot be immediately undone. Captures, castling rights, en passant and promotions are restored.',
      ),
    ],
    [
      t('Как выиграть', 'How to win'),
      t(
        'Мат и пат проверяются с учётом доступного эха. Можно спастись от шаха возвратом к моменту до ошибки. Третье повторение или 100 ходов сторон без взятия и хода пешкой дают ничью.',
        'Mate and stalemate include every legal echo. You may escape check by returning to the earlier position. Threefold repetition or 100 quiet plies produces a draw.',
      ),
    ],
  ]
  const lessonFrom = !lesson ? null : frame.phase === 'open' ? square('e2') : frame.phase === 'replace' ?
    square('d2') : frame.phase === 'rescue' && frame.hint ? square('g7') : null
  const lessonTo = frame.phase === 'open' ? square('e4') : frame.phase === 'rescue' ? square('g6') : square('d4')
  const hint = lessonFrom === null ? null : selected === lessonFrom ? lessonTo : lessonFrom
  const previewTrail = replacing ? game.window.flatMap((f) => [f.move.from, f.move.to]) : past
  const targetCells = pending ? [] : Array.from(new Set(choices.filter(a => a.from === selected).map(a => a.to)))
  const viewControls = (
    <div className="views">
      <button onClick={() => change('three', true)} aria-pressed={pref.three}>
        3D
      </button>
      <button onClick={() => change('three', false)} aria-pressed={!pref.three}>
        2D
      </button>
      {pref.three && <ChessCameraControl ru={pref.language === 'ru'} />}
      <button
        onClick={() => lesson ? journal.edit({flipped:!flipped}) : flip((v) => !v)}
        aria-label={t('Повернуть доску', 'Flip board')}
        title={t('Повернуть доску', 'Flip board')}
      >
        ↻
      </button>
    </div>
  )
  const controls = (
    <>
      <label>
        {t('Сложность движка', 'Engine difficulty')}
        <select value={pref.level} onChange={(e) => change('level', +e.target.value)}>
          {Array.from({ length: 10 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}/10 · ≈{anchors(i + 1)} Elo {t('Эха', 'Echo')}
            </option>
          ))}
        </select>
      </label>
      <details className="match-actions">
        <summary>{t('Выбор цвета', 'Choose side')}</summary>
        <label>
          {t('Ваш цвет', 'Your pieces')}
          <select value={pref.side} onChange={(e) => change('side', e.target.value as Side)}>
            <option value="white">{sideName('white')}</option>
            <option value="black">{sideName('black')}</option>
          </select>
        </label>
      </details>
    </>
  )
  return (
    <main className="echo-app" data-lesson={lesson || undefined}>
      <header className="top">
        <a
          href="/"
          className="collection chess-collection-link"
          aria-label={t('Все шахматы', 'All chess games')}
        >
          <span className="brand-disc" aria-hidden="true" /> {t('Эхо', 'Echo')}
        </a>
        <div className="tools">
          <button onClick={() => change('language', ru ? 'en' : 'ru')}>{ru ? 'EN' : 'RU'}</button>
          <button aria-pressed={pref.sound} onClick={() => change('sound', !pref.sound)}>
            {pref.sound ? t('Звук вкл.', 'Sound on') : t('Звук выкл.', 'Sound off')}
          </button>
          {isPlay && <button onClick={menu}>{t('Меню', 'Menu')}</button>}
        </div>
      </header>
      <div className="shell">
        <section className="table">
          <div className="table-top">
            {player(flipped ? 'white' : 'black')}
            {viewControls}
          </div>
          <Board
            lesson={lesson}
            hint={hint}
            board={shownBoard}
            three={pref.three}
            angle={pref.angle}
            flipped={flipped}
            selected={pending ? pending.to : selected}
            targets={targetCells}
            trail={pending ? [pending.from, pending.to] : previewTrail}
            check={checkedKing}
            last={last && !replacing ? [last.action.from, last.action.to] : null}
            mode={replacing ? 'echo' : 'move'}
            ru={ru}
            onPick={pick}
            onFail={() => change('three', false)}
          />
          <div className="table-base">
            {player(flipped ? 'black' : 'white')}
            <span className="table-state">
              {isPlay || game.journal.length ? turnText : t('Начальная расстановка', 'Starting position')}
            </span>
          </div>
        </section>
        <aside className="panel" aria-live="polite">
          {screen === 'home' && (
            <>
              <div className="wordmark">
                <span className="wave" /> <h1>{t('Эхо', 'Echo')}</h1>
              </div>
              <p className="lead">
                {t('Верните свой ход, зная ответ соперника.', 'Rewind your move, knowing the reply.')}
              </p>
              <button
                className="primary"
                disabled={!loaded}
                onClick={() => {
                  if (match && !match.state.result) {
                    setOnline(false)
                    flip(match.mode !== 'local' && match.human === 'black')
                    setScreen('game')
                    clear()
                  } else aux('new')
                }}
              >
                {match && !match.state.result ? t('Продолжить', 'Continue') : t('Новая партия', 'New game')}{' '}
                <b>↗</b>
              </button>
              <div className="menu-list">
                <TutorialEntry game="echo" language={pref.language} onStart={tutorial} resume={journal.resume}>
                  {journal.resume ? t('Продолжить обучение','Resume tutorial') : t('Обучение', 'Tutorial')}
                </TutorialEntry>
                <button onClick={() => aux('friend')}>{t('С другом', 'With a friend')}</button>
                <button onClick={() => aux('settings')}>{t('Настройки', 'Settings')}</button>
                <button onClick={() => aux('rules')}>{t('Правила', 'Rules')}</button>
              </div>
              {match?.state.result && (
                <button
                  className="text-button"
                  onClick={() => {
                    setOnline(false)
                    setScreen('game')
                    clear()
                  }}
                >
                  {t('Последний результат', 'Last result')}
                </button>
              )}
              {match && !match.state.result && (
                <button className="text-button" onClick={() => aux('new')}>
                  {t('Новая партия', 'New game')}
                </button>
              )}
            </>
          )}
          {(screen === 'settings' || screen === 'new') && (
            <>
              <h2>{screen === 'settings' ? t('Настройки', 'Settings') : t('Новая партия', 'New game')}</h2>
              <label>
                {t('Формат следующей партии', 'Next game format')}
                <select value={pref.mode} onChange={(e) => change('mode', e.target.value as Mode)}>
                  <option value="practice">{t('Тренировка', 'Practice')}</option>
                  <option value="rated">{t('Рейтинговая', 'Rated')}</option>
                  <option value="local">{t('На одном устройстве', 'Pass and play')}</option>
                </select>
              </label>
              {pref.mode !== 'local' && controls}
              <small>
                {t('Elo Эха — внутренняя шкала. Ваш рейтинг', 'Echo Elo is an internal scale. Your rating')}{' '}
                {Math.round(rating.value)} · {t('лучший', 'best')} {Math.round(rating.best)} · {rating.w}/
                {rating.d}/{rating.l}
              </small>
              <button className="primary" onClick={() => askNew(pref.mode)}>
                {t('Начать партию', 'Start game')}
              </button>
              <button onClick={() => setScreen(returnTo)}>{t('Назад', 'Back')}</button>
            </>
          )}
          {screen === 'settings' && match && (
            <button
              onClick={async () => {
                try {
                  setSavedGames(await archive())
                  setScreen('archive')
                } catch {
                  setError('storage')
                }
              }}
            >
              {t('Сохранённые партии', 'Saved games')}
            </button>
          )}
          {screen === 'archive' && (
            <>
              <h2>{t('Сохранённые партии', 'Saved games')}</h2>
              {savedGames.map((m) => (
                <button
                  key={m.id}
                  onClick={async () => {
                    try {
                      const saved = await activate(m.id)
                      setMatch(saved)
                      setOnline(false)
                      flip(m.mode !== 'local' && m.human === 'black')
                      setScreen('game')
                      setHistory(false)
                      clear()
                    } catch {
                      setError('storage')
                    }
                  }}
                >
                  {modeName(m.mode)} · {m.state.journal.length} {t('ходов', 'plies')} ·{' '}
                  {m.state.result
                    ? m.state.result.winner
                      ? sideName(m.state.result.winner) + ' ' + t('победили', 'win')
                      : t('Ничья', 'Draw')
                    : t('Идёт партия', 'In progress')}
                  {m.updatedAt && (
                    <small>
                      {' '}
                      ·{' '}
                      {new Date(m.updatedAt).toLocaleString(pref.language, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </small>
                  )}
                </button>
              ))}
              <button onClick={() => setScreen('settings')}>{t('Назад', 'Back')}</button>
            </>
          )}
          {screen === 'friend' && (
            <>
              <h2>
                {invitation.current
                  ? t('Приглашение в Эхо', 'Echo invitation')
                  : t('С другом', 'With a friend')}
              </h2>
              {!invitation.current && (
                <>
                  <button onClick={() => askNew('local')}>{t('На одном устройстве', 'Pass and play')}</button>
                  <button
                    className="primary"
                    disabled={net.busy}
                    onClick={async () => {
                      const room = await net.connect()
                      if (room) showRoom(room.roomId, room.side === 'black')
                    }}
                  >
                    {t('Создать комнату', 'Create room')}
                  </button>
                </>
              )}
              <label>
                {t('Ссылка или код комнаты', 'Room link or code')}
                <input value={roomInput} onChange={(e) => setRoomInput(e.target.value)} />
              </label>
              <button
                disabled={net.busy || !roomInput.trim()}
                onClick={async () => {
                  const room = await net.connect(targetFromInput(roomInput))
                  if (room) {
                    invitation.current = null
                    showRoom(room.roomId, room.side === 'black')
                  }
                }}
              >
                {t('Присоединиться', 'Join room')}
              </button>
              {net.snap && !invitation.current && (
                <button onClick={() => showRoom(net.snap!.roomId, net.snap!.side === 'black')}>
                  {t('Вернуться в комнату', 'Resume room')}
                </button>
              )}
              <button onClick={menu}>{t('Назад', 'Back')}</button>
            </>
          )}
          {screen === 'rules' && (
            <div className="rules">
              <h2>{t('Правила Эха', 'Echo rules')}</h2>
              {help.map(([h, p]) => (
                <section key={h}>
                  <h3>{h}</h3>
                  <p>{p}</p>
                </section>
              ))}
              <button onClick={() => setScreen(returnTo)}>{t('К доске', 'Back to board')}</button>
            </div>
          )}
          {lesson && <EchoTutor ru={ru} current={course} journal={journal} go={teach} leave={menu}
            practice={loaded && (!match || match.state.result) && !busy
              ? () => { void newGame('practice', echoLesson({phase:'paid'}).board) } : undefined}
            play={() => {
            setReturnTo('lesson')
            setScreen('new')
          }} />}
          {screen === 'game' && (
            <>
              <div className="playing-mark">
                <span className="wave" />
                {t('Эхо', 'Echo')}
              </div>
              <h2>
                {network && net.snap!.status === 'waiting'
                    ? t('Комната открыта', 'Room is open')
                    : result
                      ? turnText
                      : replacing
                        ? t('До вашего хода', 'Before your move')
                        : turnText}
              </h2>
              <p className="instruction">
                {network && net.snap!.status === 'waiting'
                    ? t('Передайте ссылку второму игроку.', 'Share the link with the second player.')
                    : result
                      ? t(...reasons[reason!])
                      : pending
                        ? t(
                            'Проверьте новую позицию. Подтверждение потратит один жетон.',
                            'Review the new position. Confirm to spend one token.',
                          )
                        : replacing
                          ? t(
                              'Выберите другой ход в восстановленной позиции.',
                              'Choose a different move on the restored board.',
                            )
                          : checked(game.pos)
                            ? t(
                                'Шах. Найдите защиту или сыграйте эхо.',
                                'Check. Find a defence or play an echo.',
                              )
                            : readOnly
                              ? t('Соперник выбирает ход.', 'Your opponent is choosing a move.')
                              : t('Выберите фигуру, затем клетку.', 'Select a piece, then a square.')}
              </p>
              {network && net.snap!.status === 'waiting' && (
                <>
                  <input aria-label={t('Ссылка на комнату', 'Room link')} readOnly onFocus={e => e.currentTarget.select()} value={roomLink} />
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(roomLink)
                        setCopied(true)
                      } catch {
                        setCopied(false)
                      }
                    }}
                  >
                    {copied ? t('Скопировано', 'Copied') : t('Скопировать ссылку', 'Copy invite link')}
                  </button>
                </>
              )}
              {promote.length > 0 && (
                <div className="promotions" aria-label={t('Превращение пешки', 'Promotion')}>
                  {promote.map((a) => (
                    <button
                      key={a.promotion}
                      aria-label={
                        (ru
                          ? ['', '', 'Конь', 'Слон', 'Ладья', 'Ферзь']
                          : ['', '', 'Knight', 'Bishop', 'Rook', 'Queen'])[a.promotion!]
                      }
                      onClick={() => {
                        setPromote([])
                        if (replacing) setPending(a)
                        else void commit(a)
                      }}
                    >
                      <img src={imageUrl(sign(side) * a.promotion!)} alt="" />
                    </button>
                  ))}
                </div>
              )}
              {replacing && (
                <div className="erase">
                  <small>{t('Снимаются два хода', 'Two plies will be removed')}</small>
                  <div>
                    {game.window.map((f, i) => (
                      <s key={i}>{moveText({ ...f.move, kind: 'move' })}</s>
                    ))}
                  </div>
                </div>
              )}
              {pending ? (
                <>
                  <button className="primary" onClick={() => void commit(pending)}>
                    {t('Подтвердить эхо', 'Confirm echo')} · {moveText(pending)}
                  </button>
                  <button
                    onClick={() => {
                      setPending(null)
                      select(null)
                    }}
                  >
                    {t('Выбрать другой ход', 'Choose another move')}
                  </button>
                </>
              ) : (
                !result &&
                (!network || net.snap!.status === 'playing') && (
                  <button className="echo-action" disabled={readOnly || !canEcho} onClick={echo}>
                    <span className="coin" />
                    {replacing
                      ? t('Вернуться в настоящее', 'Return to present')
                      : t('Сыграть эхо', 'Play echo')}
                    <strong>{tokens(game, side)}</strong>
                  </button>
                )
              )}
              {!result && (
                <div className="next-token">
                  {game.ordinary[side] < 16
                    ? t('Следующий жетон после вашего', 'Next token after ordinary move') +
                      ' ' +
                      (game.ordinary[side] < 8 ? 8 : 16) +
                      t('-го обычного хода', '')
                    : ' '}
                </div>
              )}
              {result && (
                <button
                  className="primary"
                  onClick={() => {
                    if (network) {
                      window.history.replaceState(null, '', location.pathname + location.search)
                      invitation.current = null
                      aux('friend')
                    } else void newGame(match?.mode ?? 'practice')
                  }}
                >
                  {t('Ещё партия', 'Play again')}
                </button>
              )}
              {game.journal.length > 0 && (
                <div className="history">
                  <button aria-expanded={history} onClick={() => setHistory((v) => !v)}>
                    {t('Запись ходов', 'Move record')}{' '}
                    <span>
                      {game.journal.length} {history ? '−' : '+'}
                    </span>
                  </button>
                  {history && (
                    <ol>
                      {game.journal.map((e, i) => (
                        <li key={i}>
                          {sideName(e.side)} {e.action.kind === 'echo' ? '↶ ' : ''}
                          {moveText(e.action)} {e.erased.length > 0 && <s>{e.erased.join(' · ')}</s>}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
              {!result && (!network || net.snap!.status === 'playing') && (
                <details className="match-actions">
                  <summary>{t('Действия партии', 'Match actions')}</summary>
                  <button onClick={() => aux('rules')}>{t('Правила', 'Rules')}</button>
                  {(network || localMode === 'local') && (
                    <button
                      disabled={network && game.offer === seat}
                      onClick={async () => {
                        if (network) {
                          await net.command({
                            kind: game.offer === opposite(seat) ? 'acceptDraw' : 'offerDraw',
                          })
                        } else if (match) {
                          await write(
                            {
                              ...match,
                              revision: match.revision + 1,
                              state: { ...game, result: { winner: null, reason: 'agreement' } },
                            },
                            match.revision,
                          )
                        }
                      }}
                    >
                      {network
                        ? game.offer === opposite(seat)
                          ? t('Принять ничью', 'Accept draw')
                          : game.offer === seat
                            ? t('Ничья предложена', 'Draw offered')
                            : t('Предложить ничью', 'Offer draw')
                        : t('Ничья по соглашению', 'Agree draw')}
                    </button>
                  )}
                  <button onClick={() => setConfirm('resign')}>{t('Сдаться', 'Resign')}</button>
                </details>
              )}
            </>
          )}
          {confirm && (
            <div role="alert" className="confirm">
              <p>
                {confirm === 'new'
                  ? t(
                      'Открыть новую партию? Текущая останется в локальном архиве.',
                      'Start a new game? The previous game stays in the local archive.',
                    )
                  : t('Завершить партию сдачей?', 'Resign this game?')}
              </p>
              <button
                className="primary"
                onClick={async () => {
                  if (confirm === 'new') {
                    await newGame(pref.mode)
                    return
                  }
                  if (network) await net.command({ kind: 'resign' })
                  else if (match) {
                    const loser = localMode === 'local' ? side : seat
                    await write(
                      { ...match, revision: match.revision + 1, state: resign(game, loser) },
                      match.revision,
                    )
                  }
                  setConfirm(null)
                }}
              >
                {t('Подтвердить', 'Confirm')}
              </button>
              <button onClick={() => setConfirm(null)}>{t('Отмена', 'Cancel')}</button>
            </div>
          )}
          {(error || ((network || screen === 'friend') && net.error)) && (
            <p role="alert">{errorText(error || net.error)}</p>
          )}
        </aside>
      </div>
    </main>
  )
}
