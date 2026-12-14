import { useState } from 'react'
import { coordinate } from '../core/board'
import { forecast, guide, leaders } from '../core/city'
import { share } from '../core/share'
import { decisive, type Proposal, type Trip, type View } from '../core/play'
import { Badge, Coin, tone, type Translate } from './Hud'
import { itinerary } from './Journal'
import { gains, rows } from './receipt'

export function download(trip: Trip) {
  // Deliberately omit player names, room ids, clock, drafts and seed.
  const snapshot = share(trip)
  const link = document.createElement('a')
  link.download = 'monster-view-' + (trip.city.turn+1) + '.json'
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{ type:'application/json' }))
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url),2000)
}

export function Result({ names, v, t, replay, journal, again, voted, busy, home }: {
  names: string[]; v: View; t: Translate; replay: (index:number,rate?:number) => void; journal: () => void
  again: (choice:Proposal) => void; voted?: boolean; busy:boolean; home: () => void
}) {
  const [key] = useState(() => decisive(v.film))
  const { city, film } = v
  const winner = leaders(city.cash)
  const trip = film[key]
  const { net,items } = forecast(trip.city,trip.path,trip.offers)
  const driver = names[guide(trip.city)]
  const seconds = Math.floor((v.since - v.startTime)/1000)
  const tally = (p: Proposal) => p === 'same' ? t('Та же карта','Same map') : t('Ещё раз','Play again')
  const summaryLine = winner.length === 1 ? winner[0] === v.me ? t('Вы победили!', 'You win!') :
    names[winner[0]] + t(' побеждает',' wins') : t('Общая победа','Shared victory')
  return <section className="mv-result" aria-label={t('Итог','Result')}>
    <div className="mv-winner">
      <small>{t('6 дней · 24 прогулки','6 days · 24 walks')} · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</small>
      <h1>{summaryLine}</h1>
      {names.map((_n,i) => i).sort((a,b) => city.cash[b]-city.cash[a]).map((i) =>
        <div className="mv-rank" key={i} style={tone(i)} data-winning={winner.includes(i)}>
          <Badge i={i}/><b>{names[i]}{v.people[i].bot ? t(' · бот',' · bot') : i === v.me && names[i] !== t('Вы','You') ? t(' · вы',' · you') : ''}</b>
          <span><Coin/> {city.cash[i]}</span>
        </div>)}
      <div className="mv-return">
        {voted ? <b>{t('Ждём друзей','Waiting for friends')} · {v.proposal && tally(v.proposal)}</b> :
          (['new','same'] as const).map((p) => (!v.proposal || v.proposal === p) && <button key={p}
            className={p === 'new' || v.proposal ? 'mv-primary' : 'mv-light'} data-again={p}
            disabled={busy} onClick={() => again(p)}>{tally(p)}</button>)}
      </div>
      {v.proposal && <p>{t('Согласны','Agreed')} · {v.approved.filter(Boolean).length}/{v.people.filter((p) => !p.bot).length}</p>}
      {v.proposal !== 'new' && <p>{t('На той же карте сохраните участки и фестивали. Первым поведёт другой игрок.',
        'Same map keeps the starting plots and festivals. Another player takes the first walk.')}</p>}
      <button className="mv-text" data-do="home" onClick={home}>{t('В меню','Menu')}</button>
    </div>
    <div className="mv-photo">
      <h2>{t('Решающая прогулка','Decisive walk')} №{key+1}</h2>
      <p>{driver} · {itinerary(trip.path)}</p>
      <div className="mv-prizes">{net.map((coins,i) => {
        const list = rows(items,i)
        const paid = gains(list,t)
        const folded = list.filter((r) => r.item.reason === 'fold')
        return <section style={tone(i)} key={i}>
          <div><Badge i={i}/><b>{names[i]}</b><strong>+{coins}</strong></div>
          {folded.map(({item}) => <p key={item.tile} className="mv-result-fold">
            {t('Плюш смял отель на ','Plush squashed the hotel at ')}{coordinate(item.tile)}{t('. За него 0.','. It earned 0.')}
          </p>)}
          {paid && <p className="mv-result-gains">{paid}</p>}
        </section>
      })}</div>
      <div>
        <button className="mv-primary" data-do="decisive" onClick={() => replay(key)}>{t('Смотреть','Watch')}</button>
        <button className="mv-light" data-do="slow" onClick={() => replay(key,0.4)}>×0.4</button>
      </div>
      <button className="mv-text" onClick={journal} data-do="history">{t('Все прогулки и сделки','All walks and deals')}</button>
      <button className="mv-text" onClick={() => download(trip)} data-do="download">{t('Сохранить повтор','Save replay')}</button>
    </div>
  </section>
}
