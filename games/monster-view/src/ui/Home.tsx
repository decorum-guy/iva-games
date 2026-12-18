import { useRef, useState } from 'react'
import { postcard, postcardOffer, original } from '../core/postcard'
import { day } from '../core/city'
import { loadPractice } from '../session'
import type { Difficulty } from '../core/bots'
import { Map } from './Map'
import { Popup, Settings, Sound, type Options } from './preferences'
import { Rules } from './Journal'
import { readPostcard } from '../core/share'
import type { Trip } from '../core/play'
import { Reel } from './Reel'
import type { Entry } from '../client'

const town = postcard()
town.hotels = [
  { id:0,owner:0,tile:18,floors:1 }, { id:1,owner:0,tile:1,floors:2 },
  { id:3,owner:1,tile:11,floors:2 }, { id:4,owner:1,tile:14,floors:2 },
  { id:6,owner:2,tile:20,floors:1 }, { id:9,owner:3,tile:3,floors:1 },
]

export function Home({ options, invite, begin, resume, lesson }: {
  options: Options; invite: Entry['invite']; begin: (count:number,difficulty:Difficulty) => void; resume: () => void; lesson: () => void
}) {
  const { t,ru } = options
  const [film, play] = useState<Trip>()
  const [badFile, error] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const [saved] = useState(loadPractice)
  const [page, set] = useState<'new' | 'restart' | 'settings' | 'rules' | 'offline'>()
  const [difficulty, bot] = useState<Difficulty>('normal')
  const [size, players] = useState(3)
  const [waiting, wait] = useState(false)
  const openFile = async (item?: File) => {
    if (!item) return
    if (file.current) file.current.value = ''
    const input = item.size <= 32768 ? await item.text().catch(() => '') : ''
    const trip = readPostcard(input)
    error(!trip)
    if (trip) { set(undefined); play(trip) }
  }
  if (film) return <Reel options={options} trip={film} leave={() => play(undefined)}/>
  const running = !!saved && saved.match.phase !== 'end'
  const create = async () => {
    if (!invite || waiting) return
    wait(true)
    try {
      if (!await invite(options.lang)) location.assign('/rooms?game=monster-view')
    } catch (e) {
      if ((e as { code?: string })?.code !== 'ROOM_LIMIT') set('offline')
    } finally { wait(false) }
  }
  const setup = () => set('new')
  const open = () => { options.band.play('morning'); begin(size,difficulty) }
  const title = page === 'settings' ? t('Настройки','Settings') : page === 'rules' ? t('Как играть','How to play') :
    page === 'restart' ? t('Сменить партию?','Replace game?') : page === 'offline' ? t('Нет связи','No connection') :
    t('Игра с ботами','Play with bots')
  return <main className="mv mv-home" lang={options.lang}>
    <Map city={town} names={[]} time={-1} lens="poster" path={[]} offers={[postcardOffer(original)]} targets={[]}
      reduced={options.reduced} onTile={() => {}} ru={ru}/>
    <div className="mv-sky"/>
    {invite && <a className="mv-catalog" href="/games">← {t('Другие игры','Other games')}</a>}
    <div className="mv-tools mv-endtools">
      <button aria-label={t('Язык','Language')} onClick={options.toggleLanguage}>{ru ? 'EN' : 'RU'}</button>
      <Sound options={options}/>
    </div>
    <section className="mv-ticket">
      <div className="mv-kicker"><span>IVA GAMES</span><span>✦</span> {t('ПАНСИОН ПЛЮШ','HOTEL PLUSH')}</div>
      <h1>{t('Вид на','Monster')} <span>{t('монстра','View')}</span></h1>
      <p>{t('Заманите Плюша под окна своих отелей. За каждый этаж получите 2 монеты. Если он наступит на крышу, отель не заработает ничего.', 'Lure Plush past your hotels for 2 coins per floor. If he steps on a roof, that hotel earns nothing this walk.')}</p>
      <div className="mv-perf"/>
      <button className="mv-primary" data-do={running ? 'resume' : 'new'} onClick={running ? resume : setup}>
        {running ? t('Продолжить','Continue') : t('Новая игра','New game')}
        {running && <small>{t('День ','Day ') + (day(saved.match.city)+1)}</small>}<span>→</span>
      </button>
      {invite && <button className="mv-friends" data-do="friend" disabled={waiting} onClick={() => void create()}>
        {waiting ? t('Открываем…','Opening…') : t('С другом','With a friend')}<span>↗</span>
      </button>}
      <div className="mv-home-links">
        <button data-do="lesson" onClick={lesson}>{t('Пройти урок','Learn to play')}</button>
        <button data-do="settings" onClick={() => set('settings')}>{t('Настройки','Settings')}</button>
      </div>
      {saved && <button className="mv-text" data-do={running ? 'new' : 'resume'} onClick={running ? setup : resume}>
        {running ? t('Начать заново','New game') : t('Итоги и повтор', 'Results & replay')}
      </button>}
    </section>
    {page && <Popup title={title} t={t} onClose={() => set(undefined)}>
      {page === 'new' && <>
        <p>{t('У вас три отеля. За шесть дней заработайте больше всех. Гиды водят Плюша по очереди.', 'You have three hotels. Earn the most in six days. Take turns guiding Plush.')}</p>
        <h3>{t('Соперники','Opponents')}</h3>
        <div className="mv-segment">
          {[2,3,4].map((n) => <button key={n} aria-pressed={size === n} data-players={n} onClick={() => players(n)}>
            {n-1} {n === 2 ? t('бот','bot') : t('бота','bots')}</button>)}
        </div>
        <h3>{t('Сложность','Difficulty')}</h3>
        <div className="mv-segment">
          {(['easy','normal','hard'] as const).map((level,i) => <button key={level} data-difficulty={level}
            aria-pressed={level === difficulty} onClick={() => bot(level)}>
            {[t('Легко','Easy'), t('Обычно','Normal'),t('Сложно','Hard')][i]}</button>)}
        </div>
        <button data-do="start" className="mv-primary mv-continue" onClick={running ? () => set('restart') : open}>{t('Начать игру', 'Start game')}</button>
      </>}
      {page === 'restart' && <>
        <p>{t('Новая партия заменит сохранённую игру с ботами.', 'Starting over replaces your saved game against bots.')}</p>
        <button className="mv-primary mv-continue" data-do="replace" onClick={open}>{t('Начать заново','Start over')}</button>
        <button className="mv-text" onClick={resume}>{t('Продолжить партию','Keep playing')}</button>
      </>}
      {page === 'settings' && <>
        <Settings options={options}/>
        <input ref={file} type="file" accept=".json,application/json" hidden data-do="file"
          onChange={e => { void openFile(e.currentTarget.files?.[0]) }}/>
        <button className="mv-light mv-continue" data-do="open-replay" onClick={() => file.current?.click()}>
          {t('Открыть файл повтора','Open a replay file')}
        </button>
        {badFile && <p className="mv-error" role="alert">{t('Файл не открылся. Выберите повтор из «Вида на монстра».', 'Couldn’t open this file. Choose a Monster View replay.')}</p>}
        <button className="mv-text" onClick={() => set('rules')}>{t('Правила и клавиши','Rules and keys')}</button>
      </>}
      {page === 'rules' && <Rules t={t}/>}
      {page === 'offline' && <button className="mv-primary" onClick={() => void create()}>{t('Ещё раз','Try again')}</button>}
    </Popup>}
  </main>
}
