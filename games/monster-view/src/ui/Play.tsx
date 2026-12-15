import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { coordinate } from '../core/board'
import { guide } from '../core/city'
import { type Proposal, type View, windows } from '../core/play'
import type { Connection, Session, Signal } from '../session'
import { Badge, Bill, Header, tone, type Translate } from './Hud'
import { ActionBar, Blueprint, Task } from './Actions'
import { Calendar, Compare, FullBill, Journal, Rules } from './Journal'
import { Map } from './Map'
import { Seek } from './Seek'
import { Result } from './Result'
import { asKey, context, edit, type Desk, type Gesture } from './choices'
import { playback, useCountdown, useFilm } from './clock'
import { usePhaseInput } from './usePhaseInput'
import { gameKey } from './input'
import { Popup, Settings, Sound, type Options } from './preferences'
import { caption, receipt } from './receipt'
import { following, morning, type Study } from './futures'
import { TryTomorrow } from './TryTomorrow'

type Panel = 'schedule' | 'rules' | 'history' | 'menu' | 'ledger' | 'compare' | 'last' | 'plans'
export type Props = {
  session: Session; options: Options; lesson: () => void; home: () => void; restart: (p: Proposal) => void
  live?: Connection; voted?: boolean; canVote?: boolean
}

export function namesOf(v: View, t: Translate, online: boolean) {
  const local = [t('Вы','You'),t('Кора','Cora'),t('Мята','Mint'),t('Рик','Rick')]
  const seen = new Set<string>()
  return v.people.map((p,i) => {
    const value = online && !p.bot ? p.name : local[i] || p.name
    const name = seen.has(value) ? value + ' ' + (i+1) : value
    seen.add(name)
    return name
  })
}
function alertText(t: Translate, signal: Signal) {
  switch (signal) {
    case 'closed': return t('Комната закрыта или место недоступно.','Room closed or seat unavailable.')
    case 'storage': return t('Не удалось сохранить на устройстве.','Could not save on this device.')
    case 'stale': return t('Этот выбор уже закрыт. Карта обновлена.','That choice is closed. Board updated.')
    case 'offline': return t('Восстанавливаем связь. Часы в комнате идут.','Reconnecting. Room clock is running.')
    case 'limited': return t('Слишком быстрый ввод. Повторяем…','Too many requests. Retrying…')
    default: return ''
  }
}

export function Play(props: Props) {
  const { session, options:{ t } } = props
  const screen = useSyncExternalStore(session.subscribe,session.read)
  const { view, signal, sending } = screen
  if (!view) return <main className="mv mv-loading">
    <h2>{signal ? alertText(t,signal) : t('К причалу…','Approaching the pier…')}</h2>
    <button className="mv-light" onClick={props.home}>{t('В меню','Menu')}</button>
    {signal && signal !== 'closed' && <button className="mv-primary" onClick={session.retry}>{t('Повторить','Retry')}</button>}
  </main>
  return <Table {...props} v={view} signal={signal} busy={sending}/>
}

function Table({ v,session,options,lesson,home,restart,live,canVote,voted,signal,busy }:
    Props & { v: View; signal: Signal; busy: boolean }) {
  const { t, ru, band, reduced } = options
  const { phase, me } = v
  const original = v.city
  const epoch = String(original.turn) + (phase === 'night' ? 'n' : 'd')
  const state = useRef<{ key: string; desk: Desk }>({ key:'', desk:{} })
  const [, render] = useState(0)
  const [override, setLook] = useState<{ epoch: string; visible: boolean }>()
  const [study, examine] = useState<{ stage:number; study:Study }>()
  const [dialog, changePanel] = useState<{ panel: Panel; fromMenu: boolean }>()
  const panel = dialog?.panel
  const paused = !!dialog?.fromMenu && !live
  const open = (next?: Panel) => changePanel((current) =>
    next && { panel: next, fromMenu: next === 'menu' || !!current?.fromMenu })
  const [archived, project] = useState<ReturnType<typeof playback>>()
  const [retryVote, setRetry] = useState(false)
  const voting = useRef(false)
  const names = namesOf(v,t,!!live)
  const bots = v.people.map((p,i) => !!p.bot || v.substitutes[i])
  const showing = phase === 'show'
  const end = phase === 'end'
  const night = phase === 'night'
  const lookout = override?.epoch === epoch ? override.visible : night
  const look = (visible: boolean) => setLook({ epoch,visible })
  const results = useRef<HTMLDivElement>(null)
  const scroll = useRef(0)
  const replay = (i: number, rate = 1) => {
    if (!archived) scroll.current = results.current?.querySelector('.mv-result')?.scrollTop ?? 0
    open(undefined)
    project(playback(v.film[i],rate))
  }
  useLayoutEffect(() => {
    const sheet = results.current?.querySelector('.mv-result')
    if (sheet && !archived) sheet.scrollTop = scroll.current
  }, [archived])
  const clock = showing && v.last ? {
    trip:v.last, token:'walk-' + v.startTime + '-' + v.stage, elapsed:() => session.now() - v.since, live:true,
  } : archived
  const time = useFilm(band,clock)
  const remaining = useCountdown(session.now,v.until)
  const running = time >= 0 && time < windows.show
  const guard = usePhaseInput(v.stage + '/' + (archived?.token ?? '') + '/' + running)
  const desk = state.current.key === epoch ? state.current.desk : {}
  const ordinary = context(v,desk)
  const { city, path, offers } = clock?.trip ?? { ...ordinary,city:original }
  const w = { city, path, offers, names, time, t }
  const bill = receipt(city,path,offers,time)
  const { count, net } = bill
  const previous = v.history.at(-1)
  const { drawing,targets,privateRoute,selected } = ordinary
  const activeOffer = phase === 'bid' && !ordinary.driver ? v.offer?.tile : undefined
  const focus = drawing ? undefined : desk.cursor ?? activeOffer ?? selected?.tile
  const canTry = night ? !!v.order : drawing && path.length === 3 && original.turn < 23
  const imagine = () => {
    if (!canTry || busy || panel || running) return
    const copy = night && v.order ? morning(city,me,v.order) : following(city,path,offers)
    if (copy) { examine({stage:v.stage, study:copy}); band.play('hover') }
  }
  const status = { t,v,names,desk,choose,busy }
  const ledger = () => open(desk.kept && drawing ? 'compare' : night ? 'plans' : 'ledger')
  const close = () => open(undefined)
  const tags: { tile:number; owner:number; text:string; ping?:boolean }[] = v.pings.flatMap((tile,i) => tile === null || phase !== 'route' ? [] :
    [{ tile, owner:i, text:names[i], ping:true }])
  const pinned = night && v.order?.kind === 'move' ? v.order : null
  if (pinned) {
    tags.push({ tile:pinned.to, owner:me, text:'1 · ' + coordinate(pinned.to) })
    if (pinned.spare !== undefined) tags.push({ tile:pinned.spare, owner:me, text:'2 · ' + coordinate(pinned.spare) })
    if (pinned.fallback !== undefined) tags.push({ tile:city.hotels.find((h) => h.id === pinned.fallback)!.tile,owner:me,text:'+1' })
  }
  useLayoutEffect(() => {
    examine(undefined)
    if (showing || end) open(undefined)
    if (phase === 'route' && state.current.key === epoch && state.current.desk.privatePath) {
      state.current = { key:epoch, desk:{ ...state.current.desk,savedPath:state.current.desk.privatePath,privatePath:undefined,cursor:undefined } }
      render((n) => n+1)
    }
    if (end) band.play('tada')
    if (phase === 'bid' && original.turn && original.turn % 4 === 0) band.play('morning')
    if (phase === 'night') band.play('cabin')
    if (phase === 'route') band.play('camera')
  }, [v.stage])
  useLayoutEffect(() => {
    session.pause(paused)
  },[paused,session])
  function vote() {
    if (!live || voting.current || voted || !canVote) return
    voting.current = true
    setRetry(false)
    void live.vote().then((ok) => { if (ok === false) setRetry(true) }).catch(() => setRetry(true))
      .finally(() => { voting.current = false })
  }
  useEffect(() => {
    if (end && v.approved[me] && canVote && !voted) vote()
  },[end,canVote,voted,v.approved[me]])
  function again(p: Proposal) {
    if (!live) restart(p)
    else if (v.approved[me]) vote()
    else session.send({kind:'again',value:p})
  }
  function choose(action: Gesture) {
    const { view: latest, sending } = session.read()
    if (!latest || sending || running || latest.stage !== v.stage || panel && panel !== 'plans') return
    const before = state.current.key === epoch ? state.current.desk : {}
    const next = edit(latest,before,action)
    if (!next || next.move && !session.send(next.move)) return
    state.current = { key:epoch,desk:next.desk }
    render((n) => n+1)
    if (panel === 'plans') close()
    const locking = next.move && ('lock' in next.move ? next.move.lock : true)
    band.play(locking ? 'confirm' : action.kind === 'back' || next.desk.note ? 'cancel' : 'hover')
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (archived && e.key === 'Escape' && !panel && !document.querySelector('dialog[open]')) {
        e.preventDefault(); project(undefined); return
      }
      if (!gameKey(e) || study || panel || document.querySelector('dialog[open]')) return
      if (running) { if (asKey(e)) e.preventDefault(); return }
      if (e.key === 'Escape') {
        if (privateRoute) choose({kind:'study'})
        else open('menu')
        e.preventDefault()
        return
      }
      if (end || busy) return
      if (e.code === 'Space' && e.target instanceof Element && e.target.closest('button,a')) return
      if (e.code === 'KeyN') { e.preventDefault(); if (!e.repeat) imagine(); return }
      if (e.code === 'KeyV') { e.preventDefault(); if (!e.repeat) look(!lookout); return }
      if (e.code === 'KeyL') { e.preventDefault(); if (!e.repeat) ledger(); return }
      if (e.key.startsWith('Arrow') && e.target instanceof HTMLElement) e.target.blur()
      const action = asKey(e)
      if (!action) return
      e.preventDefault()
      if (action.kind === 'compare' && desk.kept && drawing) ledger()
      else choose(action)
    }
    window.addEventListener('keydown',key)
    return () => window.removeEventListener('keydown',key)
  })
  const liveHeader = <>
    {(!end || archived) && <button disabled={running || end} aria-pressed={lookout} data-do="look" aria-label={t('Показать участки под Плюшем','Reveal plots behind Plush')}
      title={t('Просвет · V','Look through · V')} onClick={() => look(!lookout)}>
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" aria-hidden>
        <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
        {lookout && <path d="M4 20L20 4"/>}
      </svg></button>}
    <Sound options={options}/>
    <button disabled={running} aria-label={t('Меню','Menu')} data-do="menu" onClick={() => open('menu')}>☰</button>
  </>
  const { title:currentLabel,why,other } = caption(bill,path,names,t)
  const previousPayment = previous && !running && !end && <button className="mv-paid" data-do="last" onClick={() => open('last')}>
    <span>{t('Выплачено','Paid')} · №{previous.turn+1}</span>
    <span className="mv-credits">
      {previous.net.map((amount,i) => <b style={tone(i)} key={i} data-me={me===i}
        aria-label={names[i] + ' +' + amount} title={names[i]}><Badge i={i}/>{amount}</b>)}
    </span>
  </button>
  const timer = <div className={'mv-clock' + (remaining <= 8 ? ' mv-hurry' : '')}>
    <span>{phase === 'bid' ? t('Будки','Booths') : night ? t('Стройка','Build') : t('Маршрут','Route')}</span>
    <strong>{remaining}{t(' с',' s')}</strong>
  </div>
  const detailTitle: Record<Panel,string> = {
    rules:t('Как играть','How to play'), menu:t('Вид на монстра','Monster View'),
    schedule:t('Гиды и фестивали','Guides and festivals'), history:t('Журнал','Logbook'),
    ledger:privateRoute ? t('Ваш черновик','Your sketch') : t('Прогноз','Forecast'), compare:t('Два пути','Two routes'),
    last:t('Выплачено','Paid out'), plans:t('Чертёж','Blueprint'),
  }
  if (study?.stage === v.stage && !running && !end) return <>
    <TryTomorrow study={study.study} options={options} timer={timer} names={names} back={() => examine(undefined)}/>
    {signal && <button className="mv-alert" role="status" onClick={session.retry}>{alertText(t,signal)}</button>}
  </>
  return <main {...guard} className="mv mv-play" data-stage={archived ? 'replay' : phase} data-turn={original.turn}
    data-time={Math.floor(time)} data-guide={guide(city)} data-me={me} data-live={!!live} lang={options.lang}>
    <Map city={city} time={time} path={path} offers={offers} night={night}
      lens="island" reduced={reduced} targets={busy || end ? [] : targets} focus={focus} tags={tags}
      names={names} lookout={lookout && !running && !end} ru={ru}
      onTile={(tile) => choose({kind:'tile',tile})} onStroke={drawing ? (tile) => choose({kind:'drag',tile}) : undefined}/>
    {(!end || archived) && <>
      <Header {...w} controls={liveHeader} bots={bots} me={me} night={night}
        schedule={!running && !archived ? () => open('schedule') : undefined}/>
      {clock ? <article className="mv-task mv-walk" key={archived ? 'archive' : clock.token}>
        {archived && <small>{t('Повтор','Replay')} №{city.turn+1} · ×{archived.rate}</small>}
        <div className="mv-progress" aria-hidden>{path.map((tile,i) =>
          <span key={tile} data-reached={i<count} data-here={i===count-1}>{coordinate(tile)}</span>)}</div>
        <h2>{currentLabel}</h2><p>{why}</p>{other && <p className="mv-tally">{other}</p>}
      </article> : <article className="mv-task" key={v.stage}>
        {timer}
        <Task {...status} imagine={canTry ? imagine : undefined} calendar={() => open('schedule')}/>
        {previousPayment}
      </article>}
      {night ? <Blueprint {...status}/> :
        <Bill key={'bill-' + (archived ? 'archive' : clock?.token ?? v.stage)} {...w} more={running || archived ? undefined : ledger}/>}
      {night ? <button className="mv-pocket" data-do="plans" onClick={() => open('plans')}>{t('Заказ и резерв','Order & backup')}</button> :
        <button className="mv-pocket" disabled={running || !!archived} onClick={ledger}>
          <span>{time >= windows.show ? t('Выплачено','Paid') : count === 3 && running ? t('К выплате','To pay') : t('Прогноз','Forecast')}</span>
          {net.map((a,i) => <b style={tone(i)} key={i}><Badge i={i}/>+{a}</b>)}
        </button>}
      <div className="mv-dock" inert={busy && !clock} aria-busy={busy && !clock}>
        {archived && <Seek film={archived} play={project} time={time} t={t}/>}
        {clock ? running ? <>
          <span className="mv-foot">{count}/3</span>
          <strong>{currentLabel}</strong>
          {!archived && <span className="mv-meter" style={{width:(time/windows.show*100)+'%'}}/>}
        </> : <>
          <button className="mv-light" onClick={() => replay(city.turn,archived?.rate)}>{t('Повторить','Replay')}</button>
          <button className="mv-primary" data-do="result" onClick={() => project(undefined)}>{t('К итогу','Result')}</button>
        </> : <ActionBar {...status} details={ledger}/>}
      </div>
    </>}
    {end && !archived && <>
      <div ref={results} style={{display:'contents'}}><Result names={names} v={v} t={t} replay={replay} journal={() => open('history')} again={again}
        voted={voted || v.approved[me] && !retryVote} busy={busy} home={home}/></div>
      <div className="mv-tools mv-endtools">{liveHeader}</div>
    </>}
    {signal && <button role="status" className="mv-alert" onClick={session.retry}>{alertText(t,signal)}</button>}
    {panel && <Popup t={t} title={detailTitle[panel]} onClose={close} wide={panel === 'compare' || panel === 'schedule'}>
      {!end && !paused && <div className="mv-sticky-clock">{timer}</div>}
      {!end && paused && panel !== 'menu' && <p>{t('Тренировка на паузе.','Practice paused.')}</p>}
      {panel === 'rules' && <Rules t={t}/>}
      {panel === 'schedule' && <Calendar v={v} names={names} t={t}/>}
      {panel === 'history' && <Journal v={v} names={names} t={t} replay={end ? replay : undefined}/>}
      {panel === 'plans' && <Blueprint {...status}/>}
      {panel === 'ledger' && <FullBill {...w}/>}
      {panel === 'last' && v.last && <FullBill {...v.last} t={t} names={names}/>}
      {panel === 'compare' && desk.kept && <>
        <Compare {...w} kept={desk.kept}/>
        <button className="mv-primary" onClick={close}>{t('К карте','Back to map')}</button>
      </>}
      {panel === 'menu' && <>
        {live && !end && <p>{t('В комнате время идёт. При выходе вас временно заменит бот.',
          'Room time keeps running. A bot covers for you if you leave.')}</p>}
        {!live && !end && <p>{t('Тренировка на паузе.','Practice paused.')}</p>}
        <button className="mv-primary mv-continue" onClick={close}>{t('Вернуться','Resume')}</button>
        <div className="mv-settings">
          <button data-do="history" onClick={() => open('history')}>{t('Все прогулки и сделки','All walks and deals')}</button>
          <button onClick={() => open('schedule')}>{t('Гиды и фестивали','Guides and festivals')}</button>
          <button onClick={() => open('rules')}>{t('Правила и клавиши','Rules and keys')}</button>
          <button data-do="lesson" onClick={lesson}>{t('Пройти урок','Play the lesson')}</button>
        </div>
        <Settings options={options}/>
        <button className="mv-text" data-do="home" onClick={home}>{t('В меню игры','Game menu')}</button>
      </>}
    </Popup>}
  </main>
}
