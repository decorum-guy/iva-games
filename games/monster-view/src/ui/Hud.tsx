import type { CSSProperties, ReactNode } from 'react'
import { coordinate } from '../core/board'
import { forecast, day, guide, type City, type Offer } from '../core/city'
import { feeLine, receipt, rows } from './receipt'
import { ink, paint } from '../art/kit'

export type Translate = (ru: string, en: string) => string
export const sign = ['≋', '☀', '♣', '♦']
export const tone = (i: number) => ({ '--paint': paint[i], '--ink': ink[i] } as CSSProperties)

export function Badge({ i }: { i: number }) {
  return <span aria-hidden className="mv-sign" style={tone(i)}>{sign[i]}</span>
}
export function Coin() {
  return <span className="mv-coin" aria-hidden>✦</span>
}

export type WalkProps = {
  city: City; t: Translate; names: string[]; path: number[]; offers: Offer[]; time: number
}
export function Header({ city, t, names, path, offers, time, controls, me, night = false, schedule, end, bots }: WalkProps & {
  controls: ReactNode; me: number; night?: boolean; schedule?: () => void; end?: boolean; bots?: boolean[]
}) {
  const { balances } = receipt(city, path, offers, time)
  const g = guide(city)
  const upcoming = city.guides.slice(city.turn + (night ? 0 : 1), city.turn + (night ? 2 : 3))
  const tomorrow = (k:number) => !night && (city.turn + 1 + k) % 4 === 0
  const label = night || tomorrow(0) ? t('Завтра ведут','Tomorrow’s guides') :
    upcoming.length > 1 && tomorrow(1) ? t('До и после ночи','Tonight and tomorrow') : t('Дальше ведут','Next guides')
  const queueTitle = upcoming.length ? label + ' · ' + upcoming.map((i) => names[i]).join(' › ') :
    t('Последняя прогулка','Final walk')
  return <header className="mv-head">
    <div className="mv-day"><span>{night ? t('Ночь', 'Night') : t('День', 'Day')} {day(city) + (night ? 0 : 1)}/{night ? 5 : 6}</span>
      <small>{end ? t('Итог','Final') : night ? t('Стройка', 'Build') : t('Прогулка ', 'Walk ') + (city.turn % 4 + 1) + '/4'}</small>
      {(schedule || me >= 0) && <button disabled={!schedule} className="mv-soon" type="button" onClick={schedule} data-do="guides" title={queueTitle}
        aria-label={t('Расписание','Calendar') + ' · ' + queueTitle}>
        <b>{night ? t('Утром','Next') : (city.turn%4+1)+'/4'}</b>
        {upcoming.map((i,k) => <span key={k}>{tomorrow(k) ? '☾' : '›'}<Badge i={i}/></span>)}
      </button>}
    </div>
    <div className="mv-cash">
      {balances.map((c, i) => {
        return <div key={i} style={tone(i)} className={'mv-wallet' + (i === g && !night ? ' mv-current' : '')}>
          <Badge i={i}/><div>
            <small title={names[i]}><span>{names[i]}</span>{bots?.[i] ?
              <em>{t('бот', 'bot')}</em> : i === me && names[i] !== t('Вы','You') ? <em>{t('вы', 'you')}</em> : null}</small>
            <b data-balance={c}><Coin/>{c}</b>
          </div>
        </div>
      })}
    </div>
    <button className="mv-queue" type="button" disabled={!schedule} onClick={schedule} data-do="schedule">
      <small>{end || city.turn === 23 ? t('Расписание','Calendar') : label}</small>
      <span>{upcoming.map((i, k) =>
        <b key={k} style={tone(i)} data-dawn={tomorrow(k)}>{names[i]}</b>)}</span>
    </button>
    <div className="mv-tools">{controls}</div>
  </header>
}

export function Bill({ city, path, offers, names, time, t, more, children }: WalkProps & { more?: () => void; children?: ReactNode }) {
  const { net, items, count, film, paid } = receipt(city, path, offers, time)
  const title = paid ? t('Выплачено', 'Paid out') : film && count === 3 ? t('К выплате', 'To pay') : t('Прогноз', 'Forecast')
  const many = names.length > 2
  const sections = net.map((_,i) => rows(items,i))
  // Reserve line space using only the already public itinerary. A view
  // replaced by a zero on a later step still occupies the same line.
  const finalItems = film ? forecast(city,path,offers).items : items
  const lines = sections.map((a,i) => film ? rows(finalItems,i).length : a.length)
  const dense = many && lines.reduce((sum,n) => sum + n,0) >= 9
  const bundle = many && offers.length > 0 && <div className="mv-offers mv-combo">
    <small>{t('Будки · гиду / хозяину','Booths · guide / owner')}</small>
    {offers.map((a) => <div key={a.owner} style={tone(a.owner)}
      title={names[a.owner] + ' · ' + coordinate(a.tile) + t(' · гиду ',' · guide ') + a.tip +
        t(', себе ', ', owner ') + (5-a.tip)}>
      <Badge i={a.owner}/><b>{names[a.owner]}</b><span>{coordinate(a.tile)}</span>
      <strong>{a.tip} / {5-a.tip}</strong>
    </div>)}
  </div>
  return <aside className="mv-bill" data-paid={paid} data-steps={count} data-many={many} data-dense={dense} data-film={film}>
    <h3>{title}{more && <button className="mv-note" onClick={more} data-do="ledger" aria-label={t('Подробный расчёт', 'Earnings breakdown')}>⋯</button>}</h3>
    {film && <small>{count === 0 ? t('Ждём первый шаг', 'Waiting for first step') : t('Пройдено ', 'Steps taken ') + count + '/3'}</small>}
    {net.map((v, i) => {
      const shown = sections[i]
      return <section key={i} style={{...tone(i),'--lines':lines[i]} as CSSProperties}>
        <div><Badge i={i}/><b>{names[i]}</b><strong>+{v}</strong></div>
        {shown.map((row,j) => {
          const { item:a,owners,amount } = row
          const together = owners.length > 1
          return <p key={j} title={a.source === 'tip' ? owners.map((id) => names[id] + ' +' + a.amount).join(' · ') : undefined}
            data-source={a.source} data-tile-name={coordinate(a.tile)} className={a.reason === 'fold' ? 'mv-loss' : ''}>
          <span>{coordinate(a.tile)} {together ? '· ' + feeLine(row,t) :
            a.source === 'tip' && many ?
            <>{t('доля от ', 'fee from ')}<Badge i={a.owner}/><span className="mv-visually-hidden">{names[a.owner]}</span></> :
            a.source === 'tip' ? t('за поворот', 'guide fee') :
            a.source === 'festival' ? t('фестиваль', 'festival') : a.source === 'booth' ? t('будка', 'booth') :
            a.reason === 'fold' ? t('отель под лапой', 'hotel squashed') : t('вид из окон', 'room view')}</span>
          <b>{together ? '→ +' : ''}{amount}</b></p>
        })}
      </section>
    })}
    {children}
    {bundle}
    {!many && !!offers.length && <div className="mv-offers">
      {offers.map((a) => <div key={a.owner} style={tone(a.owner)}>
        <b>{names[a.owner] === t('Вы','You') ? t('Вы зовёте на ','You chose ') :
          names[a.owner] + t(' зовёт на ',' chose ')}{coordinate(a.tile)}</b>
        <span>{t('Гид','Guide')} +{a.tip} · {t('Будка','Booth')} +{5 - a.tip}</span>
      </div>)}
    </div>}
  </aside>
}

export function Leash({ path, undo, commit, save, t, blocked, confirmLabel, returning }: {
  path: number[]; confirmLabel?: string; returning?: boolean; undo: () => void; commit: () => void; save: () => void; t: Translate; blocked?: boolean
}) {
  return <div className="mv-leash">
    <div className="mv-stops">{[0, 1, 2].map((k) =>
      <span key={k} className={path[k] === undefined ? 'empty' : ''}>{path[k] === undefined ? k + 1 : coordinate(path[k])}</span>)}</div>
    <button className="mv-light" type="button" aria-label={t('Отменить шаг', 'Undo step')} onClick={undo} disabled={!path.length}>↶</button>
    <button className="mv-light" type="button" onClick={save} disabled={path.length !== 3}>{t('Сравнить', 'Compare')}</button>
    <button className="mv-primary" type="button" data-do={returning ? 'return' : 'confirm'} onClick={commit} disabled={blocked || (!returning && path.length !== 3)}>{confirmLabel || t('Вести', 'Walk')}<kbd>↵</kbd></button>
  </div>
}
