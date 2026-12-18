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
  if (a.reason === 'far') return t('Плюш прошёл далеко', 'Too far away')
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
    {offers.length > 0 && <p>{t('За каждую будку на пути Плюша город платит 5 монет. Их делят гид и владелец будки. Даже если Плюш смял отель, будка работает.', 'Each booth Plush visits earns 5 coins, split between its owner and the guide. The booth still pays if Plush flattens the hotel.')}</p>}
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
    <p>{t('Утром Плюш стартует у фонтана C3. Между прогулками он остаётся на месте. Обходите последние пять следов.', 'Plush starts each day at the fountain on C3. The next guide takes over where he stopped. Avoid his last five footprints.')}</p>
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
    <p>{t('Если двое выберут один двор, его получит тот, кто выше в очереди. Каждую ночь первый уходит в конец.', 'If two players want the same plot, the one higher on the list gets it. The first player moves to the back each night.')}</p>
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
    <p>{t('Слева доход владельца будки, справа — доля гида.', 'The left number shows what the booth owner kept. The right shows what the guide earned.')}</p>
  </section>
}

export function Journal({ v,names,t,replay }: Book & { replay?: (i: number) => void }) {
  return <>
    <Deals v={v} names={names} t={t}/>
    <h3>{t('Прогулки','Walks')}</h3>
    {!v.history.length && <p>{t('Здесь появятся итоги первой прогулки.', 'Your first walk will appear here.')}</p>}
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
            {s.folded.map((a,j) => <p key={j}>{names[a.owner]} · {coordinate(a.tile)} · {t('Плюш наступил на отель', 'Squashed hotel')} · 0</p>)}
            {s.deals.map((a) => <p key={a.owner}>{coordinate(a.tile)} · {names[a.owner]} +{5-a.tip} · {names[s.guide]} +{a.tip}</p>)}
          </>}
        </details>
      </div>
    })}
  </>
}

export function Rules({ t }: { t: Translate }) {
  return <section className="mv-rules">
    <p>{t('Заработайте больше всех за 6 дней. Каждый день Плюш гуляет 4 раза, и каждый раз его ведёт новый гид. При равном счёте лидеры побеждают вместе.', 'Earn the most coins in 6 days. Plush takes 4 walks a day. Take turns guiding him. Tied leaders share the win.')}</p>
    <h3>{t('Как позвать гида', 'How to attract the guide')}</h3>
    <p>{t('Пока гид выбирает путь, остальные тайно ставят по фотобудке. Если Плюш зайдёт на её клетку, город даст 5 монет. Предложите гиду от 1 до 4. Остаток ваш. В одном дворе могут стоять отель и несколько будок.', 'While the guide plans a route, everyone else can secretly place a photo booth. Each visit pays 5 coins. Offer the guide 1 to 4 and keep the rest. Several booths can share a square with a hotel.')}</p>
    <p>{t('До подтверждения можно сравнить два пути и поменять долю гида. Чтобы переставить будку, нажмите «К будке». Оба пути сохранятся до конца прогулки.', 'Before you confirm, compare two routes and adjust the guide’s share. Select “To booth” to move it. Both routes stay available until the walk ends.')}</p>
    <h3>{t('Три шага','Three steps')}</h3>
    <p>{t('Выберите три соседние клетки по очереди. По диагонали ходить нельзя. Плюш оставляет пять следов, включая тот, где стоит. На них наступать нельзя. Если путь заблокирован, старые следы исчезнут по одному, пока не откроется путь из трёх шагов.', 'Pick three steps, one square at a time. No diagonals. The last five footprints, including the square under Plush, are off limits. If every route is blocked, the oldest prints fade one by one until a three-step route opens.')}</p>
    <p>{t('Если Плюш шагнул на клетку рядом с отелем, гости платят по 2 монеты за этаж. Через угол его не видно. Отель получает плату один раз за прогулку. Если Плюш наступит на крышу, отель потеряет весь доход за эту прогулку. Будка всё равно сработает. За визит на фестиваль гид получает ещё 3 монеты.', 'Guests pay 2 coins per floor when Plush steps onto a square beside their hotel. Diagonals don’t count. Each hotel earns once per walk. A step on the roof wipes out that hotel’s earnings for the whole walk. Booths still pay. The festival gives the guide 3 extra coins.')}</p>
    <h3>{t('Один заказ на ночь','One order per night')}</h3>
    <p>{t('Добавьте этаж или перенесите отель на пустую клетку. У фонтана C3 строить нельзя. Если на участок претендуют несколько игроков, решает очередь. На этот случай выберите запасной участок, а если и его займут, укажите, где добавить этаж. Освободившиеся участки можно занять со следующей ночи.', 'Add a floor or move a hotel to an empty square. The fountain at C3 is off limits. If players choose the same plot, the building order decides who gets it. Pick a backup plot and a hotel to upgrade if both plots are taken. Vacated plots open up next night.')}</p>
    <h3>{t('Клавиши и время','Keys and time')}</h3>
    <p>{t('Стрелки выбирают клетку или шаг, Enter подтверждает выбор, Backspace отменяет. Клавиши 1–4 задают долю гида. P открывает черновик, C запоминает путь, R возвращает его. F показывает второй этаж. N позволяет проверить следующую прогулку или вид после стройки. Tab переводит фокус, Esc закрывает окно.', 'Use the arrows to pick a square or a step. Enter confirms and Backspace undoes. Set the guide’s share with 1–4. P opens your sketch, C saves a route and R brings it back. F previews a floor. N previews the next walk or the view after building. Tab moves between buttons. Esc closes the window.')}</p>
    <p>{t('Если время выйдет, в силе останется последний допустимый выбор. Без него вы пропустите установку будки или стройку. Плюш сам закончит короткий путь по подсказке на карте, выбирая клетки сверху вниз и слева направо. При обрыве связи вас временно заменит бот.', 'When time runs out, your last valid choice stands. If you made none, you skip the booth or building phase. Plush finishes a partial route as shown, picking open squares from top to bottom and left to right. A bot takes over if you disconnect.')}</p>
  </section>
}
