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
    page === 'fold' ? step === 0 ? t('Вы гид', 'You’re the guide') : t('Шаг на крышу', 'On the roof') :
    isBid ? t('Ваша фотобудка', 'Your photo booth') : compare ? t('Выберите путь', 'Choose a route') : t('Сколько получит Лера?', 'What will Lera earn?')
  const explanation = t(`Плюш смял отель на ${room}. За вид Лера получит 0. Будка платит отдельно.`, `Plush flattened ${room}. Lera earns 0 for the view. The booth pays separately.`)
  function explainScore() {
    if (path[0] !== rotate(tariff(page).tile,angle))
      return t(`Первым шагом нужно было попасть на будку ${target}.`, `Your first step needed to land on booth ${target}.`)
    if (page === 'past' && squashed)
      return t(`На крыше ${room} пропали 4 монеты за вид. В следующий раз обойдите отель.`, `Stepping on ${room} cost Lera 4 coins. Go around the hotel next time.`)
    if (page === 'hit' && path[1] !== city.hotels[1].tile)
      return t(`Сразу после будки нужно было шагнуть на крышу ${room}.`, `The step after the booth had to land on roof ${room}.`)
    const booth = show.items.find((a) => a.source === 'booth' && a.owner === 1)?.amount ?? 0
    const viewCoins = show.net[1] - booth
    return squashed ?
      t(`За будку +${booth}. Плюш смял отель, за вид 0.`, `The booth earns ${booth}. Plush flattened the hotel, so the view earns 0.`) :
      t(`За будку +${booth}, за два этажа +${viewCoins}. Итого ${show.net[1]}.`, `Booth +${booth}, two floors +${viewCoins}. Total ${show.net[1]}.`)
  }
  const caption = paid && exam ? explainScore() : film ? squashed ? explanation :
      paid ? t('За вид платят один раз за прогулку, даже если Плюш прошёл рядом дважды.', 'A hotel earns once per walk, even if Plush passes it twice.') :
      t('Смотрите, как меняется доход после каждого шага.', 'Watch the earnings change with each step.') :
    page === 'fold' ? [
      t('Нажмите D3 или →. Плюш пройдёт под окнами Леры. Каждый этаж принесёт ей 2 монеты.', 'Tap D3 or press → to pass Lera’s hotel. Each floor earns her 2 coins.'),
      t('Два этажа принесли бы 4 монеты. Теперь шагните на крышу Леры на D2.', 'Two floors would earn 4 coins. Now step on Lera’s roof at D2.'),
      t('За отель теперь 0. Будка на D3 всё ещё платит. Сделайте последний шаг на C2.', 'The hotel now earns 0. The booth at D3 still pays. Finish on C2.'),
      t('Нажмите «Вести». Посмотрите, что станет с отелем на втором шаге.', 'Press Walk. Watch the hotel on the second step.'),
    ][step] : isBid ?
    t(`Вы за Леру. Нажмите ${target}, дайте гиду ${tariff(page).tip} из 5 монет и нажмите «Поставить».`, `Play as Lera. Tap ${target}, offer the guide ${tariff(page).tip} of the 5 coins and press Place.`) :
    compare ? t('Нажмите на оба пути по очереди. Слева Саша, справа Лера.', 'Try both routes. Sasha’s total is on the left, Lera’s on the right.') :
    page === 'past' ? t(`Начните с будки ${target}. Обойдите крышу ${room}. После 3 шагов выберите доход Леры и нажмите «Вести».`, `Start at booth ${target}. Avoid roof ${room}. After 3 steps, pick Lera’s total and press Walk.`) :
    t(`Шагните на будку ${target}, затем на крышу ${room}. После 3-го шага выберите доход Леры и нажмите «Вести».`, `Step on booth ${target}, then roof ${room}. Take one more step, pick Lera’s total and press Walk.`)
  const alert = state.error ? isBid ? t(`Проверьте клетку ${target} и долю гида (${tariff(page).tip}).`, `Check the square (${target}) and the guide’s share (${tariff(page).tip}).`) :
    compare ? t('Нажмите по очереди на обе кнопки с путями.', 'Tap both route buttons, one at a time.') : exam ?
    t('Сделайте 3 шага и выберите сумму для Леры.', 'Pick 3 steps and choose Lera’s total.') :
    t('Нажмите ', 'Tap ') + coordinate(shortcut[step] ?? shortcut[2]) + '.' : ''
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
      <small>{t('Урок','Lesson')} {chapters.indexOf(page)+1}/7 {online && t('· Время в комнате идёт', '· Room timer running')}</small>
      <h2>{headline}</h2><p>{caption}</p>
      {alert && <p className="mv-error" role="alert">{alert}</p>}
      {paid && exam && <p>{t('Ваш прогноз','You predicted')} · {state.guess}<br/>{t('Лера получила','Lera earned')} · {show.net[1]}</p>}
      {paid && page === 'fold' && <p>{t('К следующей прогулке отель расправится.', 'The hotel springs back before the next walk.')}</p>}
      {!film && compare && <>
        <p>{page === 'views' ? t('На втором пути Плюш смял отель D2. Лера теряет 4 монеты.', 'On route two, Plush flattens D2. Lera loses 4 coins.') :
          t('Второй путь в обход будки, через крышу D2. Лере 0.', 'On route two, Plush misses the booth and flattens D2. Lera gets 0.')}</p>
        <button className="mv-text" data-do="both" onClick={() => see(true)}>{t('Сравнить доход', 'Compare earnings')}</button>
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
