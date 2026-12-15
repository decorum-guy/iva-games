import { useEffect, useState } from 'react'
import { branches, coordinate, rotate } from '../core/board'
import { act, view, windows } from '../core/play'
import { promenade, shortcut } from '../core/postcard'
import { acceptBooth, chapters, comparing, grade, placing, school, tariff, test, twoBills, type Chapter } from '../core/lesson'
import { Bill, Header } from './Hud'
import { Split } from './Actions'
import { Map } from './Map'
import { Compare, itinerary, total } from './Journal'
import { Popup, Sound, type Options } from './preferences'
import { type Desk, type Gesture, asKey, edit, context } from './choices'
import { useFilm, playback } from './clock'
import { usePhaseInput } from './usePhaseInput'
import { gameKey } from './input'
import { receipt } from './receipt'

export function Lesson({ options,active,online,leave }:{
  options: Options; active: boolean; online: boolean; leave: () => void
}) {
  const { t,ru,reduced,band } = options
  const names = [t('Саша','Sasha'),t('Лера','Lera')]
  function begin(page: Chapter,angle = 0) {
    return {
      page,angle,m:school(names,page,angle),desk:{ tip:1 } as Desk,seen:0,
      guess:undefined as number | undefined,passed:false,lookout:false,
      film:undefined as ReturnType<typeof playback> | undefined, error:false,
    }
  }
  const [book] = useState(() => ({ round:begin('fold') }))
  const [, render] = useState(0)
  const [both, see] = useState(false)
  const state = book.round
  const { m,page,angle,film,desk } = state
  const time = useFilm(band,film)
  const paid = time >= windows.show
  const running = !!film && !paid
  const guard = usePhaseInput(page + '/' + (film?.token ?? '') + '/' + running)
  const isBid = placing(page), compare = comparing(page), exam = test(page)
  const me = isBid ? 1 : 0
  const v = view(m,me,0)
  const { city } = v
  const { offers,path,tip,targets } = context(v,desk)
  const w = { city,offers,path,names,t,time }
  const room = coordinate(city.hotels[1].tile)
  const target = coordinate(rotate(tariff(page).tile,angle))
  const bills = twoBills(m)
  const step = path.length
  const ready = path.length === 3 && (!exam || state.guess !== undefined)
  const show = receipt(city,path,offers,time)
  const squashed = show.items.some((a) => a.reason === 'fold' && a.owner === 1)
  const refresh = (error = false) => {
    state.error = error
    render((n) => n+1)
    if (!state.film) band.play(error ? 'cancel' : 'hover')
  }
  const start = (p: Chapter, rotation = 0) => {
    book.round = begin(p,rotation)
    see(false)
    render((n) => n+1)
  }
  const reset = () => start(page,exam ? angle%3+1 : 0)
  const next = () => {
    if (running) return
    if (exam && !state.passed) return reset()
    switch (page) {
      case 'fold': if (paid) start('first'); break
      case 'views': if (state.seen === 3) start('second'); break
      case 'corner': if (state.seen === 3) start('past',1); break
      case 'past': if (paid) start('hit',angle%3+1); break
      case 'hit': if (paid) leave(); break
    }
  }
  function choose(action: Gesture) {
    const r = book.round
    if (r !== state || r.film || both) return
    if (action.kind === 'commit') {
      if (isBid) {
        if (!acceptBooth(m,page)) { refresh(true); return }
        r.page = page === 'first' ? 'views' : 'corner'
        r.desk = {}
        refresh()
        return
      }
      if (compare && r.seen !== 3 || m.draft.length !== 3 || exam && r.guess === undefined) { refresh(true); return }
      r.passed = exam && grade(m,page,r.angle,r.guess)
      if (!act(m,0,{kind:'route',value:m.draft,lock:true},0)) { refresh(true); return }
      r.film = playback(m.trips[0])
      refresh()
      return
    }
    const current = view(m,me,0)
    if (compare) {
      if (action.kind !== 'tip' || action.tip > 2) return
      const value = action.tip === 1 ? promenade : shortcut
      if (act(m,0,{kind:'route',value,lock:false},0)) r.seen |= action.tip
      refresh()
      return
    }
    if (exam && action.kind === 'tip') {
      if (m.draft.length !== 3) return
      r.guess = [0,3,4,7][action.tip-1]
      refresh()
      return
    }
    if (isBid && !['tile','arrow','tip','back'].includes(action.kind)) return
    if (!isBid && !['tile','drag','arrow','back'].includes(action.kind)) return
    const event = edit(current,r.desk,action)
    if (!event) return
    const move = event.move
    if (move?.kind === 'route' && page === 'fold' && !move.value.every((t,i) => t === shortcut[i])) {
      if (action.kind !== 'drag') refresh(true)
      return
    }
    if (move && !act(m,me,move,0)) return
    r.desk = event.desk
    r.guess = undefined
    refresh(!!event.desk.note)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (running || both || e.repeat || !gameKey(e)) return
      if (e.key === 'Escape') { e.preventDefault(); leave(); return }
      if (e.code === 'KeyV') { state.lookout = !state.lookout; refresh(); return }
      if (e.key.startsWith('Arrow') && e.target instanceof HTMLElement) e.target.blur()
      const action = asKey(e)
      if (!action) return
      e.preventDefault()
      if (paid) {
        if (action.kind === 'commit') next()
        return
      }
      choose(action)
    }
    window.addEventListener('keydown',key)
    return () => window.removeEventListener('keydown',key)
  })
  const headline = paid && exam ? state.passed ? t('Точный расчёт','Right on the money') : t('Ещё попытка','Try again') :
    squashed ? room + t(' под лапой',' squashed') :
    film ? t('Плюш идёт','Here comes Plush') :
    page === 'fold' ? step === 0 ? t('Рядом с отелем','Walk right by') : t('А если наступить?','What if you step on it?') :
    isBid ? t('Вы за Леру','Play as Lera') : compare ? t('Вы за Сашу','Play as Sasha') : t('Ваш расчёт','Your call')
  const explanation = t('Плюш наступил на отель Леры на ' + room + '. Отель теряет весь доход за прогулку, даже вид с первого шага. Будка платит отдельно.',
    'Plush stepped on Lera’s hotel at ' + room + '. It loses all room income, even from the first step. The booth pays separately.')
  const caption = film ? squashed ? explanation :
      paid ? t('За вид Лера получает 4 за весь путь, даже если Плюш был рядом не один раз.', 'Lera gets 4 for the view, even if Plush walks by more than once.') :
      t('Отель цел. Пока это прогноз, деньги ещё у города.', 'The hotel is standing. These are forecasts. The city still has the money.') :
    page === 'fold' ? [
      t('Проведи Плюша рядом с полосатым отелем. Наступишь — за него не заплатят. Нажми D3 или →.',
        'Walk Plush past the striped hotel. Step on it and it earns nothing. Tap D3 or press →.'),
      t('Пока за вид у Леры 4. Попробуем ошибку без потерь. Вторым шагом зайди на её крышу D2.',
        'Lera stands to earn 4 for the view. Try a safe mistake. Step onto her roof at D2 next.'),
      t('За отель на D2 теперь 0. Будка на D3 всё ещё платит. Заверши путь на C2.',
        'D2 now earns 0. The booth on D3 still pays. End at C2.'),
      t('На D2 два этажа Леры. Если наступить, пропадут все 4 за вид. Подтверди и посмотри на фасад.',
        'Lera has two floors at D2. Stepping on them cancels all 4 for the view. Confirm and watch the facade.'),
    ][step] : isBid ?
    t('Поставь будку на ' + target + '. Обещай Саше ' + tariff(page).tip + ' из пяти. Остальное твоё, если он зайдёт.',
      'Place a booth at ' + target + '. Offer Sasha ' + tariff(page).tip + ' out of five. Keep the rest if he visits.') :
    compare ? t('Выбери оба пути по очереди. У Леры два этажа на D2, у Саши один на E3.',
      'Select each route in turn. Lera has two floors at D2, Sasha has one at E3.') :
    page === 'past' ? t('Начни с будки. Сохрани вид для двух этажей Леры. Затем укажи, сколько всего она получит.',
      'Visit the booth first. Keep both of Lera’s floors earning. Then predict her total.') :
    t('Первый шаг на будку. Второй на отель Леры. Сколько ей заплатят за прогулку?',
      'First step on the booth. Second on Lera’s hotel. How much does she earn this walk?')
  const alert = state.error ? isBid ? t('Проверь адрес и долю гида.','Check both the address and the guide’s share.') :
    compare ? t('Сначала примерь оба пути.','Try both routes first.') : exam ?
    t('Нужны три шага и твой прогноз.','Pick three steps and your prediction.') :
    t('Сейчас нужен шаг на ','Choose ') + coordinate(shortcut[step] ?? shortcut[2]) + '.' : ''
  const leaveLabel = active ? t('К партии','To game') : t('В меню','Menu')
  const destination = exam && !state.passed ? t('Новая задача','New position') :
    page === 'hit' ? leaveLabel : t('Дальше','Next')
  const undo = <button className="mv-light mv-undo" aria-label={t('Отменить','Undo')}
    disabled={isBid ? !v.offer : !step} onClick={() => choose({kind:'back'})}>↶</button>
  const go = <button className="mv-primary" data-do="confirm" onClick={() => choose({kind:'commit'})}
    disabled={isBid ? !v.offer : !ready || compare && state.seen !== 3}>
    {isBid ? t('Поставить','Place') : compare ? t('Посмотреть','Watch') : t('Вести','Walk')}<kbd>↵</kbd></button>
  const routes = compare && <>
    {bills.map((b,i) => <button key={i} data-example={i+1} className="mv-choice"
      aria-pressed={path.join() === b.path.join()} onClick={() => choose({kind:'tip',tip:i+1})}>
      <small>{itinerary(b.path)}</small><b>{total(b.net)}</b></button>)}
  </>
  return <main {...guard} className="mv mv-play mv-school" data-page={page} data-stage={film ? 'show' : v.phase}
    data-time={Math.floor(time)} data-pass={paid && state.passed} lang={options.lang}>
    <Map city={city} path={path} offers={offers} time={time} reduced={reduced} ru={ru} names={names} lens="island"
      lookout={state.lookout && !film} targets={compare ? [] : exam ? branches(city.trail,path).next : targets}
      tags={exam ? [] : [{ tile:8,owner:1,text:'D2' }]} focus={desk.cursor}
      onTile={(tile) => choose({kind:'tile',tile})} onStroke={isBid || compare ? undefined : (tile) => choose({kind:'drag',tile})}/>
    <Header {...w} me={me} controls={<>
      <Sound options={options}/>
      <button disabled={running} aria-pressed={state.lookout} aria-label={t('Просвет','Look through')} onClick={() => { state.lookout=!state.lookout; refresh() }}>◉</button>
      <button disabled={running} className="mv-leave" data-do="leave" onClick={leave}>{leaveLabel}</button>
    </>}/>
    <article className="mv-task mv-help">
      <small>{t('Урок','Lesson')} {chapters.indexOf(page)+1}/7 {online && t('· В комнате идут часы','· Room clock running')}</small>
      <h2>{headline}</h2><p>{caption}</p>
      {alert && <p className="mv-error" role="alert">{alert}</p>}
      {paid && exam && <p>{t('Ваш прогноз','You predicted')} · {state.guess}<br/>{t('Лера получила','Lera earned')} · {show.net[1]}</p>}
      {paid && page === 'fold' && <p>{t('Отель снова цел. Этажи сохранились.','The hotel springs back with both floors.')}</p>}
      {!film && compare && <>
        <p>{page === 'views' ? t('Будка платит на обеих дорогах. Если наступить на D2 вторым шагом, Лера потеряет все 4 за вид.',
          'Both routes visit the booth. Stepping on D2 next costs Lera all 4 from the hotel.') :
          t('На второй дороге Саша пропускает будку и наступает на D2. Все деньги Леры за этот путь пропадают.',
          'On the second path Sasha misses the booth and steps on D2. Lera earns nothing this walk.')}</p>
        <button className="mv-text" data-do="both" onClick={() => see(true)}>{t('Обе ведомости','Both receipts')}</button>
      </>}
    </article>
    {(!exam || film) && <>
      <Bill {...w}/>
      <div className="mv-pocket"><span>{paid ? t('Выплачено','Paid') : t('Прогноз','Forecast')}</span> {total(show.net)}</div>
    </>}
    <div className="mv-dock">
      {running ? <><b>{headline}</b><span className="mv-meter" style={{width:time/windows.show*100+'%'}}/></> :
        paid ? <>
          <button className="mv-light" data-do="repeat" onClick={reset}>{t('Повторить','Repeat')}</button>
          <button className="mv-primary" data-do="next" onClick={next}>{destination}</button>
        </> : compare ? <>
          {routes}
          {go}
          <button className="mv-text" data-do="next" disabled={state.seen !== 3} onClick={next}>{t('Дальше','Next')}</button>
        </> : isBid ? <>
          <Split t={t} tip={tip} set={(tip) => choose({kind:'tip',tip})}/>
          {undo}{go}
        </> : <>
          <b className="mv-path">{step ? itinerary(path) : t('Три шага','Three steps')}</b>
          {undo}
          {exam && step === 3 && <div className="mv-split">
            <span>{t('Лере','Lera')}</span>
            {[0,3,4,7].map((n,i) => <button key={i} aria-pressed={state.guess === n} data-guess={n}
              onClick={() => choose({kind:'tip',tip:i+1})}>{n}</button>)}
          </div>}
          {go}
        </>}
    </div>
    {both && <Popup t={t} title={t('Две дороги','Two routes')} onClose={() => see(false)} wide>
      <Compare {...w} path={shortcut} kept={promenade}/>
    </Popup>}
  </main>
}
