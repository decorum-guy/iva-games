import '@fontsource-variable/manrope'
import '@fontsource-variable/literata'
import '@fontsource/allura/latin-400.css'
import './styles.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { apply, create, importGame, opposite, result, type Command, type Side } from './core.ts'
import { Play, Lesson } from './Play.tsx'
import { Fox } from './Fox.tsx'
import { Board, Definitions, Language, I, Popup, Piece, Tool, useT } from './ui.tsx'
import { fx, hear, listen, toggle } from './sound.ts'
import {
  read,
  write,
  local,
  hashRoom,
  ticket,
  connect,
  resumeRoom,
  roomMatch,
  command,
  uuid,
  persist,
  recordChoice,
  past,
  file,
  type Match,
  type User,
  type Room,
} from './store.ts'
import type { Memory } from './player.ts'
const Journal = lazy(() => import('./Journal.tsx'))
const initial = create()
const fallback: User = {
  en: false,
  animated: !matchMedia('(prefers-reduced-motion:reduce)').matches,
  seat: 'white',
  elo: 1200,
  sound: true,
}
function Root() {
  const [user, set] = useState<User>(() => read('prefs', fallback))
  useEffect(() => {
    document.documentElement.lang = user.en ? 'en' : 'ru'
    document.body.classList.toggle('still', !user.animated)
    toggle(user.sound)
  }, [user])
  useEffect(listen, [])
  return (
    <Language.Provider value={user.en}>
      <App
        u={user}
        change={(p) => {
          const next = { ...user, ...p }
          set(next)
          write('prefs', next)
        }}
      />
    </Language.Provider>
  )
}
function App({ u, change }: { u: User; change: (p: Partial<User>) => void }) {
  const t = useT(),
    { en, elo, seat, sound } = u
  const [screen, view] = useState<'home' | 'game' | 'lesson' | 'journal'>('home')
  const [panel, set] = useState<
    '' | 'settings' | 'friends' | 'history' | 'join' | 'overwrite' | 'reset' | 'load'
  >(() => (hashRoom() ? 'join' : ''))
  const [m, show] = useState<Match>(),
    [r, room] = useState<Room>()
  const [flip, rotate] = useState(false),
    [busy, wait] = useState(false),
    [offline, disconnect] = useState(false),
    [msg, alert] = useState('')
  const [query, text] = useState(''),
    [pgn, edit] = useState(''),
    [invalid, invalidPgn] = useState(false)
  const [desired, ask] = useState<'bot' | 'pair'>('bot')
  const latest = useRef<Room | undefined>(undefined),
    generation = useRef(0)
  const current = useRef(m)
  current.current = m
  const linkId = hashRoom()
  const bot = local('bot'),
    pair = local('pair'),
    recent = read<string[]>('recent', []),
    hist = past()
  const color = seat === 'black' ? 'black' : 'white'
  const profile = panel === 'settings' && screen === 'home' ? read<Memory | null>('profile', null) : null
  const space = t(
    'Место для сохранений закончилось. Скачайте PGN после партии.',
    'Storage full. Download your PGN after the game.',
  )
  useEffect(() => {
    const handle = () => alert(space)
    window.addEventListener('tricky:full', handle)
    return () => window.removeEventListener('tricky:full', handle)
  }, [space])
  function clear() {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  }
  function home() {
    generation.current++
    latest.current = undefined
    clear()
    room(undefined)
    show(undefined)
    rotate(false)
    view('home')
    set('')
    wait(false)
    disconnect(false)
    alert('')
  }
  function exit() {
    if (screen === 'journal' && r) {
      view('game')
      return
    }
    home()
  }
  function commit(next: Match, mem?: Memory) {
    if (current.current && current.current.id === next.id) hear(current.current.s, next.s)
    persist(next, mem)
    show(next)
  }
  function enter(next: Match, profile?: Memory) {
    home()
    commit(next, profile)
    view('game')
    fx('activate')
  }
  function start(mode: 'bot' | 'pair', force = false) {
    if (!force && local(mode)) {
      ask(mode)
      set('overwrite')
      return
    }
    const me: Side =
      mode === 'pair' ? 'white' : seat === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : seat
    enter({ id: uuid(), time: Date.now(), mode, s: initial, me, ...(mode === 'bot' ? { elo } : {}) })
  }
  function journal(mm: Match) {
    if (!mm.s.end || !mm.s.moves.length) return
    set('')
    alert('')
    rotate(false)
    show(mm)
    view('journal')
  }
  function receive(snap: Room, first = false) {
    const old = latest.current
    if (!first && (!old || old.roomId !== snap.roomId || old.revision > snap.revision)) return
    disconnect(false)
    if (!first && old?.revision === snap.revision && old.status === snap.status) return
    latest.current = snap
    if (old && old.roomId === snap.roomId) {
      if (old.status === 'waiting' && snap.status === 'playing') fx('activate')
      else if (snap.state.moves.slice(0, old.state.moves.length).join() === old.state.moves.join())
        hear(old.state, snap.state)
    }
    const next = roomMatch(snap)
    if (next.s.end) file(next)
    room(snap)
    show(next)
    view('game')
  }
  async function online(id = '') {
    const epoch = ++generation.current
    wait(true)
    alert('')
    try {
      const snap = id && ticket(id) ? await resumeRoom(id) : await connect(id)
      if (epoch !== generation.current) return
      history.replaceState(null, '', '#room=' + snap.roomId)
      set('')
      rotate(false)
      receive(snap, true)
      fx('activate')
    } catch (e) {
      if (epoch === generation.current)
        alert(
          String(e).includes('404')
            ? t('Срок ссылки истёк. Создайте новую партию.', 'Link expired. Create a new game.')
            : String(e).includes('409')
              ? t('Оба места уже заняты.', 'Both seats are taken.')
              : t(
                  'Не удалось подключиться. Проверьте сеть и повторите.',
                  'Could not connect. Check your connection and retry.',
                ),
        )
    } finally {
      if (epoch === generation.current) wait(false)
    }
  }
  async function post(c: Command | { kind: 'rematch' }) {
    if (!r || busy) return
    const epoch = generation.current
    wait(true)
    alert('')
    try {
      const snap = await command(r, c)
      if (generation.current === epoch) receive(snap)
    } catch {
      if (epoch === generation.current) {
        try {
          const snap = await resumeRoom(r.roomId)
          if (epoch === generation.current) {
            receive(snap)
            if (snap.revision === r.revision)
              alert(t('Не доставлено. Повторите действие.', 'Not sent. Please retry.'))
          }
        } catch {
          if (epoch === generation.current) disconnect(true)
        }
      }
    } finally {
      if (generation.current === epoch) wait(false)
    }
  }
  const roomId = r?.roomId
  useEffect(() => {
    if (screen !== 'game' || !roomId) return
    let live = true,
      timer = 0
    async function poll() {
      if (!document.hidden)
        try {
          const next = await resumeRoom(roomId!)
          if (live) receive(next)
        } catch {
          if (live) disconnect(true)
        }
      if (live) timer = window.setTimeout(poll, document.hidden ? 4000 : 1150)
    }
    timer = window.setTimeout(poll, 500)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [screen, roomId])
  useEffect(() => {
    function route() {
      const id = hashRoom()
      if (id) {
        view('home')
        set('join')
        if (ticket(id)) void online(id)
      } else home()
    }
    window.addEventListener('hashchange', route)
    if (hashRoom() && ticket(hashRoom())) route()
    return () => window.removeEventListener('hashchange', route)
  }, [])
  const hero = screen === 'home'
  function close() {
    if (busy) generation.current++
    wait(false)
    alert('')
    set('')
    if (hero) clear()
  }
  function soundChange() {
    toggle(!sound)
    if (!sound) fx('move')
    change({ sound: !sound })
  }
  function importPGN() {
    try {
      const mm: Match = { id: uuid(), time: Date.now(), mode: 'pgn', s: importGame(pgn), me: 'white' }
      file(mm)
      edit('')
      journal(mm)
    } catch {
      invalidPgn(true)
    }
  }
  const eloValid = !query || (Number.isInteger(+query) && +query >= 400 && +query <= 2400)
  return (
    <div className={'shell ' + (hero ? 'home' : screen)}>
      <Definitions />
      <header>
        <a
          className="chess-collection-link"
          href="/"
          title={t('Все шахматы', 'All chess games')}
          aria-label={t('Все шахматы', 'All chess games')}
        >
          <I n="left" />
          <span className="logo">
            <span>Tricky</span> Chess
          </span>
        </a>
        <nav>
          <Tool
            n={sound ? 'on' : 'off'}
            hint={sound ? t('Выключить звук', 'Mute') : t('Включить звук', 'Enable sound')}
            act={soundChange}
          />
          <button className="tool" title={en ? 'Русский' : 'English'} onClick={() => change({ en: !en })}>
            {en ? 'RU' : 'EN'}
          </button>
          <Tool n="settings" hint={t('Настройки', 'Settings')} act={() => set('settings')} />
        </nav>
      </header>
      {hero ? (
        <main className="layout landing">
          <Board
            bottom={color}
            fen={initial.position.fen}
            action={
              !bot && seat === 'white' && eloValid && !panel
                ? (uci) => {
                    const s = importMove(uci)
                    enter(
                      { id: uuid(), time: Date.now(), mode: 'bot', me: 'white', elo, s },
                      recordChoice(initial, uci, elo),
                    )
                  }
                : undefined
            }
          />
          <section className="rail">
            <div className="welcome">
              <div>
                <div className="eyebrow">
                  <I n="spark" />
                  {t('Игра с ботом', 'Play the bot')}
                </div>
                <h1>
                  <span>{t('Хитрый', 'Clever')}</span> {t('Лис', 'Fox')}
                </h1>
              </div>
              <Fox />
            </div>
            <p className="intro">
              {t(
                'Чем чаще вы замечаете ловушки, тем хитрее играет Лис.',
                'The more traps you spot, the trickier Fox gets.',
              )}
            </p>
            <div className="setup">
              <div className="row">
                <label htmlFor="elo">{t('Ваш рейтинг', 'Your rating')}</label>
                <label className="elo">
                  <input
                    id="elo"
                    aria-invalid={!eloValid}
                    aria-label={t('Ваш Elo', 'Your Elo')}
                    inputMode="numeric"
                    value={query || elo}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, '').slice(0, 4)
                      text(v || ' ')
                      if (+v >= 400 && +v <= 2400) change({ elo: +v })
                    }}
                    onBlur={() => {
                      text('')
                    }}
                  />{' '}
                  Elo
                </label>
              </div>
              <input
                type="range"
                min="400"
                max="2400"
                aria-label={t('Уровень Elo', 'Elo level')}
                value={elo}
                onChange={(e) => {
                  text('')
                  change({ elo: +e.target.value })
                }}
                style={{ '--value': (elo - 400) / 20 + '%' } as React.CSSProperties}
              />
              <div className="row limits">
                <span>400</span>
                <span>2 400</span>
              </div>
              <div className="seats" role="group" aria-label={t('Цвет фигур', 'Your pieces')}>
                {(['white', 'random', 'black'] as const).map((value, i) => (
                  <button key={value} aria-pressed={seat === value} onClick={() => change({ seat: value })}>
                    {i === 1 ? <i className="mixed" /> : <Piece id={i === 0 ? 'wk' : 'bk'} />}{' '}
                    {[t('Белые', 'White'), t('Случайно', 'Random'), t('Чёрные', 'Black')][i]}
                  </button>
                ))}
              </div>
            </div>
            <div className="actions">
              {bot && (
                <button className="primary" onClick={() => enter(bot)}>
                  <I n="play" />
                  {t('Продолжить', 'Continue')} · {bot.elo}
                </button>
              )}
              <button
                className={bot ? 'secondary' : 'primary'}
                disabled={!eloValid}
                onClick={() => start('bot')}
              >
                {!bot && <I n="play" />}
                {t('Новая партия', 'New game')}
              </button>
              <button
                className="secondary"
                onClick={() => {
                  set('friends')
                  alert('')
                }}
              >
                <I n="users" />
                {t('С другом', 'With a friend')}
              </button>
            </div>
            <div className="bottom">
              <button className="small" onClick={() => view('lesson')}>
                <I n="book" />
                {t('Обучение', 'Tutorial')}
              </button>
              <button className="small" onClick={() => set('history')}>
                <I n="history" />
                {t('Мои партии', 'My games')}
              </button>
            </div>
          </section>
        </main>
      ) : screen === 'lesson' ? (
        <Lesson
          exit={home}
          again={() => {
            home()
            start('bot')
          }}
        />
      ) : m && screen === 'game' ? (
        <Play
          {...{ m, r, offline, busy, flip, post, commit }}
          rotate={() => rotate(!flip)}
          exit={home}
          restart={() => {
            if (m.mode === 'bot') {
              const me = opposite(m.me)
              enter({ ...m, me, s: initial, pending: undefined, id: uuid(), time: Date.now() })
            } else start('pair')
          }}
          review={() => journal(m)}
        />
      ) : (
        m?.s.end && (
          <Suspense fallback={<p>{t('Открываю разбор…', 'Opening review…')}</p>}>
            <Journal m={m} exit={exit} />
          </Suspense>
        )
      )}
      {msg && !panel && (
        <button role="status" onClick={() => alert('')} className="toast">
          {msg}
        </button>
      )}
      {panel === 'friends' && (
        <Popup title={t('С другом', 'With a friend')} close={close}>
          <p>
            {t(
              'Без часов. Разбор откроется обоим после партии.',
              'No clock. Both players get a review after the game.',
            )}
          </p>
          <button className="primary" disabled={busy} onClick={() => online()}>
            <I n="link" />
            {t('Создать ссылку', 'Create link')}
          </button>
          {pair && (
            <button className="secondary" onClick={() => enter(pair)}>
              {t('Продолжить вдвоём', 'Continue on this device')}
            </button>
          )}
          <button className="secondary" onClick={() => start('pair')}>
            <I n="users" />
            {t('На одном экране', 'Same screen')}
          </button>
          {msg && <p role="alert">{msg}</p>}
          {!!recent.length && (
            <details>
              <summary>{t('Мои комнаты', 'My rooms')}</summary>
              {recent.map((id) => (
                <button className="small" key={id} disabled={busy} onClick={() => online(id)}>
                  {id.slice(0, 10)} <I n="right" />
                </button>
              ))}
            </details>
          )}
        </Popup>
      )}
      {panel === 'join' && (
        <Popup title={t('Партия с другом', 'Play a friend')} close={close}>
          <p>
            {ticket(linkId)
              ? t('Ваша партия', 'Your match')
              : t('Вы играете чёрными. Первый ход у друга.', 'You play Black. Your friend moves first.')}
          </p>
          <button disabled={busy} className="primary" onClick={() => online(linkId)}>
            {ticket(linkId) ? t('Вернуться', 'Resume') : t('Присоединиться', 'Join game')}
          </button>
          {msg && <p role="alert">{msg}</p>}
        </Popup>
      )}
      {panel === 'overwrite' && (
        <Popup title={t('Начать заново?', 'Start over?')} close={close}>
          <p>
            {desired === 'bot'
              ? t('Текущая партия с Лисом не сохранится.', 'Your current game with Fox will be lost.')
              : t(
                  'Незаконченная партия на этом экране не сохранится.',
                  'The current same-screen game will be lost.',
                )}
          </p>
          <button className="primary" onClick={() => enter(local(desired)!)}>
            {t('Продолжить старую', 'Continue current game')}
          </button>
          <button className="secondary" onClick={() => start(desired, true)}>
            {t('Начать новую', 'Start new game')}
          </button>
        </Popup>
      )}
      {panel === 'settings' && (
        <Popup title={t('Настройки', 'Settings')} close={close}>
          <button className="secondary row" aria-pressed={sound} onClick={soundChange}>
            {t('Звук', 'Sound')}
            <I n={sound ? 'on' : 'off'} />
          </button>
          <button
            className="secondary row"
            aria-pressed={u.animated}
            onClick={() => change({ animated: !u.animated })}
          >
            {t('Движение фигур', 'Piece animations')}
            <span>{u.animated ? t('Вкл', 'On') : t('Выкл', 'Off')}</span>
          </button>
          <button className="secondary row" onClick={() => change({ en: !en })}>
            {t('Язык', 'Language')}
            <span>{en ? 'English' : 'Русский'}</span>
          </button>
          {hero && (
            <>
              <h3>{t('Как играет Лис', 'How Fox plays')}</h3>
              <p>
                {t(
                  'Elo задаёт силу Лиса. Он учится на ваших ходах, когда вы играете с ним. Чем чаще вы замечаете подвох, тем сложнее ловушки. Память хранится на этом устройстве.',
                  'Elo sets Fox’s strength. Fox learns from your moves when you play against it. Spot traps consistently and Fox will try harder ones. Memory stays on this device.',
                )}
              </p>
              {profile && (profile.n > 0 || !!profile.style?.seen) && (
                <>
                  <p>
                    {!!profile.style?.seen && (
                      <>
                        {t('Учтено ходов', 'Moves learned from')} · {profile.style.seen}
                      </>
                    )}
                    {!!profile.style?.seen && profile.n > 0 && <br />}
                    {profile.n > 0 && (
                      <>
                        {t('Защитились', 'Defences found')} · {profile.win} / {profile.n}
                      </>
                    )}
                  </p>
                  <button className="small" onClick={() => set('reset')}>
                    {t('Сбросить память Лиса', 'Reset Fox’s memory')}
                  </button>
                </>
              )}
              <details>
                <summary>{t('Об игре', 'About')}</summary>
                <p>
                  {t('Правила шахмат', 'Chess rules')} · chess.js{' '}
                  <a href="/assets/tricky/chess-js.txt">BSD</a>
                  <br />
                  Stockfish 19 Lite · <a href="/assets/tricky/engine/Copying.txt">GPLv3</a> ·{' '}
                  <a href="/assets/tricky/engine/SOURCE.txt">{t('Исходники', 'Source')}</a>
                </p>
              </details>
            </>
          )}
        </Popup>
      )}
      {panel === 'reset' && (
        <Popup title={t('Сбросить память Лиса?', 'Reset Fox’s memory?')} close={close}>
          <p>{t('История партий останется.', 'Your games will stay in the archive.')}</p>
          <button
            className="primary"
            onClick={() => {
              write('profile', null)
              close()
            }}
          >
            {t('Сбросить', 'Reset')}
          </button>
        </Popup>
      )}
      {panel === 'history' && (
        <Popup title={t('Мои партии', 'My games')} close={close}>
          <button
            className="secondary"
            onClick={() => {
              invalidPgn(false)
              set('load')
            }}
          >
            {t('Открыть PGN', 'Import PGN')}
          </button>
          {!hist.length && (
            <p>
              {t(
                'Здесь будут завершённые партии. Откройте любую, чтобы увидеть разбор.',
                'Finished games will appear here. Open a game to see its review.',
              )}
            </p>
          )}
          {hist.map((h) => (
            <button className="record" key={h.id} disabled={!h.s.moves.length} onClick={() => journal(h)}>
              <span>
                {h.mode === 'bot'
                  ? t('Лис · ', 'Fox · ') + h.elo
                  : h.mode === 'room'
                    ? t('По ссылке', 'Online')
                    : h.mode === 'pair'
                      ? t('Вдвоём', 'Same screen')
                      : 'PGN'}
                <small>
                  {new Date(h.time).toLocaleString(en ? 'en-GB' : 'ru-RU', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </small>
              </span>
              <b>{result(h.s)}</b>
              <I n="right" />
            </button>
          ))}
        </Popup>
      )}
      {panel === 'load' && (
        <Popup title={t('Открыть PGN', 'Import PGN')} close={close}>
          <p>
            {t(
              'Вставьте одну завершённую партию или выберите файл.',
              'Paste one completed game or choose a file.',
            )}
          </p>
          <input
            type="file"
            accept=".pgn,.txt"
            aria-label="PGN"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f && f.size <= 1048576) {
                edit(await f.text())
                invalidPgn(false)
              } else invalidPgn(true)
            }}
          />
          <textarea
            aria-label="PGN"
            rows={6}
            value={pgn}
            onChange={(e) => {
              edit(e.target.value)
              invalidPgn(false)
            }}
          />
          {invalid && (
            <p role="alert">
              {t(
                'Проверьте ходы и результат в конце партии. Максимум 1 МБ.',
                'Check the moves and final result. Maximum size is 1 MB.',
              )}
            </p>
          )}
          <button disabled={!pgn.trim()} className="primary" onClick={importPGN}>
            {t('Разобрать партию', 'Review game')}
          </button>
        </Popup>
      )}
    </div>
  )
}
function importMove(uci: string) {
  return apply(initial, { kind: 'move', uci })
}
createRoot(document.getElementById('root')!).render(<Root />)
