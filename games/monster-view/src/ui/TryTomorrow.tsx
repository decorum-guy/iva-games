import { useEffect, useRef, useState, type ReactNode } from 'react'
import { branches, coordinate } from '../core/board'
import { guide, head, site } from '../core/city'
import { Map } from './Map'
import { Badge, tone } from './Hud'
import { itinerary } from './Journal'
import { direction, gameKey } from './input'
import { preview, type Study } from './futures'
import { Sound, type Options } from './preferences'

export function TryTomorrow({ study, names, options, timer, back }: {
  study: Study; names: string[]; options: Options; timer:ReactNode; back: () => void
}) {
  const { t, ru, band } = options
  const { models, night } = study
  const [index, select] = useState(0)
  const [original, before] = useState(false)
  const [lookout, look] = useState(false)
  const [path, draw] = useState<number[]>([])
  // A fast stroke can visit multiple blocks before the next React commit.
  const pen = useRef(path)
  const city = original ? study.current : models[index].city
  const g = guide(city)
  const { before:a, after:b, combined } = preview(study,index,path)
  function change(route: number[]) {
    pen.current = route
    draw(route)
    band.play('hover')
  }
  function mark(tile: number, stroke = false) {
    const route = pen.current
    if (branches(city.trail,route).next.includes(tile)) change([...route,tile])
    else if (!stroke && tile === head(city)) change([])
    else if (!stroke && route.includes(tile)) change(route.slice(0,route.indexOf(tile)))
    else if (!stroke) band.play('cancel')
  }
  const undo = () => { if (pen.current.length) change(pen.current.slice(0,-1)) }
  const choose = (k: number) => { before(k < 0); if (k >= 0) select(k) }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!gameKey(e) || document.querySelector('dialog[open]')) return
      if (e.key.startsWith('Arrow')) {
        if (e.target instanceof HTMLElement) e.target.blur()
        const tile = direction(pen.current.at(-1) ?? head(city), e.key)
        if (tile !== null) mark(tile)
      } else if (e.repeat) return
      else if (e.code === 'KeyV') look(!lookout)
      else if (e.code === 'KeyN' || e.key === 'Enter' || e.key === 'Escape') back()
      else if (e.key === 'Backspace') undo()
      else if (night && /^[1-4]$/.test(e.key) && Number(e.key) <= models.length + 1) choose(Number(e.key)-2)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown',key)
    return () => window.removeEventListener('keydown',key)
  })
  const title = night ? t('Первый вид утром','First view tomorrow') : t('После поворота','After the turn')
  const goBack = night ? t('К заказу','Back to order') : t('К пути','Back to route')
  const variant = models[index]
  const next = night && variant.at !== undefined ? (variant.extraFloor ? t('Этаж ', 'Up ') : '') + coordinate(variant.at)
    : t('Потом','Next')
  const current = night ? t('Сейчас','As is') : t('Путь','Route')
  return <main className="mv mv-play mv-study" data-stage="study" lang={options.lang}>
    <Map city={city} time={-1} path={path} offers={[]} targets={branches(city.trail,path).next}
      lens="island" reduced={options.reduced} names={names} lookout={lookout} ru={ru}
      onTile={tile => mark(tile)} onStroke={tile => mark(tile,true)}/>
    <div className="mv-study-top">
      <b>{t('Пробный путь', 'Test route')}</b>
      {timer}
      <div className="mv-tools">
        <Sound options={options}/>
        <button data-do="look" aria-pressed={lookout} onClick={() => look(!lookout)}
          aria-label={t('Просвет','Look through')}>V</button>
      </div>
    </div>
    <article className="mv-task mv-test">
      <h2>{title}</h2>
      <p><Badge i={g}/> {names[g]} · {coordinate(head(city))} · ★ {coordinate(site(city))}</p>
      <p>{night ? t('Выберите путь и сравните варианты стройки. Остальные отели стоят на месте. Будок пока нет.', 'Pick a route, then compare building plans. Other hotels stay put. There are no booths yet.') :
        t('Выберите 3 шага за следующего гида. Будущие будки и стройка пока не учтены.', 'Plan 3 steps as the next guide. This preview leaves out future booths and construction.')}</p>
      {night ? <div className="mv-variants">
        <button className="mv-light" data-variant="original" aria-pressed={original} onClick={() => choose(-1)}>{current}</button>
        {models.map(({branch,at,extraFloor},k) => <button className="mv-light" data-variant={branch} key={branch}
          aria-pressed={!original && index === k} onClick={() => choose(k)}>
          {branch === 'main' ? extraFloor ? t('Этаж','Floor') : t('Переезд','Move') :
            branch === 'spare' ? t('Запасной','Backup') : t('Запасной этаж','Fallback floor')}
          {at !== undefined && ' · ' + coordinate(at)}</button>)}
      </div> : <div className="mv-default">{itinerary(study.path)}</div>}
    </article>
    <aside className="mv-bill mv-ahead">
      <h3>{t('Прогноз','Forecast')}</h3>
      <div><small>{current}</small><small data-quote={variant.branch}>{next}</small>{!night && <small>Σ</small>}</div>
      {names.map((name,i) => <section key={i} style={tone(i)}>
        <b><Badge i={i}/>{name}</b>
        <span>+{a[i]}</span><span>+{b[i]}</span>{!night && <strong>+{combined[i]}</strong>}
      </section>)}
    </aside>
    <div className="mv-dock">
      <div className="mv-stops">{[0,1,2].map(i =>
        <span className={path[i] === undefined ? 'empty' : ''} key={i}>{path[i] === undefined ? i+1 : coordinate(path[i])}</span>)}</div>
      <button className="mv-light mv-undo" disabled={!path.length} onClick={undo} aria-label={t('Отменить шаг','Undo step')}>↶</button>
      <button className="mv-primary" data-do="return" onClick={back}>{goBack}</button>
    </div>
  </main>
}
