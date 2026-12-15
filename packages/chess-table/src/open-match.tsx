import { TutorialEntry, type TutorialGame } from '@iva-games/chess-guide/tutorial'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { opposite } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { BotOptions, InvitePanel, TableIcon, colorName, networkError, usePreference } from './controls'
import type { Page } from './controls'
import { invite, read, useRoom, write } from './room'
import { unlockSound } from './sound'
import type { TableTheme } from './theme'

type MatchState = {
  position: { turn: Side }
  history: unknown[]
  end: { winner: Side | null; reason: string } | null
  drawOffer: Side | null
}
type Administrative = { kind: 'offer-draw' | 'accept-draw' | 'resign' }
type Local<S> = { state: S; mode: 'engine' | 'hotseat'; side: Side; level: number; seed: number }
export type OpenGameSpec<S extends MatchState, C> = {
  theme: TableTheme
  create: () => S
  valid: (state: unknown) => state is S
  apply: (state: S, action: C | Administrative, side: Side) => S
  worker: () => Worker
  profiles?: {
    inline?: boolean
    options: readonly { id: string; label: readonly [string, string]; description: readonly [string, string] }[]
    create: (profile: string, previous?: S) => S
    current: (state: S) => string
  }
}
export function useOpenMatch<S extends MatchState, C>(spec: OpenGameSpec<S, C>) {
  const { theme } = spec,
    { pref, t, change } = usePreference(theme.id)
  const room = useRoom(theme.id, spec.valid)
  const saveKey = 'iva-table.' + theme.id + '.local'
  const profileKey = 'iva-table.' + theme.id + '.profile'
  const [selectedProfile, setSelectedProfile] = useState(() => {
    const saved = read<string | null>(profileKey, null)
    const options = spec.profiles?.options
    return options?.find(option => option.id === saved)?.id ?? options?.[0]?.id
  })
  const locale = pref.ru ? 0 : 1
  const labelProfile = (id: string | undefined) => spec.profiles?.options.find(option => option.id === id)?.label[locale]
  const [local, setLocal] = useState<Local<S> | null>(() => {
    const saved = read<Local<S> | null>(saveKey, null)
    return saved && spec.valid(saved.state) ? saved : null
  })
  const [initial] = useState(spec.create)
  const [page, go] = useState<Page>(() => (room.direct === null ? 'menu' : 'online'))
  const [last, setLast] = useState<Page>(() => (room.direct === null ? 'local' : 'online'))
  const [overwrite, setOverwrite] = useState<Local<S>['mode']>()
  const [savingError, setSavingError] = useState(false)
  const [flip, setFlip] = useState(false)
  const tried = useRef<string | null>(null)
  const session = room.snapshot
  const state = (page === 'online' ? session?.state : page === 'local' ? local?.state : initial) ?? initial
  const side: Side =
    page === 'online'
      ? (session?.side ?? 'white')
      : local?.mode === 'hotseat' && page === 'local'
        ? state.position.turn
        : pref.side
  const player = page === 'local' && local?.mode === 'engine' ? local.side : side
  const flipped =
    flip !== ((page === 'online' || (page === 'local' && local?.mode === 'engine')) && player === 'black')
  const active = page === 'local' || page === 'online' || page === 'lesson'
  const playable =
    !state.end &&
    state.position.turn === player &&
    (page === 'local' ||
      (page === 'online' &&
        session?.status === 'playing' &&
        !room.busy &&
        !['connection', 'serverError', 'guestRequired', 'roomMissing', 'notYourSeat'].includes(room.error)))
  function save(next: Local<S>) {
    setLocal(next)
    setSavingError(!write(saveKey, next))
  }
  async function connect(id?: string) {
    unlockSound(pref.sound)
    const profile = selectedProfile === spec.profiles?.options[0]?.id ? undefined : selectedProfile
    if (await room.connect(id, colorName(id ? 'black' : 'white', t), id ? undefined : profile)) {
      setLast('online')
      setFlip(false)
      go('online')
    }
  }
  useEffect(() => {
    if (room.direct === null || room.seat?.roomId === room.direct || tried.current === room.direct) return
    tried.current = room.direct
    void connect(room.direct)
  }, [room.direct, room.seat?.roomId])
  useEffect(() => {
    if (
      page !== 'local' ||
      !local ||
      local.mode !== 'engine' ||
      local.state.end ||
      local.state.position.turn === local.side
    )
      return
    const worker = spec.worker()
    let open = true
    worker.onmessage = ({ data }: MessageEvent<C | null>) => {
      if (open && data) save({ ...local, state: spec.apply(local.state, data, opposite(local.side)) })
    }
    const timer = setTimeout(
      () =>
        worker.postMessage({
          state: local.state,
          level: local.level,
          seed: (local.seed + local.state.history.length * 977) >>> 0,
        }),
      200,
    )
    return () => {
      open = false
      clearTimeout(timer)
      worker.terminate()
    }
  }, [page, local, spec])
  function launch(mode: Local<S>['mode'], replace = false, profile = selectedProfile, previous?: S) {
    if (!replace && local && !local.state.end) {
      setOverwrite(mode)
      return
    }
    unlockSound(pref.sound)
    save({
      state: profile && spec.profiles ? spec.profiles.create(profile, previous) : spec.create(),
      mode,
      side: pref.side,
      level: pref.level,
      seed: crypto.getRandomValues(new Uint32Array(1))[0],
    })
    setOverwrite(undefined)
    setLast('local')
    setFlip(false)
    go('local')
  }
  function submit(action: C | Administrative) {
    unlockSound(pref.sound)
    if (page === 'online') {
      void room.submit(action)
      return
    }
    if (page === 'local' && local) save({ ...local, state: spec.apply(local.state, action, player) })
  }
  function menu() {
    if (page === 'local' || page === 'online') setLast(page)
    setOverwrite(undefined)
    go('menu')
  }
  const ongoingLocal = local && !local.state.end,
    ongoingRoom = room.seat && session?.status !== 'finished'
  const resume =
    last === 'online' && ongoingRoom ? 'online' : ongoingLocal ? 'local' : ongoingRoom ? 'online' : null
  const label = (s: Side) =>
    page === 'online' && session?.players[s]
      ? session.players[s]!.name
      : page === 'local' && local?.mode === 'engine'
        ? s === player
          ? t('Вы', 'You')
          : t('Движок', 'Engine') + ' ' + local.level
        : colorName(s, t)
  const error = room.error && <p role="alert">{networkError(room.error, t)}</p>
  const back = (
    <button className="ct-text" onClick={menu}>
      {t('Назад', 'Back')}
    </button>
  )
  function startTutorial(startLesson: () => void) {
    unlockSound(pref.sound)
    startLesson()
    go('lesson')
  }
  function selectProfile(id: string) {
    setSelectedProfile(id)
    write(profileKey, id)
  }
  function openNewGame(id?: string) {
    if (id !== undefined) {
      if (!spec.profiles?.options.some(option => option.id === id)) return
      selectProfile(id)
    }
    go('new')
  }
  function profileOptions() {
    const choices = spec.profiles?.options
    if (!choices) return null
    const option = choices.find(item => item.id === selectedProfile)
    if (spec.profiles?.inline) return <div className="ct-profiles" role="group" aria-label={t('Режим', 'Mode')}>
      <div>
        {choices.map(item => <button key={item.id} disabled={room.busy}
          aria-pressed={item.id === selectedProfile} onClick={() => selectProfile(item.id)}>
          {item.label[locale]}
        </button>)}
      </div>
      {option && <p aria-live="polite">{option.description[locale]}</p>}
    </div>
    return <details className="ct-details">
      <summary>{t('Правила партии', 'Game rules')} · {option?.label[locale]}</summary>
      <label className="ct-field">
        {t('Режим', 'Mode')}
        <select value={selectedProfile} disabled={room.busy} onChange={event => selectProfile(event.currentTarget.value)}>
          {choices.map(item => <option value={item.id} key={item.id}>{item.label[locale]}</option>)}
        </select>
      </label>
      {option && <p>{option.description[locale]}</p>}
    </details>
  }
  function entry(
    game: TutorialGame,
    heading: string,
    description: string,
    help: ReactNode,
    startLesson: () => void,
    resumeLesson = false,
  ): ReactNode {
    if (overwrite)
      return (
        <>
          <h2>{t('Заменить текущую партию?', 'Replace the current game?')}</h2>
          <div className="ct-menu">
            <button className="ct-primary" onClick={() => launch(overwrite, true)}>
              {t('Начать новую партию', 'Start new game')}
            </button>
            <button onClick={() => setOverwrite(undefined)}>{t('Отмена', 'Cancel')}</button>
          </div>
        </>
      )
    if (page === 'menu')
      return (
        <>
          <h1>{heading}</h1>
          <p>{description}</p>
          <div className="ct-menu">
            {resume && (
              <button className="ct-primary" onClick={() => go(resume)}>
                <TableIcon name="start" />
                {t('Продолжить', 'Continue')}
              </button>
            )}
            <button className={resume ? '' : 'ct-primary'} onClick={() => go('new')}>
              <TableIcon name="start" />
              {t('Новая партия', 'New game')}
            </button>
            <TutorialEntry game={game} language={pref.ru ? 'ru' : 'en'} resume={resumeLesson}
              onStart={() => startTutorial(startLesson)}>
              <TableIcon name="lesson" />
              {resumeLesson ? t('Продолжить обучение', 'Resume tutorial') : t('Обучение', 'Tutorial')}
            </TutorialEntry>
            <button onClick={() => go('friend')}>
              <TableIcon name="friend" />
              {t('С другом', 'With a friend')}
            </button>
            <button onClick={() => go('settings')}>
              <TableIcon name="settings" />
              {t('Настройки', 'Settings')}
            </button>
          </div>
          <button className="ct-text" onClick={() => go('help')}>
            {t('Правила', 'Rules')}
          </button>
        </>
      )
    if (page === 'new')
      return (
        <>
          <h2>{t('Новая партия', 'New game')}</h2>
          <BotOptions t={t} pref={pref} change={change} />
          {profileOptions()}
          <div className="ct-menu">
            <button className="ct-primary" onClick={() => launch('engine')}>
              {t('Начать партию', 'Start game')}
            </button>
          </div>
          {back}
        </>
      )
    if (page === 'friend')
      return (
        <>
          <h2>{t('С другом', 'With a friend')}</h2>
          {profileOptions()}
          <div className="ct-menu">
            <button className="ct-primary" disabled={room.busy} onClick={() => void connect()}>
              {t('Создать комнату', 'Create room')}
            </button>
            {ongoingRoom && (
              <button onClick={() => go('online')}>{t('Вернуться в комнату', 'Return to room')}</button>
            )}
            <button onClick={() => launch('hotseat')}>{t('На одном устройстве', 'On one device')}</button>
          </div>
          {error}
          {back}
        </>
      )
    if (page === 'settings')
      return (
        <>
          <h2>{t('Настройки', 'Settings')}</h2>
          <label className="ct-field">
            {t('Язык', 'Language')}
            <select value={pref.ru ? 'ru' : 'en'} onChange={(e) => change('ru', e.target.value === 'ru')}>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="ct-field">
            {t('Доска', 'Board')}
            <select value={pref.three ? '3' : '2'} onChange={(e) => change('three', e.target.value === '3')}>
              <option value="3">3D</option>
              <option value="2">2D</option>
            </select>
          </label>
          <label>
            <input type="checkbox" checked={pref.sound} onChange={(e) => change('sound', e.target.checked)} />{' '}
            {t('Звук', 'Sound')}
          </label>
          <div>{back}</div>
        </>
      )
    if (page === 'help')
      return (
        <>
          <h2>{t('Правила', 'Rules')}</h2>
          {help}
          {back}
        </>
      )
    if (page === 'online' && (!session || session.status === 'waiting'))
      return (
        <>
          <h2>{session ? t('Ждём соперника', 'Waiting for opponent') : t('Комната', 'Room')}</h2>
          {session && spec.profiles && <p>{labelProfile(spec.profiles.current(session.state))}</p>}
          {session ? (
            <InvitePanel url={invite(session.roomId)} t={t} />
          ) : (
            !room.error && <p>{t('Подключаемся…', 'Connecting…')}</p>
          )}
          {error}
          {!session && room.error && (
            <button onClick={() => void connect(room.direct ?? undefined)}>
              {t('Подключиться снова', 'Reconnect')}
            </button>
          )}
          <div>
            <button
              className="ct-text"
              onClick={() => {
                room.exit()
                menu()
              }}
            >
              {t('В меню', 'Back to menu')}
            </button>
          </div>
        </>
      )
    return null
  }
  const [resigning, setResigning] = useState(false)
  useEffect(() => setResigning(false), [page, state.end])
  function matchActions() {
    return (
      <>
        {page === 'online' && error}
        {state.end && (
          <div className="ct-menu">
            <button
              className="ct-primary"
              disabled={page === 'online' && (room.busy || session?.rematch?.includes(side))}
              onClick={() =>
                page === 'online'
                  ? void room.submit({ kind: 'rematch' })
                  : launch(local?.mode ?? 'engine', true, spec.profiles?.current(state), state)
              }
            >
              {page === 'online' && session?.rematch?.includes(side)
                ? t('Ждём соперника', 'Waiting for opponent')
                : t('Реванш', 'Rematch')}
            </button>
          </div>
        )}
        <details className="ct-details">
          <summary>{t('Действия партии', 'Match actions')}</summary>
          {page === 'online' && session && <InvitePanel url={invite(session.roomId)} t={t} />}
          {!state.end && (
            <div className="ct-actions">
              <button onClick={() => (resigning ? submit({ kind: 'resign' }) : setResigning(true))}>
                {resigning ? t('Подтвердить сдачу', 'Confirm resignation') : t('Сдаться', 'Resign')}
              </button>
              {resigning && <button onClick={() => setResigning(false)}>{t('Отмена', 'Cancel')}</button>}
              {(page === 'online' || local?.mode === 'hotseat') && (
                <button
                  disabled={state.drawOffer === player}
                  onClick={() =>
                    submit({ kind: state.drawOffer === opposite(player) ? 'accept-draw' : 'offer-draw' })
                  }
                >
                  {state.drawOffer === opposite(player)
                    ? t('Принять ничью', 'Accept draw')
                    : t('Предложить ничью', 'Offer draw')}
                </button>
              )}
            </div>
          )}
        </details>
      </>
    )
  }
  return {
    pref,
    t,
    change,
    page,
    state,
    player,
    playable,
    active,
    flipped,
    flip: () => setFlip(!flip),
    menu,
    label,
    entry,
    startTutorial,
    openNewGame,
    selectedProfile,
    matchActions,
    submit,
    savingError,
    room,
  }
}
