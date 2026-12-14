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
    case 'neighbour': return t('Соседний квартал, без диагонали.','Share an edge. No diagonals.')
    case 'trace': return t('Там след или тупик. Не хватит трёх шагов.','Footprint or dead end. Pick a way with three steps.')
    case 'reach': return t('Плюш не попадёт сюда за три шага.','Plush cannot get there in three steps.')
    case 'hotel': return t('Нужен ваш отель в один этаж.','Pick your own one-storey hotel.')
    case 'own': return t('Сначала выберите свой отель.','Pick one of your hotels first.')
    case 'plot': return t('Нужен пустой участок за пределами фонтана.','Pick an empty plot away from the fountain.')
    case 'full': return t('Уже три шага. Отмените шаг или ведите.','Three steps already. Undo or go.')
    case 'spare': return t('Для резерва нужен другой пустой участок.','Pick a different empty plot as backup.')
    case 'select': return t('Выберите квартал с отметками по углам.','Choose a block with marked corners.')
    case 'three': return t('Нарисуйте все три шага.','Choose all three steps.')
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
  const study = <button className="mv-light" data-do="study" onClick={c('study')}>{t('Примерить путь','Try a path')}</button>
  const building = !!v.order
  if (busy) return <h3 role="status">{t('Отправляем…','Sending…')}</h3>
  if (drawing) return <>
    {privateRoute && phase === 'bid' && active && v.offer &&
      <Split t={t} tip={tip} set={(tip) => choose({kind:'tip',tip})}/>}
    <Leash t={t} path={path} undo={c('back')} save={desk.kept ? details : c('compare')} commit={c('commit')}
      blocked={phase === 'bid' && driver} returning={privateRoute}
      confirmLabel={privateRoute ? phase === 'bid' && active ? t('К будке','To booth') : t('К гиду','To guide') :
        phase === 'bid' ? t('До раскрытия','Before reveal') : undefined}/>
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
    <b>{t('Метка для гида','Guide ping')}</b>
    {primary(desk.cursor === undefined ? t('Отметить','Ping') : t('Зову на ','Come to ') + coordinate(desk.cursor), !targets.includes(desk.cursor ?? -1))}
    {study}
  </>
  return <>
    <b>{night ? t('Заказ закрыт','Order locked') : phase === 'bid' ? t('Будка готова','Offer locked') :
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
      <p>{t('Вырастет до двух этажей. За вид 4.','Upgrade to two floors. A view earns 4.')}</p>}
    {movable && <div className="mv-backup">
      <b>{t('Если займут','If taken')}</b>
      {active ? other('spare',t('Запасной участок','Alternate plot') + (order.spare !== undefined ? ' ' + coordinate(order.spare) : '')) :
        order.spare !== undefined && <p>{coordinate(order.spare)}</p>}
      {active && city.hotels.some((h) => h.owner === v.me && h.floors === 1) ?
        other('fallback',t('Резервный этаж','Fallback floor') + (floor ? ' ' + coordinate(floor.tile) : '')) :
        floor && <p>{t('Этаж на ','Floor at ') + coordinate(floor.tile)}</p>}
    </div>}
    <section>
      <h4>{t('Право выбора','Priority')}</h4>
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
    desk.reserve ? t('Этаж в запасе','Fallback floor') :
    !selected ? t('Выберите отель','Pick a hotel') :
    response ? t('Проверим заказ','Review order') : t('Этаж или переезд?','Build or move?') :
    privateRoute && v.offer ? t('Будка ','Booth ') + coordinate(v.offer.tile) + t(' · черновик',' · sketch') :
    privateRoute ? t('Ваш черновик','Private route') :
    driver ? phase === 'bid' ? t('Примерьте путь','Try a route') : t('Вы ведёте','Your leash') :
    bid ? t('Зовите к будке','Lure the guide') : phase === 'bid' ? t('Будка закрыта','Offer sealed') :
    t('Гид · ','Guide · ') + who
  const invalid = offTarget && v.offer ? t('Сюда не дойти. По таймеру останется ', 'Out of reach. At timeout the booth stays on ') + coordinate(v.offer.tile) + '.' :
    offTarget ? noteText(t,'reach') : undefined
  const caption = night ?
    !active ? t('Пока остальные выбирают, посмотрите очередь на завтра.','Check tomorrow’s guides while the others choose.') :
    desk.reserve === 'spare' ? t('Выберите ещё один пустой участок.','Pick another empty plot.') :
    desk.reserve ? t('Коснитесь своего одноэтажного отеля. Если переезд сорвётся, он вырастет.','Pick a one-storey hotel. If the move falls through, it gets a floor.') :
    !selected ? t('Один заказ. Нажмите на свой дом или выберите его стрелками и Enter.','One order. Tap your hotel or use the arrows and Enter.') :
    response && order ? order.kind === 'move' ?
      coordinate(selected.tile) + ' → ' + coordinate(order.to) + (selected.floors === 2 ? t(' · оба этажа', ' · both floors') : '') :
      t('Второй этаж на ', 'Second floor at ') + coordinate(selected.tile) :
    selected.floors === 2 ? t('Коснитесь пустого участка. Оба этажа переедут.','Pick an empty plot. Both floors will move.') :
    t('Этаж удвоит доход. Для переезда выберите пустой участок.','A floor doubles the room income. Pick an empty plot to move.') :
    privateRoute && phase === 'bid' && active && v.offer ?
      t('Меняйте долю гида. Пути видите только вы.','Change the guide’s share. Only you see the routes.') :
    privateRoute ? t('Этот путь видите только вы. Часы идут.','Only you see this route. The clock keeps running.') :
    driver ? phase === 'bid' ? t('Пока будки скрыты, этот путь видите только вы.','Your sketch stays private until the booths open.') :
    path.length === 3 ? t('Путь виден всем. Можно изменить его или вести.','Everyone sees the route. Adjust it or walk.') :
    t('Три шага по сторонам. Рядом с отелем платят. Под лапой — ноль.','Three steps along edges. Passing a hotel pays. Stepping on it cancels its income.') :
    bid ? v.offer ? who + ' +' + tip + t(', вам +', ', you +') + (5-tip) + t(', если зайдёт.',' if visited.') :
    t('Гид — ' + who + '. Выберите квартал и предложите часть из пяти.', 'Guide · ' + who + '. Pick a block and offer part of five.') :
    ping ? t('Выберите поворот и поставьте одну метку.','Choose a turn and send a single ping.') :
    phase === 'bid' ? t('Другие ещё выбирают. Можно примерить два пути.','Others are still choosing. Try comparing two routes.') :
    t('Метка отправлена. Смотрите за поводком.','Ping sent. Watch the leash.')
  return <>
    <div className="mv-instruction">
      <h2>{title}</h2>
      <p role="status" className={invalid || desk.note ? 'mv-error' : ''}>{invalid ?? (desk.note ? noteText(t,desk.note) : caption)}</p>
    </div>
    {phase === 'route' && offers.length > 0 && !privateRoute && <div className="mv-deals-short">
      <small>{t('Гид / будка','Guide / booth')}</small>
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
      <div className="mv-default"><small>{t('По таймеру','At timeout')}</small><b>{itinerary(ways.preview)}</b></div>}
    {drawing && path.length === 3 && <p className="mv-pass">{handoff(city,path,offers,names,t)}</p>}
    {!drawing && !night && v.path.length > 0 && <p className="mv-default">{itinerary(v.path)}</p>}
    <button className="mv-fair" onClick={calendar}>
      <strong>★ {coordinate(fair)}</strong>
      <span>{night ? t('Утром','Morning') : t('Фестиваль','Festival')} +3</span>
      {!night && future !== undefined && <small>{t('Завтра ','Tomorrow ')}{coordinate(future)}</small>}
    </button>
    {report && report.kind !== 'pass' && <p className="mv-pass">{t('За ночь','Last night')} · {work(report,t)}</p>}
    {bid && <button className="mv-text" data-do="study" onClick={() => choose({kind:'study'})}>{desk.savedPath ? t('К черновику','My sketch') : t('Примерить путь','Try a route')}<kbd>P</kbd></button>}
  </>
}
