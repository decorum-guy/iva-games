import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRoomClock, coverSeconds } from './nightline/clock'
import { timetable } from './nightline/timetable'
import Board from './nightline/Board'
import { practice, coach, practiceRounds } from './practice'
import { createPortal } from 'react-dom'
import { series, type Id } from './meta'
import { create, choose, view, rules, GRACE } from './engine'
import type { Words, Table, Level, View, Option } from './table'
import { Player } from './foley'
import { Theatre } from './Theatre'
import { Glyph } from './Glyph'
import '@fontsource-variable/cormorant-garamond'
import '@fontsource-variable/unbounded'
import '@fontsource-variable/literata'
import '@fontsource/roboto-condensed/700.css'
import './party.css'
import './nightline/board.css'
import './nightline/desk.css'

type Link = {
  path: string
  match: string
  request: <T>(path: string, body?: unknown) => Promise<T>
  exit: () => void
  resultActions?: (language: 'ru' | 'en') => ReactNode
  rematch?(): Promise<void>
}
type Props = { id: Id; lang?: 'ru' | 'en'; rooms?: (language:'ru'|'en')=>ReactNode; hostRoom?: (language: 'ru' | 'en') => Promise<boolean>; connection?: Link }
type Overlay = 'lesson' | 'guide' | 'ledger' | 'friends' | 'bots' | 'reset' | 'exit'
const names: Words[] = [
  ['Вы', 'You'],
  ['Макс', 'Max'],
  ['Ася', 'Ava'],
  ['Лёша', 'Leo'],
  ['Соня', 'Sonia'],
  ['Лев', 'Lev'],
  ['Яна', 'Jana'],
  ['Саша', 'Alex'],
]
const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, v?: string) => {
  try {
    if (v === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, v)
  } catch {
    /* a private browser can still play */
  }
}
const minutes: Record<Id, number> = {
  nightline: 45,
  'hungry-house': 20,
  'carry-on': 12,
  'first-line': 20,
  'on-air': 10,
  'fine-print': 15,
}
function resume(id: Id) {
  try {
    const s = JSON.parse(read('party-1-' + id) || 'null') as Table | null
    if (s && s.id === id && !s.end && view(s, 0).options.length) return s
  } catch {
    return
  }
}
function Pop({ children, close, label }: { children: ReactNode; close: () => void; label: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="pf-modal"
      aria-label={label}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <article>
        <header>
          <h2>{label}</h2>
          <button className="pf-ico" onClick={close} aria-label="×">
            <Glyph icon="close" />
          </button>
        </header>
        {children}
      </article>
    </dialog>
  )
}
function useRemote(connection?: Link) {
  const [state, set] = useState<View>(),
    [issue, setIssue] = useState(false),
    [busy, setBusy] = useState(false)
  const { path, request, match } = connection ?? {}
  const active = useRef(false)
  function accept(next: View) {
    set((old) => (!old || next.revision > old.revision ? next : old))
    setIssue(false)
  }
  useEffect(() => {
    if (!path || !request || state?.end) return
    let gone = false,
      token = 0,
      generation = 0
    async function poll() {
      if (gone || !request) return
      const current = ++generation
      if (!active.current && !document.hidden)
        try {
          const { view } = await request<{ view: View }>(path + '/match')
          if (!gone && current === generation) accept(view)
        } catch {
          if (!gone && current === generation && !active.current) setIssue(true)
        }
      if (!gone && current === generation)
        token = window.setTimeout(poll, document.hidden ? 3000 : state?.waiting ? 880 : 1600)
    }
    const wake = () => {
      clearTimeout(token)
      void poll()
    }
    void poll()
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    window.addEventListener('pageshow', wake)
    return () => {
      gone = true
      window.clearTimeout(token)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      window.removeEventListener('pageshow', wake)
    }
  }, [path, request, state?.waiting, state?.end])
  async function send(choice: number) {
    if (!state || active.current || !request) return
    active.current = true
    setBusy(true)
    const body = {
      actionId: crypto.randomUUID(),
      expectedRevision: state.revision,
      payload: { match, choice, step: state.step },
    }
    try {
      const { view } = await request<{ view: View }>(path + '/actions', body)
      accept(view)
    } catch (e) {
      setIssue(true)
      try {
        const latest = (await request<{ view: View }>(path + '/match')).view
        if (
          latest.step === state.step &&
          !latest.waiting &&
          !latest.end &&
          choice >= 0 &&
          e instanceof Error &&
          'code' in e &&
          (e.code === 'NETWORK' || e.code === 'INVALID_RESPONSE')
        ) {
          // Keep the action ID. A lost acknowledgement must never score a second vote.
          accept((await request<{ view: View }>(path + '/actions', body)).view)
        } else accept(latest)
      } catch {
        /* polling will retry */
      }
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  return { state, issue, busy, send }
}
export default function Party({ id, lang, rooms, hostRoom, connection }: Props) {
  const g = rules[id],
    meta = series[id],
    network = useRemote(connection)
  const [l, setL] = useState<0 | 1>(() => ((lang || read('iva.portal.language')) === 'en' ? 1 : 0))
  const t = (r: string, e: string) => (l ? e : r)
  const [saved, setSaved] = useState(() => (connection ? undefined : resume(id)))
  const [local, setLocal] = useState<Table>()
  const [training, setTraining] = useState<Table[]>([])
  const [armed, setArmed] = useState<number>()
  const trial = training.at(-1),
    finishLesson = !!trial?.recap && trial.round >= practiceRounds
  const stopLesson = () => {
    setTraining([])
    setPop(undefined)
    setArmed(undefined)
  }
  const undo = () => {
    setTraining((v) => v.slice(0, -1))
    setArmed(undefined)
  }
  const state = trial
    ? view(
        id === 'nightline'
          ? {
              ...trial,
              seats: trial.seats.map((seat, i) => ({ ...seat, name: names[i][l], label: names[i] })),
            }
          : trial,
        0,
      )
    : connection
      ? network.state
      : local
        ? view(
            {
              ...local,
              seats: local.seats.map((seat, i) => ({
                ...seat,
                name: names[i][l],
                ...(id === 'nightline' ? { label: names[i] } : {}),
              })),
            },
            0,
          )
        : undefined
  const savedRail = id === 'nightline' ? saved?.seats : undefined
  const [count, setCount] = useState<number>(savedRail?.length ?? Math.min(4, meta.max)),
    [level, setLevel] = useState<Level>(savedRail?.[1]?.bot ?? 'normal')
  const [pop, setPop] = useState<Overlay>()
  const [error, setError] = useState(false),
    [linked, setLinked] = useState(false)
  const [sound, setSound] = useState(() =>
    read('party-audio') === '0' ? 0 : read('party-audio') === '2' ? 2 : 1,
  )
  const [now, setNow] = useState(Date.now)
  const player = useRef<Player | null>(null)
  const step = state?.step,
    done = !!state?.end,
    result = state?.result
  const pending = !!state?.waiting
  useEffect(() => {
    const original = document.title
    document.title = meta.name[l] + ' · Iva Games'
    return () => {
      document.title = original
    }
  }, [l, meta])
  useEffect(() => {
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = old
      player.current?.close()
      player.current = null
    }
  }, [])
  useEffect(() => {
    if (!connection || !pending) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [connection, pending])
  useEffect(() => {
    if (!step) return
    if (result)
      player.current?.cue(done && state?.end?.won !== false ? 'finish' : result.positive ? 'win' : 'lose')
    else player.current?.cue('deal')
  }, [step, done])
  useEffect(() => {
    const rail = state?.world.rail
    if (!rail || !state?.result || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return
    const platform = timetable(rail.runs)[state.mine]?.at(-1)
    if (!platform) return
    const bell = window.setTimeout(() => {
      if (!document.hidden) player.current?.cue('arrival')
    }, platform.end * 1000)
    return () => window.clearTimeout(bell)
  }, [step, !!trial])
  function startAudio() {
    if (sound && !player.current) {
      player.current = new Player(id)
      player.current.start(sound === 2)
    }
  }
  function audio() {
    const next = (sound + 1) % 3
    setSound(next)
    write('party-audio', String(next))
    player.current?.close()
    player.current = next ? new Player(id) : null
    player.current?.start(next === 2)
    player.current?.cue('deal')
  }
  function keep(next: Table) {
    setLocal(next)
    setSaved(next.end ? undefined : next)
    write('party-1-' + id, next.end ? undefined : JSON.stringify(next))
    setPop(undefined)
  }
  function fresh() {
    startAudio()
    keep(
      create(
        id,
        Array.from({ length: count }, (_, i) => ({ name: names[i][l], bot: i ? level : undefined })),
        crypto.getRandomValues(new Uint32Array(1))[0],
        Date.now(),
      ),
    )
  }
  function exit() {
    if (connection) {
      connection.exit()
      return
    }
    if (state) {
      setLocal(undefined)
      setPop(undefined)
      return
    }
    location.assign('/games')
  }
  async function friends() {
    if (!hostRoom) return
    setError(false)
    setLinked(false)
    setPop('friends')
    try {
      if (!await hostRoom(l ? 'en' : 'ru')) setLinked(true)
    } catch {
      setError(true)
    }
  }
  async function again() {
    setError(false)
    if (!connection) {
      fresh()
      return
    }
    try {
      await connection.rematch?.()
    } catch {
      setError(true)
    }
  }
  const close = () => {
    setPop(undefined)
    setError(false)
  }
  function show(mode: Overlay) {
    if (mode === 'lesson') {
      startAudio()
      setArmed(undefined)
      setPop(undefined)
      setTraining([
        practice(
          id,
          names.map((a) => a[l]),
        ),
      ])
      return
    }
    setPop(mode)
    setError(false)
  }
  const root = (node: ReactNode) =>
    createPortal(
      <div
        lang={l ? 'en' : 'ru'}
        className={'pf pf-' + id}
        data-mode={state ? 'playing' : 'home'}
        data-step={step}
        data-training-round={trial?.round}
        data-practice={trial ? 'yes' : undefined}
        onPointerDown={startAudio}
      >
        {node}
      </div>,
      document.body,
    )
  const boosted = state?.waiting ? state.active : !!state?.special && armed === state.step
  const toggle = () => setArmed(boosted ? undefined : step)
  const submit = (n: number) => {
    if (!state || (!trial && (network.busy || network.issue)) || done || (pending && n !== -1)) return
    if (finishLesson) {
      stopLesson()
      return
    }
    if (n >= 0 && boosted) n += state.options.length
    setArmed(undefined)
    if (trial) {
      player.current?.cue('click')
      const next = structuredClone(trial)
      if (id === 'nightline') next.seats = state.seats
      if (choose(next, 0, trial.step, n, Date.now())) setTraining([...training, next])
      return
    }
    startAudio()
    player.current?.cue('click')
    if (connection) {
      void network.send(n)
      return
    }
    if (local) {
      const next = structuredClone(local)
      next.seats = state.seats
      if (choose(next, 0, local.step, n, Date.now())) keep(next)
    }
  }
  const homeActions = [() => (saved ? keep(saved) : fresh()), () => void friends(), () => show('lesson')]
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {})
  keyRef.current = (e) => {
    if (e.repeat || e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return
    if (trial && !pop && (e.code === 'Escape' || e.code === 'Backspace')) {
      e.preventDefault()
      if (e.code === 'Escape' || training.length < 2) stopLesson()
      else undo()
      return
    }
    if (!pop && state?.special && !pending && ['Digit4', 'Numpad4'].includes(e.code)) {
      e.preventDefault()
      toggle()
      return
    }
    if (id === 'nightline' && !state && !pop && !connection && e.code === 'KeyS') {
      e.preventDefault()
      show(saved ? 'reset' : 'bots')
      return
    }
    const k = e.code.match(/^(?:Digit|Numpad)([1-3])$/)
    const digit = k ? Number(k[1]) - 1 : -1
    if (e.key === 'Escape' && !pop && state) {
      e.preventDefault()
      show('exit')
      return
    }
    if (state?.world.rail && !done) return
    if (digit < 0 && state?.draft) return
    if (digit < 0 && !(e.code === 'Space' && state?.result && !pop)) return
    e.preventDefault()
    startAudio()
    if (pop) {
      return
    }
    if (!state) {
      if (!connection) homeActions[digit]?.()
      return
    }
    if (done) {
      if (digit === 0 && (!connection || connection.rematch)) void again()
      if (digit === 1) exit()
      return
    }
    const n = Math.max(0, digit)
    if (n < state.options.length) submit(n)
  }
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyRef.current(e)
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [])
  const button = (o: Option, i: number, onClick: () => void, disabled = false, selected = false) => (
    <button
      key={i}
      data-choice={i + 1}
      className={'pf-choice' + (selected ? ' picked' : '')}
      onClick={onClick}
      disabled={disabled}
    >
      <kbd>{i + 1}</kbd>
      {o.sign && <Glyph icon={o.sign} />}
      <span>
        <b>{o.title[l]}</b>
        {o.detail && <small>{o.detail[l]}</small>}
      </span>
    </button>
  )
  const info = (r: string, e: string): Words => [r, e]
  const headline = state?.end?.headline ?? state?.headline
  const last = state?.end
  const replay = last && connection?.resultActions?.(l ? 'en' : 'ru')
  const guideTitle = t('Правила', 'How to play')
  const exitLabel = trial
    ? t('Выйти из обучения', 'Leave tutorial')
    : connection
      ? t('К комнатам', 'Rooms')
      : state
        ? t('В меню', 'Menu')
        : t('Все игры', 'All games')
  const helpLabel = t('Обучение', 'Tutorial')
  const playLabel = t('С ботами', 'With bots')
  const title: Record<Overlay, string> = {
    guide: guideTitle,
    lesson: helpLabel,
    bots: playLabel,
    ledger: t('Ход партии', 'Match log'),
    exit: exitLabel,
    reset: t('Сыграть заново?', 'Start over?'),
    friends: t('С друзьями', 'With friends'),
  }
  const audioLabel = [
    t('Звук выключен', 'Muted'),
    t('Эффекты', 'Effects'),
    t('Музыка и эффекты', 'Music and effects'),
  ][sound]
  const offset = useRoomClock(id === 'nightline' && !!connection)
  const sec = state?.world.rail
    ? coverSeconds(state.opened, now, offset)
    : state
      ? Math.ceil((state.opened + GRACE - now) / 1000)
      : 90
  const goHome = () => (trial ? stopLesson() : state && !last ? show('exit') : exit())
  const goal =
    state?.legacy && id === 'on-air'
      ? t('Доведите рейтинг до 8 к финалу.', 'Finish with a rating of 8 or more.')
      : g.goal[l]
  const guide = (
    <ol>
      {g.special && !state?.legacy && (
        <li>
          {t('Один раз за игру до выбора нажмите 4. ', 'Once per game, press 4 before choosing. ')}
          {g.special.description[l]}
        </li>
      )}
      {g.special && !state?.legacy && (
        <li>
          {t(
            'После второго раунда выберите, как зарабатывать дальше. В студии формат определяет большинство.',
            'After round two choose a scoring perk. In the studio the majority chooses the format.',
          )}
        </li>
      )}
      {[...g.guide, ...(state?.legacy ? [] : (g.extraGuide ?? []))].map((a, i) => (
        <li key={i}>{state?.legacy && id === 'on-air' && !i ? goal : a[l]}</li>
      ))}
    </ol>
  )
  const line = (n: Words, i: number) => <p key={i}>{n[l]}</p>
  const heads = state?.seats.map(({ name, bot }, i) => (
    <li
      key={i}
      style={{ '--pf-seat': palette[i] } as React.CSSProperties}
      className={
        (state.locked[i] ? 'locked ' : '') +
        (i === state.mine ? 'own ' : '') +
        (last?.winners.includes(i) ? 'winner' : '')
      }
    >
      <i>{state.world.rail ? 1 + state.scores.filter((n) => n > state.scores[i]).length : i + 1}</i>
      <span>
        <b>{name}</b>
        <small>
          {state.labels?.[i]?.[l] ||
            (bot
              ? t('Бот', 'Bot')
              : i === state.mine
                ? connection
                  ? t('Вы', 'You')
                  : t('Игрок', 'Player')
                : t('Игрок', 'Player'))}
        </small>
      </span>
      <strong>{state.scores[i]}</strong>
    </li>
  ))
  const remaining = pending ? state.seats.filter((_, i) => !state.locked[i]).map((a) => a.name) : []
  const waiting = pending ? (
    <div className="pf-wait" role="status">
      {state.world.rail ? (
        <b>
          {remaining.length === 1 ? t('Ещё выбирает ', 'Waiting for ') : t('Ещё выбирают ', 'Waiting for ')}
        </b>
      ) : (
        t('Ждём ', 'Waiting for ')
      )}
      {remaining.join(', ')}
      {connection &&
        (sec > 0 ? (
          state.world.rail ? (
            <span aria-live="off">
              {' '}
              · {t('бот доступен через ', 'bot available in ')}
              {sec}
              {t(' с', 's')}
            </span>
          ) : (
            <span>
              {' '}
              · {sec} {t('с до вызова бота', 's until you can call a bot')}
            </span>
          )
        ) : (
          <button className="pf-link" onClick={() => submit(-1)}>
            {t('Заменить на этот ход', 'Cover this turn')}
          </button>
        ))}
    </div>
  ) : undefined
  const issue =
    !trial && (network.issue || error) ? (
      <p role="alert">
        {network.issue
          ? t('Восстанавливаем связь…', 'Reconnecting…')
          : t('Комната обновляется. Повторите ещё раз.', 'Room is updating. Try again.')}
      </p>
    ) : undefined
  return root(
    <>
      {!state?.world.rail && (
        <>
          <div className="pf-art">
            <Theatre id={id} state={state} lang={l} />
          </div>
          <div className="pf-drape" />
        </>
      )}
      <div className="pf-page">
        <header className="pf-bar">
          <button className="pf-back" onClick={goHome} aria-label={exitLabel}>
            <Glyph icon="back" />
            <span>{exitLabel}</span>
          </button>
          <div className="pf-logotype">{state ? meta.name[l] : 'IVA GAMES'}</div>
          <div className="pf-tools">
            <button
              className="pf-ico"
              aria-label={guideTitle}
              title={guideTitle}
              onClick={() => show('guide')}
            >
              <Glyph icon="book" />
            </button>
            {state && (
              <button
                className="pf-ico"
                aria-label={title.ledger}
                title={title.ledger}
                onClick={() => show('ledger')}
              >
                <Glyph icon="list" />
              </button>
            )}
            {connection && rooms?.(l ? 'en' : 'ru')}
            <button className="pf-ico" onClick={audio} title={audioLabel} aria-label={audioLabel}>
              <Glyph icon={['mute', 'sound', 'music'][sound]} />
            </button>
            <button
              className="pf-ico pf-language"
              onClick={() => {
                setL(l ? 0 : 1)
                write('iva.portal.language', l ? 'ru' : 'en')
              }}
            >
              {l ? 'RU' : 'EN'}
            </button>
          </div>
        </header>
        {state && !state.world.rail && (
          <div className="pf-cast">
            <ul>{heads}</ul>
            <div className="pf-ribbon">
              <b>{meta.name[l]}</b>
              <span>
                {state.round} / {state.total}
              </span>
              {state.stat && <span>{state.stat[l]}</span>}
              {connection && !trial && (
                <span className={network.issue ? 'pf-sync offline' : 'pf-sync'}>
                  {network.issue ? t('Связь…', 'Offline…') : t('В сети', 'Online')}
                </span>
              )}
            </div>
          </div>
        )}
        {state && !state.world.rail && !last && !trial && <aside className="pf-side-goal">{goal}</aside>}
        {trial && (
          <aside className="pf-training" role="status">
            {id !== 'nightline' && (
              <b>
                {t('Практика', 'Practice')} {trial.round}/{practiceRounds}
              </b>
            )}
            <span>{coach(trial)[l]}</span>
            {training.length > 1 && (
              <button onClick={undo}>
                {t('↶ Вернуть ход', '↶ Undo')}
                {id === 'nightline' && <kbd>⌫</kbd>}
              </button>
            )}
          </aside>
        )}
        {!state && !connection && (
          <main className="pf-hero">
            <div className="pf-kicker">
              <span />
              {meta.min}–{meta.max} {t('игроков', 'players')} · {minutes[id]} {t('мин', 'min')}
              <span />
            </div>
            <h1>{meta.name[l]}</h1>
            <p>{g.tagline[l]}</p>
            {id === 'nightline' && (
              <span className="nl-premise">
                {t(
                  'Стройте пути и возите грузы. Через 24 ночи победит лидер по капиталу.',
                  'Lay tracks and haul cargo. Highest net worth after 24 nights wins.',
                )}
              </span>
            )}
            <div className="pf-buttons">
              {[
                saved ? info('Продолжить', 'Resume') : info('С ботами', 'With bots'),
                info('С друзьями', 'With friends'),
                info('Обучение', 'Tutorial'),
              ].map((v, i) => button({ title: v }, i, homeActions[i]))}
            </div>
            <button className="pf-link" onClick={() => show(saved ? 'reset' : 'bots')}>
              {id === 'nightline' && <kbd>S</kbd>}
              {id === 'nightline' && !saved && <b>{t('Настроить', 'Setup')} ·</b>}
              {saved
                ? t('Новая партия', 'New game')
                : count +
                  ' ' +
                  t('за столом', 'players') +
                  ' · ' +
                  [t('Легко', 'Easy'), t('Обычно', 'Normal'), t('Сложно', 'Hard')][
                    ['easy', 'normal', 'hard'].indexOf(level)
                  ]}{' '}
              <Glyph icon="settings" />
            </button>
            {rooms?.(l ? 'en' : 'ru')}
          </main>
        )}
        {connection && !state && (
          <div className="pf-joining">
            {network.issue
              ? t('Восстанавливаем связь…', 'Reconnecting…')
              : t('Занимаем места…', 'Taking our seats…')}
          </div>
        )}
        {state?.world.rail ? (
          <Board
            state={state}
            l={l}
            submit={submit}
            again={!connection || connection.rematch ? () => void again() : undefined}
            exit={exit}
            log={() => show('ledger')}
            tutorial={!!trial}
            finish={finishLesson}
            repeat={finishLesson ? () => show('lesson') : undefined}
            returning={!!(local || connection)}
            start={
              finishLesson && !local && !connection && !saved
                ? () => {
                    stopLesson()
                    fresh()
                  }
                : undefined
            }
            blocked={!!pop || (!trial && (network.busy || network.issue))}
            waiting={issue || waiting || (replay ? <div className="nl-acts">{replay}<button onClick={exit} data-choice="2">2 · {t('Выйти', 'Leave')}</button></div> : undefined)}
          />
        ) : (
          state && (
            <main className="pf-play" key={state.step}>
              <div className="pf-kicker">
                <span />
                {last ? t('Финал', 'Final') : state.label[l]}
                <span />
              </div>
              {!last && !state.draft && <div className="pf-goal">{goal}</div>}
              <h2>{headline?.[l]}</h2>
              <p className="pf-hint">{last ? last.help[l] + ' · ' + state.headline[l] : state.help[l]}</p>
              {state.trait && !result && <div className="pf-badge">{state.trait[l]}</div>}
              {state.draft && <div className="pf-badge">{state.draft[l]}</div>}
              {state.review && <div className="pf-review">{state.review[l]}</div>}
              {state.notes && !result && <div className="pf-facts">{state.notes.map(line)}</div>}
              {state.special && (
                <button className="pf-power" aria-pressed={!!boosted} onClick={toggle} disabled={pending}>
                  <kbd>4</kbd> {boosted ? t('Включено', 'Armed') : t('Раз за игру', 'Once')} ·{' '}
                  {state.special[l]}
                </button>
              )}
              {last ? (
                <div className="pf-buttons pf-small">
                  {replay || (!connection || connection.rematch) &&
                    button({ title: info('Реванш', 'Rematch') }, 0, () => void again())}
                  {button({ title: info(exitLabel, exitLabel) }, 1, exit)}
                </div>
              ) : (
                state.options.length > 0 && (
                  <div className={'pf-buttons' + (result && !state.draft ? ' pf-small' : '')}>
                    {state.options.map((o, i) =>
                      button(
                        finishLesson ? { title: info('Закончить обучение', 'Finish practice') } : o,
                        i,
                        () => submit(i),
                        pending || (!trial && (network.busy || network.issue)),
                        state.selected === i,
                      ),
                    )}
                  </div>
                )
              )}
              {pending
                ? waiting
                : result && (
                    <button className="pf-link" onClick={() => show('ledger')}>
                      {t('Разобрать ход', 'See breakdown')} <Glyph icon="list" />
                    </button>
                  )}
              {issue}
            </main>
          )
        )}
      </div>
      {pop && (
        <Pop label={title[pop]} close={close}>
          {pop === 'guide' && (
            <>
              {guide}
              <button className="pf-main" onClick={() => show('lesson')}>
                {helpLabel}
              </button>
            </>
          )}
          {pop === 'exit' && (
            <>
              <p>
                {connection
                  ? t(
                      'Если все выйдут, у вас будет 10 минут на возврат. Через 90 секунд друзья смогут передать пропущенный ход боту.',
                      'Once everyone leaves, you have 10 minutes to return. Friends can let a bot cover a missed move after 90 seconds.',
                    )
                  : t('Партия сохранится в этом браузере.', 'Your game stays in this browser.')}
              </p>
              <button className="pf-main" onClick={exit}>
                {exitLabel}
              </button>
              <button className="pf-link" onClick={close}>
                {t('Остаться', 'Stay')}
              </button>
            </>
          )}
          {pop === 'friends' && (
            <>
              {error ? (
                <><a className="pf-link" href="/rooms">{t('Мои комнаты', 'My rooms')}</a>
                <button className="pf-main" onClick={() => void friends()}>
                  {t('Повторить', 'Retry')}
                </button></>
              ) : linked ? (
                <>
                  <p>
                    {t(
                      'Войдите в Iva Games, чтобы создать комнату. Друзья смогут сесть за стол по гостевой ссылке.',
                      'Sign in to host a room. Friends can take a seat with a guest link.',
                    )}
                  </p>
                  <a className="pf-main" href="/login">
                    {t('Войти', 'Sign in')}
                  </a>
                </>
              ) : (
                <p>{t('Открываем комнаты…', 'Opening rooms…')}</p>
              )}
            </>
          )}
          {pop === 'ledger' && state && (
            <>
              <ul className="pf-scores">{heads}</ul>
              {!state.history.length && (
                <p>{t('Здесь появятся итоги первого раунда.', 'Your first round will appear here.')}</p>
              )}
              {state.history
                .slice()
                .reverse()
                .map((r, i) => (
                  <div className="pf-sheet" key={i}>
                    <h3>
                      {state.history.length - i} · {r.headline[l]}
                    </h3>
                    <p>{r.help[l]}</p>
                    {r.notes.map(line)}
                  </div>
                ))}
            </>
          )}
          {pop === 'reset' && (
            <>
              <p>
                {t(
                  'Новая партия заменит сохранённую игру с ботами.',
                  'A new game will replace your saved practice.',
                )}
              </p>
              <button className="pf-main" onClick={() => show('bots')}>
                {t('Выбрать состав', 'Choose seats')}
              </button>
              <button className="pf-link" onClick={close}>
                {t('Отмена', 'Cancel')}
              </button>
            </>
          )}
          {pop === 'bots' && (
            <>
              <label>
                {t('Игроков вместе с вами', 'Players including you')}
                <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  {Array.from({ length: meta.max - meta.min + 1 }, (_, i) => meta.min + i).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('Боты', 'Bots')}
                <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                  {['easy', 'normal', 'hard'].map((m, i) => (
                    <option value={m} key={m}>
                      {[t('Новички', 'Easy'), t('Обычные', 'Normal'), t('Опытные', 'Hard')][i]}
                    </option>
                  ))}
                </select>
              </label>
              <button className="pf-main" onClick={fresh}>
                {t('Играть', 'Play')}
              </button>
            </>
          )}
        </Pop>
      )}
    </>,
  )
}
export const palette = [
  '#ffc262',
  '#70e1db',
  '#fa8176',
  '#a3b8ff',
  '#bde361',
  '#eb9dff',
  '#f497c0',
  '#f4e7bb',
]
