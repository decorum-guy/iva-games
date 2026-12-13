import { useState, useRef, useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  cards,
  lanes,
  strength,
  echo,
  price,
  legal,
  rush,
  maxTurns,
  maxHand,
  maxSalt,
  type Unit,
  type Beat,
  type View,
  type Action,
} from './rules'
import { describe, guide, sound, type T } from './voice'
import { attempt, puzzle } from './lesson'
import { pendingBeats } from './playback'
import './table.css'

type Props = {
  lang: 'ru' | 'en'
  path: string
  match: string
  request: <R>(path: string, body?: unknown) => Promise<R>
  exit: () => void
  rematch?: () => Promise<void>
}
function art(id: number) {
  const n = cards[id].art
  return (
    <span
      aria-hidden
      className={'bf-art ' + (n > 8 ? 'ship' : '')}
      style={{ backgroundPosition: (n % 3) * 50 + '% ' + (Math.floor(n / 3) % 3) * 50 + '%' }}
    />
  )
}
// The lane owns its own crossing. Even if the table reflows mid-beat,
// the wake and the impact stay attached to the two opposing slots.
function Landmarks({ hit, clash }: { hit?: boolean; clash?: boolean }) {
  return (
    <div aria-hidden="true" className="bf-harbour">
      <i className={'bf-piece bf-tower' + (hit ? ' struck' : '')} />
      <i className={'bf-piece bf-captain' + (clash ? ' struck' : '')} />
    </div>
  )
}
function Crossing({ clear }: { clear: boolean }) {
  return (
    <span aria-hidden="true" className={'bf-crossing ' + (clear ? 'open' : 'reef')}>
      <i className="bf-piece bf-sloop" />
      <i className="bf-bank" />
    </span>
  )
}
function face(id: number, t: T, u?: Unit, power?: number) {
  const c = cards[id]
  return (
    <span className="bf-card">
      {art(id)}
      <span className="bf-cost">{u ? (u.fresh ? '✦' : u.echo ? '◆' : '') : c.cost}</span>
      <span className="bf-label">{t(...c.name)}</span>
      <span className="bf-stat">
        <b>{power ?? c.atk}</b>
        <b>{u?.hp ?? c.hp}</b>
      </span>
    </span>
  )
}
function Overlay({ children, close, t }: { children: ReactNode; close: () => void; t: T }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="bf-modal"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section>
        <button className="bf-x" aria-label={t('Закрыть', 'Close')} onClick={close}>
          ×
        </button>
        {children}
      </section>
    </dialog>
  )
}
export function FairwayPractice({ lang, close }: Pick<Props, 'lang'> & { close: () => void }) {
  const t: T = (r, e) => (lang === 'ru' ? r : e)
  return createPortal(
    <Overlay close={close} t={t}>
      <Lesson t={t} close={close} standalone />
    </Overlay>,
    document.body,
  )
}
function Lesson({ t, close, standalone = false }: { t: T; close: () => void; standalone?: boolean }) {
  const [stage, setStage] = useState(0)
  const [state, setState] = useState(() => puzzle(0))
  const [index, select] = useState(-1)
  const [victim, offer] = useState(-1)
  const [lane, place] = useState(-1)
  const [ours, theirs] = state.players
  const card = ours.hand[index]
  const move = { kind: 'play' as const, index, victim, lane }
  const available = legal(ours.hand, ours.row, ours.salt, move)
  const played = state.log.find((b) => b.type === 'play')
  const drawn = state.log.some((b) => b.type === 'draw')
  const won = state.score[0] > 0
  const finished = won || drawn || state.active !== 0
  const directHit = state.log.find((b) => b.type === 'face')
  const clash = state.log.find((b) => b.type === 'hit')
  const reset = (n: number) => {
    setStage(n)
    setState(puzzle(n))
    select(-1)
    offer(-1)
    place(-1)
  }
  const act = (a: Action) => setState(attempt(state, a))
  const explanation = () => {
    if (won)
      return stage === 2
        ? t(
            'Спрут добавил 2 силы. Раздор нанёс все 4 урона маяку.',
            'Kraken added 2 power. Discord dealt all 4 damage to the light.',
          )
        : t(
            'Путь свободен. Рывок сразу снял 2 ♥ с маяка.',
            'The lane was open. Rush hit the light for 2 ♥ right away.',
          )
    if (drawn)
      return t(
        'Карты пришли, но на них нет соли. Попробуйте другое снабжение.',
        'More cards, but no salt to spend. Try the other supply.',
      )
    if (clash)
      return (
        t('Дух перехватил удар на линии ', 'A spirit blocked lane ') +
        lanes[clash.lane] +
        t('. Маяк цел. Ищите пустое место напротив.', '. The light is safe. Look for an empty opposing slot.')
      )
    if (finished)
      return t(
        'Без рывка новичок не бьёт по маяку в первый ход.',
        'A new spirit needs Rush to hit the light on its first turn.',
      )
    if (played)
      return t(
        'Карта на поле. Завершите ход, чтобы увидеть результат.',
        'Card placed. End your turn to resolve the attack.',
      )
    if (state.phase === 'choice')
      return t(
        'Сбейте последние 2 ♥ маяка. Раздор стоит 2 соли ◈. Как оплатить карту?',
        'Take the last 2 ♥ off the light. Discord costs 2 salt ◈. How can you pay for it?',
      )
    if (index < 0)
      return [
        t(
          'Выберите Раздор. Рывок позволяет сразу ударить по маяку через пустую линию.',
          'Pick Discord. Rush can hit the light through an open lane right away.',
        ),
        t(
          'Погасите маяк за один ход. Кто может ударить сразу? Найдите новый проход.',
          'Extinguish the light this turn. Who can hit it now? Find the new opening.',
        ),
        t(
          'Соли нет. Выберите Раздор, затем принесите в жертву Спрута на поле.',
          'No salt. Pick Discord, then offer Kraken on your side of the board.',
        ),
      ][stage]
    if (stage === 2 && victim < 0)
      return t(
        'Нажмите на Спрута. Жертва снизит цену на 2 ◈ и даст 2 силы.',
        'Tap Kraken. The offering saves 2 ◈ and adds 2 power.',
      )
    if (stage === 2)
      return t(
        'Можно занять место Спрута или сменить линию. Где открыт путь к маяку?',
        'Keep Kraken’s spot or change lanes. Where is the way to the light open?',
      )
    if (stage === 1) return t(...cards[card].text) + ' ' + t('Куда поставите?', 'Pick a lane.')
    return t(
      'Выберите свою клетку под пустым местом противника.',
      'Choose your slot under an empty opposing slot.',
    )
  }
  return (
    <div className="bf-practice" data-stage={stage}>
      <h2>
        {stage + 1}/3 ·{' '}
        {
          [t('Открытая линия', 'Open lane'), t('Успеть за ход', 'One turn left'), t('Жертва', 'Offering')][
            stage
          ]
        }
      </h2>
      <p role="status">{explanation()}</p>
      <div className="bf-drill-board">
        <Landmarks hit={!!directHit} clash={!!clash} />
        <b>
          {t('Маяк соперника', 'Opposing light')} · {theirs.hp} ♥
        </b>
        <div className="bf-drill-row theirs">
          {theirs.row.map((u, k) => (
            <div key={k} className={finished && lane === k ? (won ? 'through' : 'blocked') : undefined}>
              {u ? face(u.id, t, u) : lanes[k]}
              {finished && lane === k && <strong>{directHit ? '−' + directHit.n + ' ♥' : '0 ♥'}</strong>}
            </div>
          ))}
        </div>
        <div className="bf-drill-row ours">
          {ours.row.map((u, k) => (
            <button
              key={k}
              disabled={finished || !!played || index < 0}
              aria-pressed={lane === k}
              data-lane={k}
              aria-label={lanes[k] + ' ' + (u ? t(...cards[u.id].name) : t('Пусто', 'Empty'))}
              onClick={() => {
                if (u) {
                  offer(victim === k ? -1 : k)
                  place(victim === k ? -1 : k)
                } else place(k)
              }}
            >
              {u ? face(u.id, t, u) : lanes[k]}
              {victim === k && !played && <strong>{t('Жертва', 'Offer')}</strong>}
              {lane === k && finished && (directHit || clash) && <Crossing clear={!!directHit} />}
            </button>
          ))}
        </div>
        <b>
          {t('Ваша сторона', 'Your side')} · {ours.salt} ◈
        </b>
      </div>
      {!played && !drawn && (
        <div className="bf-sample">
          {ours.hand.map((id, k) => (
            <button
              key={k}
              className="bf-held"
              disabled={state.phase === 'choice'}
              aria-pressed={index === k}
              aria-label={t(...cards[id].name) + ' · ' + t(...cards[id].skill)}
              onClick={() => {
                select(k)
                offer(-1)
                place(-1)
              }}
            >
              {face(id, t)}
              <small>{t(...cards[id].skill)}</small>
            </button>
          ))}
        </div>
      )}
      <div className="bf-drill-control">
        {finished ? (
          won && (
            <button className="bf-gold" onClick={() => (stage < 2 ? reset(stage + 1) : close())}>
              {stage < 2
                ? t('Дальше', 'Next')
                : standalone
                  ? t('К играм', 'Back to games')
                  : t('К столу', 'To the table')}
            </button>
          )
        ) : state.phase === 'choice' ? (
          <>
            <button onClick={() => act({ kind: 'salt' })}>{t('+2 соли', '+2 salt')}</button>
            <button onClick={() => act({ kind: 'draw' })}>{t('Добор +2', 'Draw +2')}</button>
          </>
        ) : played ? (
          <button className="bf-gold" onClick={() => act({ kind: 'end' })}>
            {t('Завершить ход', 'End turn')}
          </button>
        ) : (
          index >= 0 && (
            <button className="bf-gold" disabled={!available} onClick={() => act(move)}>
              {t('Играть', 'Play')}
              {lane >= 0 ? ' → ' + lanes[lane] : ''} · {price(card, victim)} ◈
            </button>
          )
        )}
        <button onClick={() => reset(stage)}>{t('Повторить', 'Repeat')}</button>
      </div>
      <small>
        {standalone
          ? t('В матче побеждает первый, кто выиграет две схватки.', 'Win two fights to win the match.')
          : t('Учебный стол. Партия с другом продолжается.', 'Practice board. Your live match continues.')}
      </small>
    </div>
  )
}
function pref(key: string, initial: boolean) {
  try {
    return JSON.parse(localStorage.getItem('fairway-' + key) ?? String(initial)) as boolean
  } catch {
    return initial
  }
}
function save(key: string, value: boolean) {
  try {
    localStorage.setItem('fairway-' + key, String(value))
  } catch {
    /* optional */
  }
}
export default function Fairway(props: Props) {
  const { lang, path, match, request, exit, rematch } = props,
    t: T = (r, e) => (lang === 'ru' ? r : e)
  const [v, set] = useState<View>(),
    [issue, setIssue] = useState(false),
    [busy, lock] = useState(false),
    [notice, warn] = useState(false)
  useEffect(() => {
    const root = document.getElementById('root')
    if (!root || !v) return
    root.inert = true
    return () => {
      root.inert = false
    }
  }, [!!v])
  const [music, mute] = useState(() => pref('sound', true)),
    [still, reduce] = useState(() => pref('still', matchMedia('(prefers-reduced-motion: reduce)').matches))
  const [modal, open] = useState(''),
    [detail, look] = useState<{ id: number; unit?: Unit; value?: number }>()
  const [selected, select] = useState(-1),
    [lane, place] = useState(-1),
    [victim, offer] = useState(-1)
  const [cue, show] = useState<Beat>(),
    queue = useRef<Beat[]>([]),
    latest = useRef<View | undefined>(undefined),
    sending = useRef(false)
  const settings = useRef({ music, still })
  settings.current = { music, still }
  function clear() {
    select(-1)
    place(-1)
    offer(-1)
  }
  function accept(next: View) {
    if (next.match !== match) return
    setIssue(false)
    const prev = latest.current
    if (prev && prev.seat !== next.seat) return
    if (prev && prev.revision >= next.revision) {
      if (prev.revision === next.revision && prev.present !== next.present) {
        latest.current = next
        set(next)
      }
      return
    }
    if (prev) {
      if (prev.fight !== next.fight) show(undefined)
      queue.current = pendingBeats(queue.current, prev, next)
      if (prev.phase !== 'draft' || next.fight !== prev.fight) clear()
    }
    latest.current = next
    set(next)
    warn(false)
  }
  useEffect(() => {
    let stopped = false,
      timer = 0
    async function load() {
      window.clearTimeout(timer)
      // Room polling owns the transition to the next match. The finished
      // board is immutable and /match is unavailable once the lobby reopens.
      if (latest.current?.end) return
      if (!document.hidden && !sending.current) {
        try {
          const r = await request<{ view: View }>(path + '/match')
          if (!stopped) accept(r.view)
        } catch {
          if (!stopped) setIssue(true)
        }
      }
      if (!stopped) {
        clearTimeout(timer)
        timer = window.setTimeout(load, 1100)
      }
    }
    void load()
    const wake = () => void load()
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [match, path, request])
  useEffect(() => {
    let timer = 0
    const tick = () => {
      const b = queue.current.shift()
      show(b)
      if (b) sound(b.type, settings.current.music)
      timer = window.setTimeout(
        tick,
        !b
          ? 60
          : settings.current.still
            ? 80
            : queue.current.length >= 3
              ? 170
              : b.type === 'hit' || b.type === 'face' || b.type === 'offer'
                ? 570
                : b.type === 'win'
                  ? 800
                  : 320,
      )
    }
    tick()
    return () => clearTimeout(timer)
  }, [])
  async function send(action: Action) {
    if (!v || sending.current) return
    sending.current = true
    lock(true)
    warn(false)
    const body = { actionId: crypto.randomUUID(), expectedRevision: v.revision, payload: { match, action } }
    try {
      accept((await request<{ view: View }>(path + '/actions', body)).view)
    } catch {
      try {
        accept((await request<{ view: View }>(path + '/match')).view)
        if (latest.current?.revision === v.revision) warn(true)
      } catch {
        setIssue(true)
      }
    } finally {
      lock(false)
      sending.current = false
    }
  }
  function toggle(key: string, value: boolean) {
    save(key, value)
    if (key === 'sound') {
      mute(value)
      sound('salt', value)
    } else reduce(value)
  }
  function inspect(id: number, unit?: Unit, value?: number) {
    look({ id, unit, value })
    open('card')
  }
  const close = () => open('')
  if (!v)
    return (
      <div className="bf-table bf-loading">
        {issue ? t('Восстанавливаем связь…', 'Reconnecting…') : t('Зажигаем маяк…', 'Lighting the beacon…')}
        <button onClick={exit}>{t('Комнаты', 'Rooms')}</button>
      </div>
    )
  const i = v.seat,
    r = 1 - i,
    me = v.sides[i],
    foe = v.sides[r],
    mine = i === v.active
  const draft = v.phase === 'draft',
    done = !!v.end,
    play = mine && v.phase === 'play',
    choosing = mine && v.phase === 'choice'
  const hand = draft ? v.offer : v.hand,
    id = hand[selected],
    card = cards[id],
    last = v.log.at(-1)!
  const pending = !!cue || queue.current.length > 0
  const showResult = (done || draft) && !pending
  const slot = lane < 0 ? victim : lane
  const action = { kind: 'play' as const, index: selected, lane: slot, victim }
  const allowed = play && legal(v.hand, me.row, me.salt, action)
  const pick = (k: number) => {
    if (!play && !draft) {
      inspect(hand[k])
      return
    }
    select(selected === k ? -1 : k)
    offer(-1)
    place(-1)
  }
  const tip =
    draft && !card
      ? t('Выберите духа в колоду и в стартовую руку.', 'Recruit a spirit for your deck and opening hand.')
      : card
        ? t(...card.skill) + ' · ' + t(...card.text)
        : choosing
          ? t(
              'Бейте по пустым линиям до 0 ♥. Нужно две победы. Соль оплачивает карты.',
              'Hit open lanes to reach 0 ♥. Win twice. Spend salt to play cards.',
            )
          : play
            ? t(
                'Карта → линия. Для жертвы выберите бойца без ✦.',
                'Card → lane. Offer an ally without ✦ for a discount.',
              )
            : t(
                'Удар по пустой линии отнимает ♥. Коснитесь карты для разбора.',
                'Open lanes cost life ♥. Tap a card to inspect it.',
              )
  const title = done
    ? v.end!.winner < 0
      ? t('Ничья', 'Draw')
      : v.end!.winner === i
        ? t('Победа', 'Victory')
        : t('Поражение', 'Defeat')
    : draft
      ? last.side === i
        ? t('Вы выиграли схватку', 'You won the fight')
        : last.side < 0
          ? t('Ничья', 'Draw')
          : t('Друг выиграл схватку', 'Friend won the fight')
      : mine
        ? t('Ваш ход', 'Your turn')
        : !v.present
          ? t('Ждём друга', 'Waiting for friend')
          : t('Ход друга', 'Friend’s turn')
  const header = (j: number) => {
    const p = v.sides[j]
    return (
      <div
        className={
          'bf-player ' + (j === i ? 'local' : 'remote') + (j === v.active && !done && !draft ? ' active' : '')
        }
      >
        <span
          className={
            cue && cue.side !== j && ['face', 'breach'].includes(cue.type) ? 'bf-life wounded' : 'bf-life'
          }
        >
          ♥ {p.hp}
        </span>
        <span className="bf-name">
          {j === i ? (
            t('Вы', 'You')
          ) : (
            <>
              <span
                title={v.present ? t('За столом', 'At the table') : t('Нет связи', 'Away')}
                aria-label={v.present ? t('За столом', 'At the table') : t('Нет связи', 'Away')}
              >
                {v.present ? '●' : '○'}
              </span>{' '}
              {p.name}
            </>
          )}
        </span>
        <span className="bf-wins">{[1, 2].map((n) => (v.score[j] >= n ? '◆' : '◇'))}</span>
        <span className="bf-salt">◈ {p.salt}</span>
        <span className="bf-backs" aria-label={t('В руке ', 'In hand ') + p.count}>
          {Array.from({ length: p.count }, (_, k) => (
            <i key={k} style={{ rotate: (k - (p.count - 1) / 2) * 5 + 'deg' }} />
          ))}
        </span>
      </div>
    )
  }
  function row(j: number) {
    const side = v!.sides[j]
    return (
      <div className={'bf-row ' + (j === i ? 'ours' : 'theirs')}>
        {side.row.map((u, k) => {
          const canOffer = play && !!card && j === i && u && !u.fresh
          const target = j === i && play && !!card && (!u || canOffer)
          const effect = cue?.lane === k ? cue : undefined
          const striker = effect && effect.side === j && ['hit', 'face'].includes(effect.type)
          const struck = effect && effect.side !== j && ['hit', 'hex', 'surge'].includes(effect.type)
          const cost = effect && effect.side === j && effect.type === 'offer'
          const enter = effect && effect.side === j && effect.type === 'play'
          const power = strength(side.row, k)
          return (
            <button
              key={k}
              className={[
                'bf-slot',
                target ? 'target' : '',
                j === i && slot === k && play ? 'picked' : '',
                j === i && victim === k ? 'victim' : '',
              ].join(' ')}
              data-lane={k}
              disabled={busy || (!u && !target)}
              aria-label={
                lanes[k] +
                ' ' +
                (u ? t(...cards[u.id].name) + ' ' + power + ' / ' + u.hp : t('Пусто', 'Empty'))
              }
              onClick={() => {
                if (canOffer) {
                  offer(victim === k ? -1 : k)
                  place(-1)
                } else if (u) inspect(u.id, u, power)
                else place(k)
              }}
            >
              {u ? face(u.id, t, u, power) : <span className="bf-mark">{lanes[k]}</span>}
              {j === i && victim === k && <strong>{t('Жертва', 'Offer')}</strong>}
              {striker && <Crossing clear={effect.type === 'face'} />}
              {effect && (striker || cost || struck || enter) && (
                <span
                  key={v!.log.indexOf(effect)}
                  className={'bf-fx ' + (striker ? 'strike' : cost ? 'sink' : struck ? 'shake' : 'arrive')}
                >
                  {art(struck ? effect.target : effect.id)}
                  {struck && <b>−{effect.n}</b>}
                  {cost && <b>◈</b>}
                  {striker && effect.back > 0 && <b>−{effect.back}</b>}
                </span>
              )}
            </button>
          )
        })}
      </div>
    )
  }
  const entry = (b: Beat) => (
    <>
      {b.side >= 0 && <b>{b.side === i ? t('Вы', 'You') : foe.name} · </b>}
      {describe(b, t)}
    </>
  )
  const disabled = busy || issue
  const board = (
    <div
      className={'bf-table' + (still ? ' still' : '')}
      lang={lang}
      data-phase={v.phase}
      data-mine={mine}
      data-rev={v.revision}
      onPointerDown={() => sound('select', music)}
    >
      <div className="bf-bar">
        <button className="bf-brand" onClick={() => open('menu')} aria-label={t('Меню', 'Menu')}>
          ☰ <span>{t('Слепой фарватер', 'Blind Fairway')}</span>
        </button>
        <span className="bf-clock">
          <span>
            {t('Схватка', 'Fight')} {v.fight} ·{' '}
          </span>
          {t('Ход', 'Turn')} {v.turn}/{maxTurns}
        </span>
        <button onClick={() => open('log')}>{t('Журнал', 'Log')}</button>
        <button onClick={() => open('lesson')}>{t('Урок', 'Lesson')}</button>
        <button onClick={() => toggle('sound', !music)} aria-label={t('Звук', 'Sound')} aria-pressed={music}>
          {music ? '♫' : '♩ ×'}
        </button>
      </div>
      <div className="bf-sea">
        <div className="bf-ray" />
        <div className="bf-mist" />
        {header(r)}
        <div className="bf-field">
          <Landmarks hit={cue?.type === 'face'} clash={cue?.type === 'hit'} />
          {row(r)}
          <div className="bf-line">
            <span>{pending && (done || draft) ? t('Исход схватки', 'Resolving') : title}</span>
          </div>
          {row(i)}
        </div>
        {header(i)}
        {showResult && (
          <div className="bf-result">
            <h2>
              {title} · {v.score[i]} – {v.score[r]}
            </h2>
            {done ? (
              <>
                <p>
                  {v.end?.reason === 'resign'
                    ? t('Партия завершена сдачей', 'Match ended by resignation')
                    : t('Маяк гаснет до новой встречи', 'The light fades until next time')}
                </p>
                {rematch ? (
                  <button
                    disabled={busy}
                    className="bf-gold"
                    onClick={async () => {
                      lock(true)
                      try {
                        await rematch()
                      } catch {
                        warn(true)
                      } finally {
                        lock(false)
                      }
                    }}
                  >
                    {t('Реванш в комнате', 'Rematch in room')}
                  </button>
                ) : (
                  <p>
                    {t(
                      'Хозяин откроет реванш. Подтвердите готовность в комнате.',
                      'The host can reopen the room. Ready up there for a rematch.',
                    )}
                  </p>
                )}
                <button onClick={exit}>{t('К комнатам', 'Rooms')}</button>
              </>
            ) : (
              <p>
                {last.turn === maxTurns
                  ? t('Рассвет. Сравнили оставшиеся жизни.', 'Dawn. Remaining life decides.')
                  : t('Маяк погас.', 'The light went out.')}{' '}
                {t('Соперники меняются очерёдностью.', 'The other keeper opens next.')}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="bf-dock">
        <button className="bf-event" onClick={() => open('log')} role="status">
          {issue
            ? t('Восстанавливаем связь…', 'Reconnecting…')
            : notice
              ? t('Проверьте позицию и повторите.', 'Check the board and retry.')
              : entry(cue ?? last)}
        </button>
        <div className="bf-hand">
          {hand.map((id, k) => (
            <button
              key={k + '-' + id}
              className="bf-held"
              aria-pressed={selected === k}
              disabled={busy}
              data-index={k}
              aria-label={
                t(...cards[id].name) +
                ' · ' +
                t('Цена ', 'Cost ') +
                cards[id].cost +
                ' · ' +
                t(...cards[id].text)
              }
              onClick={() => pick(k)}
            >
              {face(id, t)}
              <small>{t(...cards[id].skill)}</small>
            </button>
          ))}
          {!hand.length && (
            <p>{draft ? t('Ждём выбор друга', 'Waiting for your friend') : t('Рука пуста', 'Empty hand')}</p>
          )}
        </div>
        <div className="bf-tip">
          {card && <button onClick={() => inspect(id)}>{t(...card.name)} ⤢</button>}
          <span>{tip}</span>
        </div>
        <div className="bf-actions" aria-live="polite">
          {choosing ? (
            <>
              <button
                className="bf-gold"
                disabled={disabled}
                data-act="salt"
                onClick={() => send({ kind: 'salt' })}
              >
                ◈ +{Math.min(2, maxSalt - me.salt)} {t('соли', 'salt')}
              </button>
              <button
                data-act="draw"
                disabled={disabled || !me.left || hand.length >= maxHand}
                onClick={() => send({ kind: 'draw' })}
              >
                {t('Добор', 'Draw')} +{Math.min(2, me.left, maxHand - hand.length)} · {t('ост.', 'left')}{' '}
                {me.left}
              </button>
            </>
          ) : draft && hand.length ? (
            <button
              className="bf-gold"
              data-act="draft"
              disabled={!card || disabled}
              onClick={() => send({ kind: 'draft', pick: selected })}
            >
              {t('Взять в колоду', 'Recruit')}
            </button>
          ) : play ? (
            <>
              {card ? (
                <button
                  className="bf-gold"
                  data-act="play"
                  disabled={!allowed || disabled}
                  onClick={() => send(action)}
                >
                  {me.salt < price(id, victim)
                    ? t('Мало соли', 'Need salt')
                    : slot < 0
                      ? t('Выберите линию', 'Pick a lane')
                      : (victim >= 0 ? t('Жертва', 'Offer') : t('Играть', 'Play')) + ' → ' + lanes[slot]}{' '}
                  · {price(id, victim)} ◈
                  {victim >= 0 &&
                    (echo(me.row, victim) === 'power' ? t(' +2 сил.', ' +2 pow') : t(' +2 ст.', ' +2 HP'))}
                </button>
              ) : (
                <span>
                  {t('Колода', 'Deck')} · {me.left}
                </span>
              )}
              <button
                data-act="end"
                className={card ? '' : 'bf-gold'}
                disabled={disabled}
                onClick={() => send({ kind: 'end' })}
              >
                {t('Завершить ход', 'End turn')}
              </button>
            </>
          ) : (
            <button onClick={() => open('rules')}>{t('Правила', 'Rules')}</button>
          )}
        </div>
      </div>
      {modal && (
        <Overlay close={close} t={t}>
          {modal === 'card' && detail && (
            <>
              <div className="bf-big">{face(detail.id, t, detail.unit, detail.value)}</div>
              <h2>{t(...cards[detail.id].skill)}</h2>
              <p>{t(...cards[detail.id].text)}</p>
              <p>
                {t('Цена', 'Cost')} ◈ {cards[detail.id].cost} · {t('Сила', 'Power')}{' '}
                {detail.value ?? cards[detail.id].atk} · {t('Стойкость', 'Health')}{' '}
                {detail.unit?.hp ?? cards[detail.id].hp}
              </p>
              {detail.unit && detail.value !== detail.unit.atk && (
                <p>
                  {t('Дозор рядом', 'Adjacent Watch')} +{detail.value! - detail.unit.atk}
                </p>
              )}
              {detail.unit?.fresh && (
                <p>
                  {rush(detail.unit)
                    ? t('✦ Может ударить сразу', '✦ May strike immediately')
                    : t('✦ Пока бьёт только по существам', '✦ Only attacks creatures for now')}
                </p>
              )}
              {detail.unit?.echo && (
                <p>
                  {t('Жертва', 'Offering')}{' '}
                  {detail.unit.echo === 'power' ? t('+2 силы', '+2 power') : t('+2 стойкости', '+2 health')}
                </p>
              )}
            </>
          )}
          {modal === 'menu' && (
            <>
              <h2>{t('Слепой фарватер', 'Blind Fairway')}</h2>
              <button onClick={() => open('rules')}>{t('Правила', 'Rules')}</button>
              <button onClick={() => open('lesson')}>{t('Урок', 'Lesson')}</button>
              <p>
                <button aria-pressed={still} onClick={() => toggle('still', !still)}>
                  {t('Меньше движения', 'Reduce motion')} {still ? '✓' : '○'}
                </button>
              </p>
              <button onClick={exit}>{t('К комнатам', 'Rooms')}</button>
              {!done && <button onClick={() => open('resign')}>{t('Сдаться', 'Resign')}</button>}
            </>
          )}
          {modal === 'resign' && (
            <>
              <h2>{t('Сдать всю партию?', 'Concede the match?')}</h2>
              <button onClick={close}>{t('Продолжить', 'Continue')}</button>
              <button
                data-act="resign"
                onClick={() => {
                  close()
                  void send({ kind: 'resign' })
                }}
              >
                {t('Сдаться', 'Resign')}
              </button>
            </>
          )}
          {modal === 'lesson' && <Lesson t={t} close={close} />}
          {modal === 'rules' && (
            <>
              <h2>{t('Правила', 'Rules')}</h2>
              {guide(t).map((s) => (
                <p key={s}>{s}</p>
              ))}
            </>
          )}
          {modal === 'log' && (
            <>
              <h2>{t('Бортовой журнал', 'Ship’s log')}</h2>
              {v.log
                .slice()
                .reverse()
                .map((b, k) => (
                  <p key={k}>
                    {b.fight}.{b.turn} · {entry(b)}
                  </p>
                ))}
            </>
          )}
        </Overlay>
      )}
    </div>
  )
  return createPortal(board, document.body)
}
