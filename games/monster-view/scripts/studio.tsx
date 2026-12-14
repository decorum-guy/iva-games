// Local art review. This entry is never included by the portal.
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { act, view, windows } from '../src/core/play'
import { branches, coordinate, rotate } from '../src/core/board'
import { forecast, head } from '../src/core/city'
import { Band, soundtrack } from '../src/foley'
import { practice, original, corner } from '../src/core/postcard'
import { Bill, Header, Leash, type Translate } from '../src/ui/Hud'
import { Map } from '../src/ui/Map'
import { gameKey, direction } from '../src/ui/input'
import '../src/ui/stage.css'

const params = new URLSearchParams(location.search)
const ru = params.get('lang') !== 'en'
const t: Translate = (a, b) => ru ? a : b
const option = params.get('lens')
const lens = option === 'east' || option === 'west' || option === 'promenade' ? option : 'island'
const angle = Number(params.get('angle') || 0) % 4
const hotel = rotate(8, angle), label = coordinate(hotel)
const first = coordinate(rotate(13, angle))
const names = [t('Саша', 'Sasha'), t('Лера', 'Lera')]
const reduced = params.has('reduced')
const start = () => practice(names, angle, params.has('corner') ? corner : original)

function Screen() {
  const [m] = useState(start)
  const [sound] = useState(() => new Band())
  const [mute, silence] = useState(false)
  const run = useRef(0)
  useEffect(() => () => sound.destroy(), [sound])
  const [s, set] = useState(() => view(m, 0, 0))
  const [time, setTime] = useState(-1)
  const [compare, save] = useState<number[] | null>(null)
  const token = useRef(0)
  const { city, path, offers } = s
  const bill = { city, path, offers, names, time, t }
  const targets = branches(city.trail, path).next
  const send = (value: number[], lock = false) => {
    sound.unlock()
    if (!act(m, 0, { kind: 'route', value, lock }, 0)) return
    set(view(m, 0, 0))
    if (lock) {
      const score = soundtrack(city, value, offers)
      sound.prepare(score)
      const id = String(++run.current)
      const start = performance.now()
      const rate = params.has('slow') ? 0.4 : 1
      const draw = (stamp: number) => {
        const elapsed = Math.min(windows.show, Math.max(stamp - start, 0) * rate)
        sound.sync(id, elapsed, score, rate)
        setTime(elapsed)
        if (elapsed < windows.show) token.current = requestAnimationFrame(draw)
      }
      draw(start)
    }
  }
  const reset = () => {
    cancelAnimationFrame(token.current)
    Object.assign(m, start())
    set(view(m, 0, 0))
    setTime(-1)
    save(null)
  }
  const onTile = (tile: number) => {
    if (targets.includes(tile)) send([...path, tile])
    else if (tile === path.at(-1)) send(path.slice(0, -1))
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!gameKey(e) || e.repeat || m.phase === 'show') return
      const tile = direction(path.at(-1) ?? head(city), e.key)
      if (tile !== null) onTile(tile)
      else if (e.key === 'Enter') send(path, true)
      else if (e.key === 'Backspace') send(path.slice(0, -1))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const folded = path.includes(hotel) && (time < 0 || time >= 3250)
  return <main className="mv" data-stage={s.phase} data-time={Math.round(time)}>
    <Map city={city} path={path} offers={offers} lens={lens} time={time} reduced={reduced} tags={[{ tile: hotel, owner: 1, text: label }]} targets={targets} onTile={onTile} names={names} ru={ru}/>
    <Header {...bill} me={0} controls={<button onClick={() => { sound.silence(!mute); silence(!mute); if (mute) sound.unlock() }} aria-label={t('Звук', 'Sound')}>{mute ? '×' : '♫'}</button>}/>
    <article className="mv-task">
      <h2>{folded ? label + t(' под лапой', ' squashed') : t('Угол у моря', 'By the shore')}</h2>
      <p>{folded ? t('На втором шаге Плюш наступил на отель Леры. За всю прогулку отель получает 0, даже за вид с ' + first + '.', 'Plush steps on Lera’s hotel on step two. It earns 0 for the entire walk, even for the view from ' + first + '.') :
        t('Лера зовёт к своей будке. Проведи Плюша рядом с полосатым отелем ', 'Lera wants you to visit the booth. Walk past her striped hotel at ') + label + '.'}</p>
      {compare && <p>{t('Первый путь', 'First path')} · {forecast(city, compare, offers).net.join(' : ')}</p>}
    </article>
    <Bill {...bill}/>
    <div className="mv-dock">{time >= windows.show ? <button className="mv-primary" onClick={reset}>{t('Повторить', 'Retry')}</button> :
      time >= 0 ? <h3>{t('Плюш на прогулке', 'Out for a walk')}</h3> :
        <Leash t={t} path={path} undo={() => send(path.slice(0, -1))} commit={() => send(path, true)} save={() => { save(path); send([]) }}/>}</div>
  </main>
}

createRoot(document.getElementById('root')!).render(<Screen />)
