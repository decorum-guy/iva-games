import { coordinate } from '../core/board'
import { day, forecast, guide, site } from '../core/city'
import { type View } from '../core/play'
import { context, type Desk, type Gesture, type Note } from './choices'
import { Badge, Leash, tone, type Translate } from './Hud'
import { handoff, itinerary, total, work } from './Journal'
import { traffic } from './futures'

export type Choose = (g: Gesture) => void
type Props = { t: Translate; v: View; names: string[]; desk: Desk; choose: Choose; busy: boolean }

export function noteText(t: Translate, n: Note) {
  switch (n) {
    case 'neighbour': return t('Шагните на соседнюю клетку по прямой.', 'Pick a square next to Plush. No diagonals.')
    case 'trace': return t('Там след или тупик. Выберите другую клетку.', 'A footprint or a dead end blocks that route. Try another square.')
    case 'reach': return t('Плюш не попадёт сюда за три шага.','Plush cannot get there in three steps.')
    case 'hotel': return t('Выберите свой одноэтажный отель.', 'Pick one of your one-storey hotels.')
    case 'own': return t('Сначала выберите свой отель.','Pick one of your hotels first.')
    case 'plot': return t('Выберите пустую клетку без фонтана.', 'Choose an empty square without the fountain.')
    case 'full': return t('Путь готов. Нажмите «Вести» или отмените шаг.', 'All three steps are set. Press Walk or undo a step.')
    case 'spare': return t('Для резерва нужен другой пустой участок.','Pick a different empty plot as backup.')
    case 'select': return t('Нажмите на клетку с метками по углам.', 'Pick a square with marked corners.')
    case 'three': return t('Проложите путь из трёх шагов.', 'Choose all three steps.')
  }
}

export function Split({ t,tip,set }: { t: Translate; tip:number; set: (n:number) => void }) {
  return <div className="mv-split" role="group" aria-label={t('Доля гида','Guide share')}>
    <span>{t('Гиду','Guide')}</span>
    {[1,2,3,4].map((n) => <button key={n} data-tip={n} aria-pressed={tip === n} onClick={() => set(n)}>{n}</button>)}
    <span>{t('Вам ','You ')}<b>{5-tip}</b></span>
  </div>
}

export function ActionBar({ t,v,names,desk,choose,busy,details }: Props & { details: () => void }) {
  const { phase,city } = v
  const { bid, path, driver, drawing, privateRoute, tip, night, selected, active, ping, targets, offTarget } = context(v,desk)
  const c = (kind: Exclude<Gesture['kind'],'tip'|'tile'|'drag'|'arrow'>) => () => choose({kind})
  const undo = (blocked: boolean) => <button disabled={blocked} className="mv-light mv-undo" aria-label={t('Отменить','Undo')} onClick={c('back')}>↶</button>
  const pass = <button className="mv-text" data-do="pass" onClick={c('pass')}>{t('Пропустить','Skip')}</button>
  const primary = (label: string,disabled = false) => <button className="mv-primary" data-do="confirm" disabled={disabled || busy} onClick={c('commit')}>{label}<kbd>↵</kbd></button>
  const study = <button className="mv-light" data-do="study" onClick={c('study')}>{t('Проверить путь', 'Test a route')}</button>
  const building = !!v.order
  if (drawing) return <>
    {privateRoute && phase === 'bid' && active && v.offer &&
      <Split t={t} tip={tip} set={(tip) => choose({kind:'tip',tip})}/>}
    <Leash t={t} path={path} undo={c('back')} save={desk.kept ? details : c('compare')} commit={c('commit')}
      blocked={phase === 'bid' && driver} returning={privateRoute}
      confirmLabel={privateRoute ? phase === 'bid' && active ? t('К будке','To booth') : t('К гиду','To guide') :
        phase === 'bid' ? t('Ждём будки', 'Waiting') : undefined}/>
  </>
  if (bid) return <>
    <Split t={t} tip={tip} set={(tip) => choose({kind:'tip',tip})}/>
    {undo(!v.offer)}
    {primary(t('Поставить','Place') + (v.offer ? ' ' + coordinate(v.offer.tile) : ''), !v.offer || offTarget)}
    {pass}
  </>
  if (night && active) {
    const canPick = desk.aiming || !!desk.reserve
    const action = canPick || !building ? t('Выбрать','Select') : t('Заказать','Order')
    return <>
      <button className="mv-light" data-do="floor" disabled={selected?.floors !== 1} onClick={c('floor')}>{t('+ Этаж','+ Floor')}</button>
      {undo(!selected)}
      {primary(action, (!desk.aiming && !building) || (!!desk.reserve && !desk.aiming))}
      {pass}
    </>
  }
  if (ping) return <>
    <b>{t('Позвать гида', 'Call the guide')}</b>
    {primary(desk.cursor === undefined ? t('Позвать', 'Call') : t('Зову на ','Come to ') + coordinate(desk.cursor), !targets.includes(desk.cursor ?? -1))}
    {study}
  </>
  return <>
    <b>{night ? t('Заказ принят', 'Order placed') : phase === 'bid' ? t('Выбор сделан', 'Choice locked') :
      t('Гид · ','Guide · ') + names[guide(city)]}</b>
    {!night && study}
    <button className="mv-text" onClick={details}>{t('Подробнее','Details')}</button>
  </>
}

export function Blueprint({ t, v, names, desk, choose, busy }: Props) {
  const { city, order } = v
  const { selected, active } = context(v,desk)
  const movable = order?.kind === 'move'
  const other = (kind:'fallback'|'spare',label:string) =>
    <button className="mv-light" disabled={busy} data-do={kind} aria-pressed={desk.reserve === kind} onClick={() => choose({kind})}>{label}</button>
  const floor = movable && city.hotels.find((h) => h.id === order.fallback)
  return <aside className="mv-bill mv-plan">
    <h3>{t('Ваш заказ','Your order')}</h3>
    {selected && <h4>{coordinate(selected.tile)} · {selected.floors === 2 ? t('два этажа','two floors') : t('один этаж','one floor')}</h4>}
    {!order ? <p>{t('Пока без изменений','No changes yet')}</p> : movable ?
      <p>{t('Переезд на ','Move to ') + coordinate(order.to)}</p> :
      <p>{t('Второй этаж удвоит плату за вид до 4 монет.', 'A second floor doubles your income from a view to 4 coins.')}</p>}
    {movable && <div className="mv-backup">
      <b>{t('Если займут','If taken')}</b>
      {active ? other('spare',t('Запасной участок','Alternate plot') + (order.spare !== undefined ? ' ' + coordinate(order.spare) : '')) :
        order.spare !== undefined && <p>{coordinate(order.spare)}</p>}
      {active && city.hotels.some((h) => h.owner === v.me && h.floors === 1) ?
        other('fallback',t('Резервный этаж','Fallback floor') + (floor ? ' ' + coordinate(floor.tile) : '')) :
        floor && <p>{t('Этаж на ','Floor at ') + coordinate(floor.tile)}</p>}
    </div>}
    <section>
      <h4>{t('Очередь на стройку', 'Building order')}</h4>
      {city.priority.map((i,k) => <div key={i} style={tone(i)}>
        <span>{k+1}</span><Badge i={i}/><b>{names[i]}</b>{v.ready[i] && '✓'}
      </div>)}
    </section>
  </aside>
}

export function Task({ t,v,names,desk,choose,busy,calendar,imagine }: Props & { calendar: () => void; imagine?: () => void }) {
  const { phase,city,me,order } = v
  const { bid, ping, path, drawing, driver, privateRoute, offers, selected, night, active, ways, tip, offTarget } = context(v,desk)
  const g = guide(city), who = names[g], fair = site(city), future = city.festivals[day(city)+1]
  const reach = bid && v.offer ? traffic(city,v.offer.tile) : undefined
  const last = v.nights.at(-1)
  const report = !night && city.turn % 4 === 0 && last?.changes.find((c) => c.owner === me)
  const response = v.order && !desk.reserve && !desk.aiming
  const title = night ? !active ? t('Заказ принят','Order in') :
    desk.reserve === 'spare' ? t('Запасной двор','Second choice') :
    desk.reserve ? t('Если переезд сорвётся', 'If the move fails') :
    !selected ? t('Выберите отель','Pick a hotel') :
    response ? t('Подтвердите заказ', 'Confirm your order') : t('Этаж или переезд?','Build or move?') :
    privateRoute && v.offer ? t('Будка ','Booth ') + coordinate(v.offer.tile) + t(' · черновик',' · sketch') :
    privateRoute ? t('Ваш черновик','Private route') :
    driver ? phase === 'bid' ? t('Вы гид', 'You’re the guide') : t('Ведите Плюша', 'Lead Plush') :
    bid ? t('Поставьте фотобудку', 'Place a photo booth') : phase === 'bid' ? t('Выбор сделан', 'Choice locked') :
    t('Гид · ','Guide · ') + who
  const invalid = offTarget && v.offer ? t('Сюда не дойти. Если время выйдет, будка останется на ', 'Out of reach. When time runs out, your booth stays at ') + coordinate(v.offer.tile) + '.' :
    offTarget ? noteText(t,'reach') : undefined
  const caption = night ?
    !active ? t('Остальные ещё строят. Можно посмотреть, кто завтра гид.', 'Others are still building. Check who leads tomorrow.') :
    desk.reserve === 'spare' ? t('Выберите ещё один пустой участок.','Pick another empty plot.') :
    desk.reserve ? t('Выберите свой отель в один этаж. Если переезд сорвётся, добавим второй.', 'Choose a one-storey hotel. If the move fails, it gets a second floor.') :
    !selected ? t('Нажмите на свой отель. За ночь можно надстроить этаж или переехать.', 'Tap your hotel. Each night you can add a floor or move.') :
    response && order ? order.kind === 'move' ?
      coordinate(selected.tile) + ' → ' + coordinate(order.to) + (selected.floors === 2 ? t(' · оба этажа', ' · both floors') : '') :
      t('Второй этаж на ', 'Second floor at ') + coordinate(selected.tile) :
    selected.floors === 2 ? t('Коснитесь пустого участка. Оба этажа переедут.','Pick an empty plot. Both floors will move.') :
    t('«+ Этаж» удвоит плату за вид. Для переезда нажмите на пустую клетку.', 'Use + Floor to double your view income, or tap an empty square to move.') :
    privateRoute && phase === 'bid' && active && v.offer ?
      t('Сравните пути и выберите долю гида. Ваши пути скрыты.', 'Compare routes and set the guide’s share. Only you see these routes.') :
    privateRoute ? t('Этот путь видите только вы. Часы идут.','Only you see this route. The clock keeps running.') :
    driver ? phase === 'bid' ? t('Наметьте 3 шага мимо своих окон. Когда откроются будки, путь увидят все.', 'Plan 3 steps past your hotels. Everyone sees the route when booths open.') :
    path.length === 3 ? t('Проверьте доход и нажмите «Вести». Путь ещё можно изменить.', 'Check your earnings, then press Walk. You can still change the route.') :
    t('Наметьте 3 шага. Под окнами отеля каждый этаж приносит 2 монеты. На крыше — 0.', 'Pick 3 steps. Pass a hotel for 2 coins per floor. Step on its roof and it earns 0.') :
    bid ? v.offer ? who + ' +' + tip + t(', вам +', ', you +') + (5-tip) + t(', если Плюш зайдёт.', ' if Plush stops by.') :
    t(`Гид — ${who}. Выберите клетку на пути Плюша и долю гида из 5 монет.`, `Guide: ${who}. Pick a square Plush might visit and offer a share of 5 coins.`) :
    ping ? t('Нажмите на клетку и позовите гида. Метку можно поставить один раз.', 'Pick a square and call the guide. You get one marker.') :
    phase === 'bid' ? t('Ждём остальных. Пока можно сравнить два пути.', 'Waiting for the others. You can compare two routes.') :
    t('Гид видит вашу метку и выбирает путь.', 'The guide can see your marker and is choosing a route.')
  return <>
    <div className="mv-instruction">
      <h2>{title}</h2>
      <p role="status" className={invalid || desk.note ? 'mv-error' : ''}>{invalid ?? (desk.note ? noteText(t,desk.note) : caption)}</p>
    </div>
    {phase === 'route' && offers.length > 0 && !privateRoute && <div className="mv-deals-short">
      <small>{t('Гид / владелец', 'Guide / owner')}</small>
      {offers.map((b) => <span key={b.owner} style={tone(b.owner)} title={names[b.owner]}>
        <Badge i={b.owner}/>{coordinate(b.tile)} <b>{b.tip}/{5-b.tip}</b>
      </span>)}
    </div>}
    {phase === 'route' && v.pings.some((tile) => tile !== null) && <div className="mv-pings" aria-live="polite">
      {v.pings.map((tile,i) => tile !== null && <span key={i} style={tone(i)}>
        <Badge i={i}/><b>{names[i]}</b> → {coordinate(tile)}
      </span>)}
    </div>}
    {reach && v.offer && <p className="mv-reach">{t('Через ','Through ')}{coordinate(v.offer.tile)} · {reach.through}{t(' из ',' of ')}{reach.count}{t(' путей',' routes')}</p>}
    {drawing && desk.kept && <button className="mv-keep" disabled={busy} onClick={() => choose({kind:'use'})} data-do="swap">
      <span>{t('Вернуть','Restore')}<kbd>R</kbd></span>
      <b>{total(forecast(city,desk.kept,offers).net)}</b>
      <small>{itinerary(desk.kept)}</small>
    </button>}
    {imagine && <button className="mv-text mv-nudge" data-do="future" onClick={imagine}>
      {night ? t('Проверить вид','Test the view') : t('Следующий ход','Next walk')}<kbd>N</kbd>
    </button>}
    {drawing && !privateRoute && path.length < 3 &&
      <div className="mv-default"><small>{t('Если время выйдет', 'If time runs out')}</small><b>{itinerary(ways.preview)}</b></div>}
    {drawing && path.length === 3 && <p className="mv-pass">{handoff(city,path,offers,names,t)}</p>}
    {!drawing && !night && v.path.length > 0 && <p className="mv-default">{itinerary(v.path)}</p>}
    <button className="mv-fair" onClick={calendar}>
      <strong>★ {coordinate(fair)}</strong>
      <span>{night ? t('Утром','Morning') : t('Фестиваль','Festival')} +3</span>
      {!night && future !== undefined && <small>{t('Завтра ','Tomorrow ')}{coordinate(future)}</small>}
    </button>
    {report && report.kind !== 'pass' && <p className="mv-pass">{t('За ночь','Last night')} · {work(report,t)}</p>}
    {bid && <button className="mv-text" data-do="study" onClick={() => choose({kind:'study'})}>{desk.savedPath ? t('К черновику','My sketch') : t('Проверить путь', 'Test a route')}<kbd>P</kbd></button>}
  </>
}
