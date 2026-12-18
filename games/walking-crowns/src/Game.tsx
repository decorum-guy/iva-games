import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import '@fontsource-variable/literata';
import '@fontsource-variable/manrope';
import { banner, colors, families, icon, quantity, timeText, tr, words, type Icon, type Language } from './emblems';
import { lastFrame } from './film';
import { lessonText } from './lesson';
import type { Room } from './live';
import { HZ, champions, price, remaining, type House } from './model';
import { landmarks, wards } from './panorama';
import { Play, type Overlay } from './play';
import { delivered } from './receipts';
import { actor, bridgeName, chapters, feature, nameOf, souvenir, story } from './story';
import './hud.css';
import './transfers.css';
import './guide.css';
import './screens.css';

type Props = {
  lang:Language;
  invite?:(lang:Language)=>Promise<boolean>;
  rooms?:(lang:Language)=>ReactNode;
  connection?:Room & {
    exit:()=>void;
    resultActions:(lang:Language)=>ReactNode;
  };
};
type Screen = Props & {play:Play};
function Crest({name}:{name:Icon}){
  return <i className="wc-symbol" aria-hidden="true" dangerouslySetInnerHTML={{__html:icon(name)}}/>;
}
function Flag({seat}:{seat:number}){
  return <i className="wc-symbol" aria-hidden="true" dangerouslySetInnerHTML={{__html:banner(seat)}}/>;
}
function Houses({row}:{row:House[]}){
  return <span className="wc-set">{row.map(h=><Crest key={h.id} name={families[h.family]}/>)}</span>;
}
function Back({play}:{play:Play}) {
  return <button className="wc-return" onClick={()=>play.back()}><span>‹</span>{tr(play.lang)('Назад','Back')}</button>;
}
function Locale({play}:{play:Play}) {
  return <button className="wc-local" onClick={()=>play.language(play.lang==='ru'?'en':'ru')}
    aria-label={play.lang==='ru'?'English':'Русский'}>{play.lang==='ru'?'EN':'RU'}</button>;
}
function Home({play,invite,rooms}:Screen){
  const [busy,working]=useState(false),[error,warn]=useState('');
  const lang=play.lang,t=tr(lang);
  const old=play.stored?.w;
  const ongoing=old&&old.phase!=='result';
  const friends=async()=>{
    if(busy)return;
    warn('');working(true);
    try {
      if(!await invite?.(lang))location.assign('/rooms?game=walking-crowns');
    }catch{
      warn(t('Комната не открылась. Проверьте связь и попробуйте ещё раз.', 'Couldn’t open the room. Check your connection and try again.'));
    }finally{working(false);}
  };
  return <section className="wc-front">
    <div className="wc-chrome">
      <a className="wc-return" href="/games"><span>‹</span>{t('Другие игры','Other games')}</a>
      <div>{rooms?.(lang)}<Locale play={play}/></div>
    </div>
    <div className="wc-mast">
      <div className="wc-emblem"><i/><Crest name="crown"/><i/></div>
      <h1 aria-label={words(lang).game}>{t('Королевство','Crowns')}<br/><em>{t('на вынос','on the Run')}</em></h1>
      <p className="wc-lead">{t('Ведите дома к воротам за монеты. Берегите хвост!', 'Lead houses to the gate for coins. Guard your tail!')}</p>
      <div className="wc-choices">
        <button data-main="" className="wc-btn wc-bright" onClick={()=>ongoing?play.resume():play.begin()}>
          <Crest name="play"/>{ongoing?t('Продолжить','Continue'):t('Играть с ботами','Play with bots')}
          <small>{ongoing?old.round+'/5':t('25 мин','25 min')}</small>
        </button>
        <button className="wc-btn wc-green" onClick={()=>void friends()} disabled={busy}>
          <span className="wc-pals"><Flag seat={0}/><Flag seat={1}/></span>
          {busy?t('Открываем…','Opening…'):t('С друзьями','With friends')}<small>2–4</small>
        </button>
        <div className="wc-row">
          <button className="wc-plain" onClick={()=>play.practice()}>{t('Урок','Learn')}<small>90 {t('с','s')}</small></button>
          <button className="wc-plain" onClick={()=>play.panelFor(true)}>{t('Настройки','Settings')}</button>
          {old&&<button className="wc-plain" onClick={()=>ongoing?play.begin():play.resume()}>{ongoing?t('Новая','New'):t('Итоги','Results')}</button>}
        </div>
      </div>
      {(error||play.notice)&&<p role="status" className="wc-warning">{error||play.notice}</p>}
    </div>
  </section>;
}
function Sheet({children,wide=false}:{children:ReactNode;wide?:boolean}){
  return <section className="wc-shade">
    <div className={'wc-sheet'+(wide?' wc-wide':'')} role="dialog" aria-modal="true">{children}</div>
  </section>;
}

function Options({play}:Screen){
  const t=tr(play.lang),p=play.prefs;
  const solo=play.page==='menu';
  return <Sheet>
    <header><Back play={play}/><Locale play={play}/></header>
    <h2>{t('Настройки','Settings')}</h2>
    {solo&&<>
      <h3>{t('Игроков вместе с вами','Players including you')}</h3>
      <div className="wc-switch">{[2,3,4].map(count=><button key={count} aria-pressed={p.count===count}
        onClick={()=>{p.count=count;play.changed();}}>{count}</button>)}</div>
      <h3>{t('Сложность ботов','Bot difficulty')}</h3>
      <div className="wc-switch">{(['easy','normal','hard'] as const).map((level,i)=><button key={level}
        aria-pressed={p.level===level} onClick={()=>{p.level=level;play.changed();}}>
        {[t('Легко','Easy'),t('Обычно','Normal'),t('Сложно','Hard')][i]}</button>)}</div>
      <p>{t('Эти настройки пригодятся в следующей игре с ботами.', 'These settings apply to your next game with bots.')}</p>
    </>}
    <button className="wc-tick" aria-pressed={!p.mute} onClick={()=>play.mute()}>
      {t('Звук','Sound')}<Crest name={p.mute?'mute':'sound'}/></button>
    <button className="wc-tick" aria-pressed={p.reduced} onClick={()=>{p.reduced=!p.reduced;play.changed();}}>
      {t('Меньше движения','Reduce motion')}<Crest name={p.reduced?'check':'close'}/></button>
    <button className="wc-btn wc-bright" data-main="" onClick={()=>play.back()}>{t('Готово','Done')}</button>
  </Sheet>;
}
function Almanac({play}:Screen){
  const t=tr(play.lang);
  return <Sheet wide>
    <header><Back play={play}/><Crest name="crown"/></header>
    <h2>{t('Как играть','How to play')}</h2>
    <div className="wc-sum">
      <Houses row={[{family:0,id:1},{family:1,id:2},{family:2,id:3}]}/><b>= 6</b><Crest name="coin"/>
    </div>
    {chapters(play.lang).map(([title,line])=><article key={title}><h3>{title}</h3><p>{line}</p></article>)}
    <button className="wc-btn wc-bright" onClick={()=>play.back()}>{t('Понятно','Got it')}</button>
  </Sheet>;
}
function Income({play}:{play:Play}){
  const {valley,me}=play.shot!;
  const {score,sets}=valley.streets[me];
  const houses=delivered(valley,me).reduce((a,b)=>a+b,0);
  return <span className="wc-income">
    <span>{quantity(play.lang,houses,'house')}</span> + <span>{quantity(play.lang,sets,'set')} × 3</span> = <b>{score} <Crest name="coin"/></b>
  </span>;
}
function Pause({play,connection,rooms}:Screen){
  const lang=play.lang,t=tr(lang);
  return <Sheet>
    <header><Crest name="crown"/>{rooms?.(lang)}<Locale play={play}/></header>
    <h2>{play.online?t('Меню','Menu'):t('Пауза','Paused')}</h2>
    {play.shot&&!play.lesson&&<Income play={play}/>}
    {play.online&&<p>{t('Пока вы в меню, за вас играет бот. Время идёт.', 'A bot takes your place while the menu is open. The clock keeps running.')}</p>}
    {play.notice&&<p role="status">{play.notice}</p>}
    <button data-main="" className="wc-btn wc-bright" onClick={()=>play.play()}><Crest name="play"/>{t('Вернуться','Resume')}</button>
    <div className="wc-row">
      <button className="wc-plain" onClick={()=>play.panelFor(false)}>{t('Правила','Rules')}</button>
      <button className="wc-plain" onClick={()=>play.panelFor(true)}>{t('Настройки','Settings')}</button>
    </div>
    {play.lesson&&<button className="wc-btn" onClick={()=>play.practice(true)}>{t('Повторить задание','Retry stage')}</button>}
    {play.solo&&<button className="wc-btn" onClick={()=>play.practice()}>{t('Пройти урок','Play lesson')}</button>}
    <button className="wc-btn" onClick={()=>connection?connection.exit():play.home()}>
      {connection?t('К комнатам','Rooms'):play.lesson?t('Пропустить урок','Skip lesson'):t('Сохранить и выйти','Save and exit')}
    </button>
  </Sheet>;
}
function LessonEnd({play}:Screen) {
  const t=tr(play.lang),l=play.lesson!,won=l.phase==='done';
  const time=l.active>=90*HZ;
  const ongoing=play.stored&&play.stored.w.phase!=='result';
  return <Sheet>
    <header><Crest name="crown"/><Locale play={play}/></header>
    <h2>{won?t('Мост открыт!','Bridge open!'):time?t('Время вышло', 'Time’s up'):t('Три вместо шести','Three instead of six')}</h2>
    <p>{lessonText(l,play.lang)}</p>
    {!won&&!time&&<p>{t('Перед воротами передайте корону последнему дому. Внизу сравните, сколько получите до и после переворота.', 'Give the crown to the last house before you cross the line. Compare the two payouts below.')}</p>}
    <button data-main="" className="wc-btn wc-bright" onClick={()=>won?play.continueLesson():play.practice(true)}>
      {won?ongoing?t('Продолжить партию','Continue game'):t('Играть с ботами','Play with bots'):
        time?t('Повторить задание','Retry stage'):t('Попробовать с другой стороны','Try the other side')}</button>
    <div className="wc-row">
      <button className="wc-plain" onClick={()=>play.practice()}>{t('Весь урок','Restart lesson')}</button>
      <button className="wc-plain" onClick={()=>play.home()}>{t('В меню','Menu')}</button>
    </div>
  </Sheet>;
}
function Festive({play,connection,rooms}:Screen){
  const shot=play.shot!,w=shot.valley,s=w.streets[shot.me],lang=play.lang,t=tr(lang);
  const end=w.phase==='result',wins=champions(w);
  const standings=w.streets.map((_,i)=>i).sort((a,b)=>w.streets[b].score-w.streets[a].score);
  const list=landmarks(w,shot.me);
  const b=list[play.part%list.length],info=b&&story(shot,b,lang);
  const featured=!!b&&b.index===w.episode?.span;
  const replay=t('Повтор встречи','Replay crossing');
  const jump=featured?replay:t('К месту встречи','Featured bridge');
  const tour=t('Облететь долину','Tour the valley');
  const page=w.round;
  const title=end?(wins.length>1?t('Общая победа','Shared victory'):wins.includes(shot.me)?t('Вы победили!','You win!'):
    t('Победитель','Winner')+' · '+nameOf(shot,wins[0],lang)):words(lang).titles[page-1];
  const bridges=<div className="wc-scene-pick">
    {list.length>1&&<button aria-label={t('Предыдущий мост','Previous bridge')} onClick={()=>play.visit(-1)}>‹</button>}
    {info?<div>
      <span>{play.panorama&&featured&&<Crest name="play"/>}{bridgeName(b,lang)}<span className="wc-occasion"> · {words(lang).titles[b.round-1]}</span></span>
      {play.panorama&&featured&&<button className="wc-see-crossing" onClick={()=>play.watchFilm()}
        title={replay} aria-label={replay}/>}
      <b><Flag seat={b.authors[0].seat}/>{info.authors}<Houses row={b.authors[0].houses}/></b>
      <span>{info.line}</span>
    </div>:<span>{t('Столица','Capital')}</span>}
    {list.length>1&&<button aria-label={t('Следующий мост','Next bridge')} onClick={()=>play.visit(1)}>›</button>}
  </div>;
  if(play.panorama) {
    const gate=play.ward,sites=wards(w),lots=w.districts.filter(d=>d.gate===gate);
    const counts=families.map((_,f)=>lots.reduce((sum,d)=>sum+d.counts[f],0));
    const total=counts.reduce((sum,n)=>sum+n,0);
    const names=[t('Западный квартал','West quarter'),t('Восточный квартал','East quarter'),t('Парадный квартал','Parade quarter')];
    return <section className="wc-flight">
      {gate===undefined?bridges:<div className="wc-scene-pick wc-district">
        {sites.length>1&&<button aria-label={t('Предыдущий квартал','Previous quarter')} onClick={()=>play.visit(-1)}>‹</button>}
        <div>
          <span>{names[gate]} · {t('Доставлено домов','Houses delivered')} <strong>{total}</strong></span>
          <b>{families.map((f,i)=><React.Fragment key={f}><Crest name={f}/>{counts[i]}</React.Fragment>)}</b>
          <b>{lots.map(d=><Flag key={d.seat} seat={d.seat}/>)}</b>
        </div>
        {sites.length>1&&<button aria-label={t('Следующий квартал','Next quarter')} onClick={()=>play.visit(1)}>›</button>}
      </div>}
      <div className="wc-tour-actions">
        {!!sites.length&&<button className="wc-btn" onClick={()=>play.district()} aria-pressed={gate!==undefined}>
          {gate===undefined?t('Квартал','See district'):t('Назад','Back')}</button>}
        <button className="wc-btn" data-main="" onClick={()=>play.fly()}>{t('К итогам','Back to results')}</button>
      </div>
    </section>;
  }
  return <section className={end?'wc-after':'wc-after wc-interlude'}>
    <div className="wc-sheet" ref={play.results}>
      <div className="wc-results">
      <header><span>{end?words(lang).places[w.layout]:<><span className="wc-prefix">{t('Праздник','Festival')} </span>{page}/5</>}</span>
        {end?rooms?.(lang):<strong>{timeText(remaining(w)/HZ)}</strong>}</header>
      <h2>{title}</h2>
      <div className="wc-podium">{standings.map(i=><div key={i} style={{'--seat':colors[i]} as React.CSSProperties}>
        <Flag seat={i}/><span>{nameOf(shot,i,lang)}</span>
        {!end&&<small>+{w.streets[i].score-w.streets[i].roundStart}</small>}
        {end&&wins.includes(i)&&<Crest name="crown"/>}
        <b>{w.streets[i].score}</b><Crest name="coin"/>
      </div>)}</div>
      {end&&<p className="wc-totals"><Income play={play}/>
        {t('Перехваты','Steals')} <b>{s.taken}</b> · {t('Потери','Lost')} <b>{s.lost}</b></p>}
      </div>
      <div className="wc-follow">
      {end?<>
      {info&&bridges}
      <div className="wc-row wc-memories">
        {w.episode&&<button className="wc-plain" aria-label={jump} onClick={()=>featured?play.watchFilm():play.featuredBridge()}>
          <Crest name={featured?'play':'gate'}/><span className="wc-full-link">{jump}</span>
          <span className="wc-short-link">{featured?t('Повтор','Replay'):t('К мосту','Bridge')}</span></button>}
        <button className="wc-plain" aria-label={tour} onClick={()=>play.fly()}><Crest name="map"/>
          <span className="wc-full-link">{tour}</span><span className="wc-short-link">{t('Облёт','Tour')}</span></button>
      </div>
      {connection?connection.resultActions(lang):<>
        <button data-main="" className="wc-btn wc-bright" onClick={()=>play.again(true)}>{t('Реванш','Rematch')}<small>{t('Та же карта','Same map')}</small></button>
        <button className="wc-btn" onClick={()=>play.again(false)}>{t('Другая долина','Another valley')}</button>
      </>}
      <button className="wc-plain" onClick={()=>connection?connection.exit():play.home()}>{connection?t('К комнатам','Rooms'):t('В меню','Menu')}</button>
      </>:<>
      <p className="wc-souvenir">{souvenir(shot,lang)}</p>
      {s.night>0&&<p>{t('Остались без оплаты', 'Houses left behind')} · {s.night}</p>}
      <h3>{t('Дальше','Up next')} · {words(lang).titles[page]}</h3>
      <p>{feature(lang,page+1)}</p>
      <button data-main="" className="wc-btn wc-bright" onClick={()=>play.signal()} disabled={s.ready||play.voteOffline} aria-live="polite">
        {play.voteOffline?t('Возвращаемся…','Reconnecting…'):s.ready?t('Ждём других','Waiting for others'):t('Готов','Ready')} <small>{w.streets.filter(s=>s.ready).length}/{w.streets.length}</small></button>
      <button className="wc-plain" onClick={()=>play.pause()}>{t('Меню','Menu')}</button>
      </>}
      </div>
    </div>
  </section>;
}
function Crossing({play}:Screen){
  const shot=play.shot!,film=shot.valley.episode!,event=film.encounter;
  const lang=play.lang,t=tr(lang);
  const bridge=shot.valley.bridges[film.span];
  const elapsed=play.skipSeconds.toFixed(1);
  const later=play.skipSeconds?t('Через '+elapsed.replace('.',',')+' с',elapsed+' s later'):'';
  const title=later||bridgeName(bridge,lang)+' · '+words(lang).titles[film.round-1];
  const place=later||bridgeName(bridge,lang,true)+' · '+film.round+'/5';
  return <section className="wc-film" aria-label={t('Повтор встречи','Replay crossing')}>
    <div><Flag seat={event.seat}/><span><b>{actor(shot,lang,event)}</b><small className="wc-long-name">{title}</small><small className="wc-brief-name">{place}</small></span></div>
    <div>
      <button data-main="" onClick={()=>play.toggleFilm()}
        aria-label={play.ended?t('Ещё раз','Play again'):play.stopped?t('Смотреть','Play'):t('Пауза','Pause')}>
        <Crest name={play.ended?'turn':play.stopped?'play':'pause'}/>
      </button>
      <button aria-pressed={play.slow} aria-label={t('Замедлить','Slow motion')} onClick={()=>play.speedFilm()}>{play.slow?'¼×':'1×'}</button>
      <button onClick={()=>play.leaveFilm()} aria-label={t('К итогам','Back to results')}><Crest name="close"/></button>
      <input ref={play.seekBar} type="range" min="0" max={lastFrame(film)}
        step="1" defaultValue="0" aria-label={t('Кадр повтора','Replay frame')}
        onInput={e=>play.seekFrame(e.currentTarget.valueAsNumber)}/>
    </div>
  </section>;
}
function Stage({play}:Screen){
  const lang=play.lang,t=tr(lang);
  const shot=play.shot!,w=shot.valley,s=w.streets[shot.me],l=play.lesson;
  return <>
    {l&&<section className="wc-teacher">
      <strong><b>{l.stage}/3</b>{lessonText(l,lang)}</strong>
      {l.stage===1&&w.free.length>0&&<small>
        <span className="wc-desktop">{t('Бегите стрелками или WASD', 'Use the arrows or WASD to run')}</span>
        <span className="wc-touch">{t('Ведите пальцем к дому', 'Drag towards the house')}</span>
      </small>}
      {l.stage===3&&l.phase==='try'&&<small>{t('У ворот','At the gate')} +{price(s.row)} · {t('Цель','Goal')} +6</small>}
    </section>}
    {l&&<button className="wc-skip" onClick={()=>play.home()}>{t('Пропустить','Skip')}</button>}
    {!l&&w.phase==='start'&&<div className="wc-start" role="status">
      <b>{Math.ceil(remaining(w)/HZ)}</b>
      <span>{feature(lang,w.round)}</span>
      {w.round===1&&<small>
        <span className="wc-desktop">{t('Стрелки или WASD для бега · Пробел для разворота', 'Arrows or WASD to run · Space to reverse')}</span>
        <span className="wc-touch">{t('Ведите пальцем, чтобы бежать. Корона разворачивает улицу.', 'Drag to run. Tap the crown to reverse your street.')}</span>
      </small>}
    </div>}
    {play.live&&play.live.link!=='playing'&&<div className="wc-reconnect" role="status">
      {t('Возвращаемся в комнату…','Reconnecting…')}</div>}
  </>;
}

function Screens(props:Screen) {
  const {play,connection}=props;
  const t=tr(play.lang),overlay=play.overlay;
  switch(overlay) {
    case 'home':return <Home {...props}/>;
    case 'replace':return <Sheet>
      <h2>{t('Начать заново?','Start again?')}</h2>
      <p>{t('Новая игра заменит незавершённую партию с ботами.','The new game will replace your unfinished solo game.')}</p>
      <button className="wc-btn wc-bright" data-main="" onClick={()=>play.resume()}>{t('Продолжить прежнюю','Continue saved game')}</button>
      <button className="wc-btn" onClick={()=>play.begin(true)}>{t('Начать заново','Start again')}</button>
      <button className="wc-plain" onClick={()=>play.home()}>{t('Отмена','Cancel')}</button>
    </Sheet>;
    case 'settings':return <Options {...props}/>;
    case 'rules':return <Almanac {...props}/>;
    case 'pause':return <Pause {...props}/>;
    case 'lessonEnd':return <LessonEnd {...props}/>;
    case 'tour':case 'result':case 'rest':return <Festive {...props}/>;
    case 'run':return <Stage {...props}/>;
    case 'replay':return <Crossing {...props}/>;
    case 'separated':case 'room':return <Sheet>
      <h2>{play.live?.link==='elsewhere'?t('Игра открыта в другой вкладке', 'Game open in another tab'):
        play.live?.link==='blocked'?t('Комната недоступна','Room unavailable'):t('Входим в долину…','Joining the valley…')}</h2>
      {play.live?.link!=='waiting'&&<button data-main="" className="wc-btn wc-bright" onClick={()=>play.live?.reclaim()}>
        {t('Вернуть управление','Take control')}</button>}
      <button className="wc-btn" onClick={connection?.exit}>{t('К комнатам','Rooms')}</button>
    </Sheet>;
  }
}
function Problem({lang,message}:{lang:Language;message:string}){
  const t=tr(lang);
  return <Sheet><h2>{words(lang).game}</h2><p>{message}</p>
    <button className="wc-btn wc-bright" onClick={()=>location.reload()}>{t('Повторить','Try again')}</button>
    <a className="wc-plain" href="/games">{t('Другие игры','Other games')}</a></Sheet>;
}

// The full-screen game covers the portal. Keep keyboard navigation among
// visible actions, including when a short screen puts them in a scroll pane.
// A portal dialog has its own focus order and restores its opener on Escape.
function gameTab(event:React.KeyboardEvent<HTMLElement>){
  if(event.key!=='Tab'||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return;
  const root=event.currentTarget;
  if(!root.contains(event.target as Node)||document.querySelector('dialog[open]'))return;
  const actions=Array.from(root.querySelectorAll<HTMLElement>(
    'button,a[href],input,select,textarea,[tabindex]',
  )).filter(el=>el.tabIndex>=0&&!el.matches(':disabled')&&!el.closest('[inert]')&&el.getClientRects().length);
  if(!actions.length)return;
  const at=actions.findIndex(el=>el===document.activeElement);
  const next=event.shiftKey ? (at<=0?actions.length-1:at-1) : (at+1)%actions.length;
  event.preventDefault();
  actions[next].focus();
}

export default function Game(props:Props){
  const canvas=useRef<HTMLCanvasElement>(null),hud=useRef<HTMLDivElement>(null);
  const layer=useRef<HTMLDivElement>(null);
  const [game,setGame]=useState<Play>();
  const [error,setError]=useState('');
  const [,redraw]=useState(0);
  const room=props.connection;
  useEffect(()=>{
    let current:Play|undefined,dead=false;
    queueMicrotask(()=>{
      if(dead)return;
      try {
        current=new Play(canvas.current!,hud.current!,props.lang,()=>redraw(n=>n+1),room&&{
          roomId:room.roomId,matchId:room.matchId,request:room.request,finished:room.finished,
        });
        setGame(current);
      }catch{
        setError(tr(props.lang)('Для этой игры нужен WebGL 2. Проверьте поддержку графики в браузере.',
          'This game needs WebGL 2. Check graphics support in your browser.'));
      }
    });
    return ()=>{dead=true;current?.close();};
  },[room?.matchId]);
  useEffect(()=>{if(room?.finished)game?.live?.finished();},[game,room?.finished]);
  const lang=game?.lang??props.lang,overlay:Overlay|undefined=game?.overlay;
  const ready=game?.loaded;
  const waiting=overlay==='rest'&&game?.voteOffline;
  useEffect(()=>{
    if(overlay==='run'||!ready)return;
    if(overlay==='rest'){
      // Keep Tab navigation in the menu intact while waiting for the
      // server to return the driver's seat and enable the ready button.
      if(layer.current?.contains(document.activeElement)&&layer.current!==document.activeElement)return;
      if(waiting){layer.current?.focus({preventScroll:true});return;}
    }
    // A held crown key arriving in a displaced tab must not press
    // "Take control" for the player. Tab/click still reaches the button.
    if(overlay==='separated'){
      layer.current?.focus({preventScroll:true});
      return;
    }
    const main=layer.current?.querySelector<HTMLElement>('[data-main],.room-replay button:not(:disabled)');
    (main??layer.current?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({preventScroll:true});
  },[overlay,ready,waiting]);
  const problem=error||(!ready&&game?.notice);
  return <main className="wc-game" onKeyDown={gameTab} lang={lang} data-view={ready?overlay:'loading'} data-mode={game?.page}
    data-reduce={game?.prefs.reduced?'yes':'no'} aria-label={words(lang).game}>
    <canvas className="wc-field" ref={canvas} tabIndex={-1} aria-label={overlay==='tour'&&game?.ward===undefined?
      tr(lang)('Нажмите на мост или выберите его стрелками','Tap a bridge or use the arrow keys'):tr(lang)('Долина','Valley')}/>
    <div ref={hud} className="wc-hud" inert={overlay!=='run'}/>
    <div className="wc-layer" ref={layer} tabIndex={-1}>
      {problem?<Problem lang={lang} message={problem}/>:game&&ready?<Screens {...props} play={game}/>:
        <div className="wc-loading" role="status"><Crest name="crown"/>{tr(lang)('Заводим город…','Winding up the town…')}</div>}
    </div>
  </main>;
}
