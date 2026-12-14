import { branches, coordinate, includes } from '../core/board'
import { day, forecast, guide, head, settle, site, type Change, type City, type LedgerItem, type Offer } from '../core/city'
import { type View } from '../core/play'
import { Badge, tone, type Translate, type WalkProps } from './Hud'

export const itinerary = (p: number[]) => p.map(coordinate).join(' → ')
export const total = (a: number[]) => a.join(' : ')

export function source(a: LedgerItem, t: Translate, names: string[]) {
  if (a.source === 'tip') return t('От будки · ', 'Guide fee · ') + names[a.owner]
  if (a.source === 'booth') return t('Фотобудка','Photo booth')
  if (a.source === 'festival') return t('Фестиваль','Festival')
  if (a.reason === 'fold') return t('Отель под лапой','Squashed hotel')
  if (a.reason === 'far') return t('Нет вида с улицы','No street view')
  return a.floors === 2 ? t('Вид с двух этажей','Two floors with a view') : t('Вид из окон','Room view')
}

type Detail = Pick<WalkProps,'city'|'path'|'offers'|'names'|'t'>
export function FullBill({ city, path, offers, names, t }: Detail) {
  const { net,items } = forecast(city,path,offers)
  return <div className="mv-statement">
    <h3>{[coordinate(head(city)), ...path.map(coordinate)].join(' → ')}</h3>
    <p>{t('Гид','Guide')} · {names[guide(city)]}</p>
    {net.map((cash,i) =>
      <section key={i} style={tone(i)}>
        <h4><Badge i={i}/>{names[i]}<strong>+{cash}</strong></h4>
        {items.filter((a) => a.payee === i).map((a,j) =>
          <div className={'mv-line' + (!a.amount ? ' mv-zero' : '') + (a.reason === 'fold' ? ' mv-loss' : '')} key={j}>
            <span>{coordinate(a.tile)}</span>
            <span>{source(a,t,names)}{a.reason === 'miss' ? t(' · мимо',' · missed') : ''}
              {a.reason === 'fold' && <small>{t('Шаг ', 'Step ') + (a.step+1) + t('. Пропал весь доход от этого отеля за прогулку.', '. No room income from this hotel for the whole walk.')}</small>}</span>
            <b>{a.amount}</b>
          </div>)}
      </section>)}
    {offers.length > 0 && <p>{t('Каждая будка на пути делит пять городских монет. Отель во дворе может сложиться, будка всё равно платит.', 'Each booth on the path splits five city coins. A booth pays even if its hotel folds.')}</p>}
  </div>
}

export function handoff(city: City, path: number[], offers: Offer[], names: string[], t: Translate) {
  if (path.length !== 3 || city.turn === 23) return ''
  const { next } = settle(city,path,offers)
  const future = branches(next.trail,[])
  const start = coordinate(head(next))
  const fair = includes(future.targets,site(next))
  const who = names[guide(next)]
  return t((who === 'Вы' ? 'Вы начинаете с ' : who + ' начинает с ') + start + '. ' +
    (fair ? 'До фестиваля можно дойти.' : 'До фестиваля не дойти.'),
    (who === 'You' ? 'You start at ' : who + ' starts at ') + start + '. The festival is ' +
    (fair ? 'in reach.' : 'out of reach.'))
}

export function Compare({ kept, ...w }: Detail & { kept: number[] }) {
  return <div className="mv-compare">
    {[kept,w.path].map((p,i) => <section key={i}>
      <h3>{i === 0 ? w.t('Первый путь','First path') : w.t('Новый путь','New path')} · {total(forecast(w.city,p,w.offers).net)}</h3>
      <FullBill {...w} path={p}/>
      {p.length === 3 && <p>{handoff(w.city,p,w.offers,w.names,w.t)}</p>}
    </section>)}
  </div>
}

type Book = { v: View; names: string[]; t: Translate }

export function Calendar({v,names,t}: Book) {
  const { city } = v
  const d = day(city)
  return <>
    <p>{t('Первая прогулка каждого дня начинается у фонтана C3. До вечера сохраняются последние пять следов.',
      'Start each day at fountain C3. The last five footprints stay until nightfall.')}</p>
    <div className="mv-calendar">
      {Array.from({ length:6 },(_,i) => {
        const fair = city.festivals[i]
        return <div key={i} aria-current={i === d}>
          <div><b>{t('День ','Day ') + (i+1)}</b><small>★ {fair !== undefined ? coordinate(fair) : '···'}</small></div>
          {city.guides.slice(i*4,i*4+4).map((player,j) => <span key={j} style={tone(player)}
            aria-current={i*4+j === city.turn}><Badge i={player}/><b>{names[player]}</b></span>)}
        </div>
      })}
    </div>
    <h3>{t('Кто строит первым','Building priority')}</h3>
    <p>{city.priority.map((i) => names[i]).join(' › ')}</p>
    <p>{t('В одинаковом дворе приоритет у первого в очереди. Ночью очередь сдвинется на одно место.',
      'If two owners pick the same plot, the earlier one gets it. Priority rotates by one seat each night.')}</p>
    {v.people.map((p,i) => <div key={i} style={tone(i)} className="mv-person">
      <Badge i={i}/><b>{names[i]}</b>
      {p.bot ? t('Бот','Bot') : v.substitutes[i] ? t('Бот на подмене','Stand-in bot') : i === v.me ? t('Вы','You') : t('В игре','In play')}
    </div>)}
  </>
}

export function work(change: Change, t: Translate) {
  const { from, to } = change
  const plot = from === undefined ? '' : coordinate(from)
  const at = to === undefined ? '' : coordinate(to)
  switch (change.kind) {
    case 'move': return plot + ' → ' + at
    case 'floor': return plot + t(' · второй этаж',' · second floor')
    case 'spare': return plot + ' → ' + at + t(' · запасной участок',' · alternate plot')
    case 'fallback': return plot + t(' · вместо переезда этаж',' · floor instead of move')
    case 'blocked': return plot + t(' · участок занят, отель остался',' · destination taken, hotel stayed')
    case 'pass': return t('Без стройки','No changes')
  }
}

export function Deals({ v,names,t }: Book) {
  const pairs = names.flatMap((_a,i) => names.map((_b,j) => {
    const deals = v.history.filter((s) => s.guide === j).flatMap((s) => s.deals.filter((b) => b.owner === i))
    const tip = deals.reduce((sum,b) => sum + b.tip,0)
    return { i,j,count:deals.length,tip }
  })).filter((p) => p.count)
  if (!pairs.length) return <p>{t('Сделок пока нет.','No deals yet.')}</p>
  return <section className="mv-deals">
    <h3>{t('Кто платил гиду','Who tipped the guide')}</h3>
    {pairs.map(({i,j,count,tip}) => <div className="mv-pair" key={i+'-'+j}>
      <b style={tone(i)}>{names[i]} +{count*5-tip}</b><span>×{count} →</span><b style={tone(j)}>{names[j]} +{tip}</b>
    </div>)}
    <p>{t('Слева доход владельца будки, справа его доля гиду. Если двое богатеют на одном углу, попробуйте перехватить следующий шаг.',
      'The booth owner keeps the amount on the left. The guide gets the amount on the right. Try drawing the next step away from a popular corner.')}</p>
  </section>
}

export function Journal({ v,names,t,replay }: Book & { replay?: (i: number) => void }) {
  return <>
    <Deals v={v} names={names} t={t}/>
    <h3>{t('Прогулки','Walks')}</h3>
    {!v.history.length && <p>{t('Первая выплата ещё впереди.', 'The first payment is still to come.')}</p>}
    {[...v.history].reverse().map((s) => {
      const night = v.nights.find((n) => n.day*4 === s.turn+1)
      const trip = v.film[s.turn] ?? (v.last?.city.turn === s.turn ? v.last : undefined)
      return <div key={s.turn}>
        {night && <section className="mv-buildlog">
          <b>{t('Ночь ','Night ') + night.day}</b>
          {night.changes.map((c) => <p key={c.owner}><b>{names[c.owner]}</b> · {work(c,t)}</p>)}
        </section>}
        <details className="mv-entry">
          <summary>{s.turn+1} · {names[s.guide]} · {itinerary(s.path)} <b>{total(s.net)}</b></summary>
          {trip ? <>
            <FullBill city={trip.city} path={s.path} offers={trip.offers} names={names} t={t}/>
            {trip.covered.length > 0 && <p>{t('Подмена ботом','Stand-in bot')} · {trip.covered.map((i) => names[i]).join(', ')}</p>}
            {trip.timedOut.length > 0 && <p>{t('По таймеру','Time up')} · {trip.timedOut.map((i) => names[i]).join(', ')}</p>}
            {replay && <button className="mv-light" onClick={() => replay(s.turn)}>{t('Смотреть','Watch')}</button>}
          </> : <>
            {s.net.map((amount,i) => <p key={i}>{names[i]} +{amount}</p>)}
            {s.folded.map((a,j) => <p key={j}>{names[a.owner]} · {coordinate(a.tile)} · {t('За этот отель под лапой','Squashed hotel')} · 0</p>)}
            {s.deals.map((a) => <p key={a.owner}>{coordinate(a.tile)} · {names[a.owner]} +{5-a.tip} · {names[s.guide]} +{a.tip}</p>)}
          </>}
        </details>
      </div>
    })}
  </>
}

export function Rules({ t }: { t: Translate }) {
  return <section className="mv-rules">
    <p>{t('Постояльцы платят за вид на Плюша. Соберите больше монет за 6 дней по 4 прогулки. Равный лучший счёт делит победу.',
      'Guests pay to see Plush. Earn the most coins in six days of four walks. Tied leaders win together.')}</p>
    <h3>{t('Пока выбирают будки','Before the reveal')}</h3>
    <p>{t('Все, кроме гида, тайно выбирают квартал и обещают гиду от 1 до 4 из пяти монет. Если Плюш зайдёт, город заплатит обе доли. Можно встать вместе или во дворе отеля.',
      'Everyone except the guide secretly picks a block and offers the guide 1 to 4 of five coins. The city pays both shares if Plush visits. You can share a block or pick a hotel yard.')}</p>
    <p>{t('Пока будка открыта для правок, примерьте два пути и меняйте цену. Нажмите «К будке», чтобы перенести её. Оба пути сохранятся до конца прогулки.',
      'Before locking your booth, try two paths and adjust the price. Use “To booth” to move it. You can reopen both sketches until the walk ends.')}</p>
    <h3>{t('Три шага','Three steps')}</h3>
    <p>{t('Гид ведёт по сторонам кварталов. Нельзя наступать на пять последних следов, включая текущий. Каждый шаг сдвигает следы. В тупике самый старый стирается до первого полного пути.',
      'The guide walks along edges. Avoid the last five footprints including the current position. The trail shifts each step. A dead end clears the oldest prints until a full route is possible.')}</p>
    <p>{t('Только новые шаги приносят деньги. Отель по соседству через сторону получает 2 или 4 за два этажа один раз. Под лапой отель теряет весь доход за прогулку. Будка во дворе платит как обычно. Фестиваль приносит гиду ещё 3.',
      'Only new steps pay. Each hotel sharing an edge earns 2, or 4 for two floors, once. A direct hit cancels all its room income this walk. Its booth still pays. A festival gives the guide 3 extra.')}</p>
    <h3>{t('Один заказ на ночь','One order per night')}</h3>
    <p>{t('Добавьте второй этаж или перенесите отель на пустой участок, кроме C3. Укажите запасной участок и этаж на случай совпадения. Очередь открыта. Участки, которые освободятся этой ночью, доступны в следующую стройку.',
      'Add a second floor or move a hotel to a plot empty at dusk, except C3. Pick an alternate plot and a fallback floor in case of conflict. Plots vacated tonight are available next night.')}</p>
    <h3>{t('Клавиши и время','Keys and time')}</h3>
    <p>{t('Стрелки выбирают квартал и рисуют путь. 1–4 задают долю гида. Enter выбирает отмеченный участок или подтверждает готовый заказ. Backspace отменяет. F примеряет этаж. P открывает черновик, C откладывает путь для сравнения, R возвращает его. N позволяет провести следующую прогулку или проверить вид после стройки. Подойдут и кнопки. Tab обходит их, Esc закрывает окно.',
      'Arrows move between blocks or draw a route. 1–4 set the tip. Enter selects the highlighted plot or confirms a complete choice. Backspace undoes. F previews a floor. P opens a private path, C sets aside a route to compare, R restores it. N tests a follow-up walk or the view after construction. Tab visits buttons, Esc closes details.')}</p>
    <p>{t('Когда время выйдет, останется последний допустимый выбор. Без выбора вы пропустите будку или стройку. У гида недостающие шаги заполнит указанный путь по порядку строк и столбцов. В сети при потере связи место временно занимает бот.',
      'At timeout your latest valid choice stands. Without one you skip the booth or construction. An unfinished route follows the displayed continuation in row then column order. A bot covers for a disconnected player.')}</p>
  </section>
}
