import { useEffect, useState } from 'react'
import { Seek } from './Seek'
import { guide } from '../core/city'
import { windows, type Trip } from '../core/play'
import { Bill, Header } from './Hud'
import { FullBill, itinerary } from './Journal'
import { Map } from './Map'
import { playback, useFilm } from './clock'
import { Sound, type Options, Popup } from './preferences'
import { caption, receipt } from './receipt'

export function Reel({ trip, options, leave }: { trip:Trip; options:Options; leave:()=>void }) {
  const { t, ru, band, lang, reduced } = options
  const [film, play] = useState(() => playback(trip))
  const [detail, open] = useState(false)
  const time = useFilm(band,film)
  const { city,offers,path } = trip
  const done = time >= windows.show
  const names = [t('Волна','Wave'),t('Солнце','Sun'),t('Клевер','Clover'),t('Ромб','Diamond')].slice(0,city.cash.length)
  const w = { city,offers,path,time,t,names }
  const bill = receipt(city,path,offers,time)
  const { count,net } = bill
  const { why,other } = caption(bill,path,names,t)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!detail && e.key === 'Escape' && !document.querySelector('dialog[open]')) leave() }
    window.addEventListener('keydown',key)
    return () => window.removeEventListener('keydown',key)
  },[detail,leave])
  return <main className="mv mv-play" data-stage="replay" data-file="true" data-time={Math.floor(time)} lang={lang}>
    <Map city={city} time={time} path={path} offers={offers} lens="island" reduced={reduced}
      names={names} ru={ru} targets={[]} onTile={() => {}}/>
    <Header {...w} me={-1} controls={<Sound options={options}/>}/>
    <article className="mv-task mv-walk">
      <small>{t('Повтор','Replay')} №{city.turn+1} · ×{film.rate}</small>
      <h2>{names[guide(city)]} · {count}/3</h2>
      <p>{why}</p>{other && <p className="mv-tally">{other}</p>}
      {done && <button className="mv-text" data-do="details" onClick={() => open(true)}>{t('Все выплаты','All payouts')}</button>}
    </article>
    <Bill {...w} more={done ? () => open(true) : undefined}/>
    <button className="mv-pocket" disabled={!done} onClick={() => open(true)}>{done ? t('Выплачено','Paid') : t('Прогноз','Forecast')} · {net.join(' : ')}</button>
    <div className="mv-dock">
      <Seek film={film} play={play} time={time} t={t}/>
      {!done ? <>
        <strong>{count ? itinerary(path.slice(0,count)) : t('Начало прогулки','Start of walk')}</strong>
      </> : <>
        <button className="mv-light" data-do="repeat" onClick={() => play(playback(trip))}>{t('Повторить','Replay')}</button>
        <button className="mv-light" data-do="slow" onClick={() => play(playback(trip,0.4))}>×0.4</button>
        <button className="mv-primary" data-do="home" onClick={leave}>{t('В меню','Menu')}</button>
      </>}
    </div>
    {detail && <Popup t={t} title={t('Выплаты','Payouts')} onClose={() => open(false)}>
      <FullBill {...w}/>
      <p>{t('В файле вместо имён указаны знаки владельцев.','The file uses hotel signs in place of player names.')}</p>
    </Popup>}
  </main>
}
