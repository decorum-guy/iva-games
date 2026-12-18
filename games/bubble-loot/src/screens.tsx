import { useEffect, useRef, useState, type ReactNode } from 'react';
import { type Director, type View } from './director';
import { type Connection } from './network';
import { icon } from './hud';
import { front } from './album';
import type { Photo } from './moments';
import { big } from './resort';
import { peopleIn, voteTime, type Sale, type World } from './voyage';
import { balance, clock, district, item, retry, signature, tr, type Lang } from './words';
import type { Rematch } from './wire';

export type Portal={
  locale?: Lang;
  connection?:Connection;
  friend?:(language:Lang)=>Promise<boolean>;
  rooms?:ReactNode|((language:Lang)=>ReactNode);
  leave?:()=>void;
  restart?:{
    ready:boolean; voted:boolean; votes:number; humans:number;
    pick:(map:Rematch,tick:number,me:number)=>Promise<Rematch>;
    confirm:()=>Promise<boolean>;
    edit?:()=>void;
  };
};
type Props={state:View; director:Director; portal:Portal};

const paths={
  photo:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  back:'M20 12H4m7-7-7 7 7 7',
  left:'M14 5 7 12l7 7',
  right:'M10 5 17 12l-7 7',
  play:'M6 4v16l13-8Z',
  book:'M4 4c4 0 6 1 8 3 2-2 4-3 8-3v14q-5 0-8 3-3-3-8-3zM12 7v14',
  friend:'M9 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8ZM2 21a7 6 0 0 1 14 0m3-12v6m-3-3h6',
  switch:'M4 5h4l8 14h5m-4-4 4 4-4 3M4 19h4l2-4m4-6 2-4h5m-4-3 4 3-4 4',
  repeat:'M20 11a8 8 0 1 0-2 7M20 4v7h-7',
  waves:'M2 8q2 3 5 0 2 3 5 0 2 3 5 0 2 3 5 0M2 15q2 3 5 0 2 3 5 0 2 3 5 0 2 3 5 0',
  help:'M12 22a10 10 0 1 1 0-20 10 10 0 1 1 0 20ZM9 9a3 3 0 1 1 4.5 2.7Q12 12 12 14m0 3h0',
  flag:'M5 22V3h8l1 3h6v10h-8l-1-3H5',
  menu:'M5 6h14M5 12h14M5 18h14',
};
export function Icon({name}:{name:keyof typeof paths|Parameters<typeof icon>[0]}) {
  if(!(name in paths))return <i aria-hidden="true" dangerouslySetInnerHTML={{__html:icon(name as Parameters<typeof icon>[0])}}/>;
  return <i><svg viewBox="0 0 24 24" fill={name==='play'?'currentColor':'none'} stroke="currentColor"
    strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name as keyof typeof paths]}/></svg></i>;
}
function back(portal:Portal) {
  if(portal.leave)portal.leave();
  else location.assign(portal.connection?'/rooms':'/games');
}
function rooms(portal:Portal,lang:Lang){
  return typeof portal.rooms==='function'?portal.rooms(lang):portal.rooms;
}

function Adjust({state:v,director:d}:{state:View;director:Director}){
  const t=tr(v.lang);
  return <div className="bl-adjust">
    <button className="bl-pill" onClick={d.translate} aria-label={t('English','Русский')}>{t('EN','RU')}</button>
    <button className="bl-pill" onClick={d.mute} aria-label={v.muted?t('Включить звук','Sound on'):t('Выключить звук','Sound off')}>
      <Icon name={v.muted?'mute':'sound'}/></button>
  </div>;
}
function Rules({state:v,close}:{state:View;close:()=>void}){
  const t=tr(v.lang);
  const rows=[
    ['anchor',t('Спасите ломбард','Save the shop'),t('За шесть районов соберите по 84 монеты на каждого водолаза. Вдвоём вам нужно 168. Касса общая. Соберёте по 94 на каждого — у ломбарда будет золотая крыша.', 'Across six districts, earn 84 coins per diver to buy back the shop. A crew of two needs 168 in total. Reach 94 per diver for a gold roof.')],
    ['fish',t('Одна рыба на водолаза','One fish per diver'),
      t('Плыви стрелками, WASD или веди пальцем. У кольца нажми пробел или «Зацепить». Рыба надуется и потянет груз вверх. Нажми ещё раз, чтобы отцепить её даже издалека.', 'Use the arrows, WASD or drag to swim. At a ring, press Space or tap Attach. Your pufferfish inflates and lifts the find. Press again to release it from anywhere.')],
    ['ping',t('Как поднять рояль вдвоём', 'How to lift a piano together'),
      t('Зацепи один край. Когда рояль наклонится, позови напарника к другой ручке. Коснись ручки или нажми E у груза. Если рояль застрял, отцепи рыбу и подхвати его снова.', 'Hook one end. When the piano tilts, call your partner to the other grip. Tap it or press E near the piano. If it gets stuck, release your fish and hook on again.')],
    ['stroke',t('Как сдвинуть груз', 'Moving a find'),
      t('Подплыви сбоку и толкай груз. Для рывка нажми Shift или «Гребок». Сдвинь мебель с люка, чтобы открыть короткий путь. По пузырькам видно, куда несёт течение.', 'Swim into the side of a find to push it. Use Shift or Stroke for a burst. Push furniture off a hatch to open a shortcut. Bubbles show which way the water flows.')],
    ['cash',t('Что купит ломбард', 'Selling your finds'),
      t('Подведи груз снизу так, чтобы его центр попал в сетку. Мелочь стоит 2 монеты, мебель — 7. Не попал в сетку? Толкай груз вдоль поверхности. Если груз застрял, отцепи от него всех рыб. Через 6 секунд груз вернётся на место.', 'Lift the centre of a find into the net from below. Small finds pay 2 coins and furniture pays 7. Missed? Push it along the surface. If it’s stuck, release all the fish. It returns after 6 seconds.')],
    ['waves',t('Путь выбираете вместе','Decide together'),
      t('Между районами каждый голосует за путь. Плыви в левый или правый иллюминатор. При ничьей решает рулевой. Рулевой меняется после каждого района. Если открыли люк, слева струя поднимет мелочь, справа наклонит мебель.', 'Swim into the left or right porthole to vote. The skipper breaks ties. You take turns as skipper. If you opened the hatch, the left jet lifts small finds and the right jet tilts furniture.')],
  ] as const;
  return <div className="bl-panel bl-guide">
    <button autoFocus className="bl-text" onClick={close}><Icon name="back"/>{t('Назад','Back')}</button>
    <h2>{t('Правила рейса','How to play')}</h2>
    <div className="bl-lines">{rows.map(([key,title,body])=><section key={key}><Icon name={key}/>
      <div><h3>{title}</h3><p>{body}</p></div></section>)}</div>
    <button className="bl-cta" onClick={close}>{t('Понятно','Got it')}</button>
  </div>;
}

function Summary({w,lang}:{w:World;lang:Lang}) {
  return <b>{district(lang,Math.min(5,w.leg+Number(w.phase==='vote')))} · {clock(voteTime(w))} · {w.bank}/{w.goal}</b>;
}

function Home({state:v,director:d,portal:p,guide}:Props & {guide:()=>void}){
  const t=tr(v.lang);
  const [crew,pick]=useState(2);
  const [creating,request]=useState(false),[error,fail]=useState(false);
  const [newGame,setNew]=useState(false);
  const save=v.saved;
  const blocked=v.slot==='damaged';
  const ask=Boolean(save||blocked);
  const count=crew-1;
  const bots=v.lang==='ru'?(count===1?'1 бот':count+' бота'):count+(count===1?' bot':' bots');
  const launch=()=>d.begin(crew);
  async function invite(){
    if(creating)return;
    request(true);fail(false);
    try {
      if(!p.friend||!await p.friend(v.lang))location.assign('/rooms?game=bubble-loot');
    }catch{fail(true);}
    finally{request(false);}
  }
  return <>
    <div className="bl-top">
      <button className="bl-pill" onClick={()=>back(p)}><Icon name="back"/>Iva Games</button>
      {rooms(p,v.lang)}
      <Adjust state={v} director={d}/>
    </div>
    <div className="bl-home">
      <div className="bl-brand">
        <div className="bl-category"><Icon name="anchor"/>{t('КООПЕРАТИВ · 2–4','CO-OP · 2–4')}
          <span/>{t('25–30 МИН','25–30 MIN')}</div>
        <h1>{t('Всплывёт —','Bubble')}<strong>{t('продадим!','Salvage')}</strong></h1>
        <p>{t('Поднимайте находки в сетку. Выкупите ломбард до заката.', 'Lift sunken treasures into the net and buy back the shop before sunset.')}</p>
      </div>
      <div className="bl-board">
        {v.slot==='changed'&&!newGame&&<p role="status" className="bl-alert">{save?
          t('В другой вкладке рейс уже продвинулся дальше.', 'Another tab has a newer save.'):
          t('В другой вкладке рейс завершён.','The voyage ended in another tab.')}</p>}
        {save&&!newGame?<button className="bl-cta" onClick={d.resume} autoFocus><Icon name="play"/>
          <span>{t('Продолжить','Continue')}<small><Summary w={save} lang={v.lang}/></small></span></button>:<>
          {ask&&<p className="bl-alert">{blocked?t('Не удалось открыть сохранённый рейс. Заменить его новым?', 'Couldn’t open your saved voyage. Replace it with a new one?'):
            t('Новый рейс заменит сохранённый.','A new voyage replaces your saved game.')}</p>}
          <div className="bl-castoff">
            <button className="bl-cta" onClick={launch}><Icon name="play"/>{t('В рейс','Set sail')}</button>
            <button className="bl-bead" onClick={()=>pick(crew===4?2:crew+1)}
              title={t('Изменить число ботов','Change bot count')} aria-label={bots+' · '+t('Изменить число ботов','Change bot count')}>
              <Icon name="fish"/>{bots}<Icon name="right"/>
            </button>
          </div>
        </>}
        {newGame&&save?<button autoFocus className="bl-alt" onClick={()=>setNew(false)}><Icon name="back"/>{t('Оставить прежний рейс', 'Keep saved voyage')}</button>:
          <>
            <button className="bl-alt" disabled={creating} onClick={()=>void invite()}>
              <Icon name="friend"/>{creating?t('Открываю…','Opening…'):t('С другом','With a friend')}</button>
            {error&&<p role="alert" className="bl-alert">{t('Не удалось открыть комнату. Проверь «Мои комнаты».',
              'Could not open a room. Check My rooms.')}</p>}
            <div className="bl-below">
              <button className="bl-text" onClick={d.lesson}><Icon name="book"/>{t('Урок · 80 с','Lesson · 80s')}</button>
              <button className="bl-text" onClick={guide}><Icon name="help"/>{t('Правила','Rules')}</button>
              {save&&<button className="bl-text" onClick={()=>setNew(true)}><Icon name="switch"/>{t('Новый рейс','New voyage')}</button>}
            </div>
          </>}
      </div>
    </div>
  </>;
}

function Pause({state:v,director:d,portal:p,guide}:Props & {guide:()=>void}){
  const w=v.world!, t=tr(v.lang);
  return <div className="bl-panel">
    <div className="bl-head"><small>{p.connection?t('СЕТЕВОЙ РЕЙС','ONLINE VOYAGE'):t('ПАУЗА','PAUSED')}</small>
      <Adjust state={v} director={d}/></div>
    <h2>{w.lesson?t('Урок','Lesson'):district(v.lang,w.leg)}</h2>
    <p>{p.connection?t('Пока ты в меню, за тебя играет бот. Рейс продолжается.', 'A bot takes over while you’re in the menu. The voyage continues.'):
      w.lesson?t('После урока можно продолжить сохранённый рейс.', 'Your saved voyage will be waiting after the lesson.'):
      v.slot==='ok'?t('Рейс сохранён на этом устройстве.','Voyage saved on this device.'):
      v.slot==='changed'?t('В другой вкладке рейс уже продвинулся дальше.', 'Another tab has a newer save.'):
      t('Не удалось сохранить рейс.', 'Couldn’t save this voyage.')}</p>
    <div className="bl-stack">
      <button className="bl-cta" onClick={d.flip} autoFocus><Icon name="play"/>{t('Продолжить','Resume')}</button>
      {w.lesson&&<button className="bl-alt" onClick={d.lesson}><Icon name="repeat"/>{t('Повторить урок','Restart lesson')}</button>}
      {w.lesson&&<button className="bl-alt" onClick={v.saved?d.resume:()=>d.begin(2)}>{t('Пропустить и в рейс','Skip and play')}</button>}
      {!p.connection&&!w.lesson&&<button className="bl-alt" onClick={d.lesson}><Icon name="book"/>{t('Потренироваться','Try the lesson')}</button>}
      <button className="bl-alt" onClick={guide}><Icon name="help"/>{t('Правила и управление','How to play')}</button>
      {rooms(p,v.lang)}
      <button className="bl-text" onClick={()=>p.connection?back(p):d.home()}><Icon name="back"/>
        {p.connection?t('К комнатам','Rooms'):t('В меню игры','Game menu')}</button>
    </div>
  </div>;
}

function credited(w:World,lang:Lang,s:Sale,rescue:boolean) {
  return signature(w,lang,rescue?s.rescued:s.steered,!!((s.sub??0)&(rescue?1:2)));
}

function Credit({w,lang,p}:{w:World;lang:Lang;p:Photo}){
  const t=tr(lang);
  const title=p.event==='rescue'?t('Подхват','Catch'):p.event==='steer'?t('У сетки','Steered'):
    p.event==='pair'?t('Вдвоём','Together'):t('Подъём','Lift');
  const signer=(seat:number)=>signature(w,lang,seat,!!p.divers[seat][13]);
  return <span>{item(lang,p.objects[0][1])} · {title}
    <strong>{signer(p.hero)}{p.mate>=0?' & '+signer(p.mate):''}</strong></span>;
}

function Print({director,p}:{director:Director;p:Photo}) {
  const ref=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    const id=requestAnimationFrame(()=>{
      if(!ref.current)return;
      const image=director.picture(p);
      if(image)ref.current.src=image;
    });
    return ()=>cancelAnimationFrame(id);
  },[director,p]);
  return <img ref={ref} alt="" width="800" height="500" draggable={false}/>;
}

function Album({state:v,director,photo,select,back,story}:Props & {
  photo:Photo;select:(p:Photo)=>void;back:()=>void;story:boolean;
}){
  const w=v.world!,t=tr(v.lang);
  const shots=w.album!, index=shots.indexOf(photo);
  const rotate=(n:number)=>select(shots[(index+n+shots.length)%shots.length]);
  return <div className="bl-panel bl-prints" onKeyDown={e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      rotate(e.key==='ArrowRight'?1:-1);e.preventDefault();
    }
  }}>
    <div className="bl-head">
      <button className="bl-text" onClick={back} autoFocus><Icon name="back"/>
        {story?t('К журналу','Back to log'):t('К итогам','Back to results')}</button>
      <small>{index+1} / {shots.length}</small>
    </div>
    <div className="bl-print">
      <Print key={photo.tick} director={director} p={photo}/>
      <div aria-live="polite">
        <Credit w={w} lang={v.lang} p={photo}/>
        <span>{district(v.lang,photo.leg)}<b>{clock(photo.tick)}</b></span>
      </div>
    </div>
    {shots.length>1&&<div className="bl-head">
      <button className="bl-text" onClick={()=>rotate(-1)}><Icon name="left"/>{t('Назад','Previous')}</button>
      <button className="bl-text" onClick={()=>rotate(1)}>{t('Дальше','Next')}<Icon name="right"/></button>
    </div>}
  </div>;
}

function Tale({w,lang,close,select}:{w:World;lang:Lang;close:()=>void;select:(p:Photo)=>void}) {
  const t=tr(lang);
  return <div className="bl-panel bl-history">
    <button className="bl-text" onClick={close} autoFocus><Icon name="back"/>{t('К итогам','Back to results')}</button>
    <h2>{t('Бортовой журнал','Ship’s log')}</h2>
    <p>{t('Карта ','Map ')}#{w.seed} · {clock(w.tick)} · {w.bank} {t('в кассе','in the fund')}</p>
    <div className="bl-chronicle">
      {w.routeLog.map((row,i)=>{
        const photo=w.album?.find(p=>p.leg===i);
        const sales=w.sales.filter(s=>s.leg===i);
        const finds=[...new Set(sales.map(s=>s.kind))];
        return <section key={i}>
          <div className="bl-head">
            <h3>{i?row.route>0?'→ ':'← ':''}{district(lang,i)}</h3>
            <b>+{row.bank-(w.routeLog[i-1]?.bank??0)}</b>
          </div>
          <p>{finds.length?finds.map(type=>item(lang,type)+' × '+sales.filter(s=>s.kind===type).length).join(' · '):
            t('Сетка осталась пустой','The net came up empty')}</p>
          <p className="bl-stream">{!row.open?t('Люк остался закрыт','Hatch stayed closed'):
            !w.routeLog[i+1]?t('Открыли лифт','Lift opened'):
              w.routeLog[i+1].route<0?t('Дальше струя поднимет мелочь слева', 'Next up: a lift for small finds on the left'):
                t('Дальше струя наклонит мебель', 'Next up: a jet to tilt furniture')}</p>
          {sales.filter(s=>s.rescued>=0||s.steered>=0).map(s=><div className="bl-signature" key={s.id}>
            {s.rescued>=0&&<div>{item(lang,s.kind)} · {t('Подхват','Catch')} · {credited(w,lang,s,true)}</div>}
            {s.steered>=0&&<div>{item(lang,s.kind)} · {t('Довели до сетки','Guided to the net')} · {credited(w,lang,s,false)}</div>}
          </div>)}
          {photo&&<button className="bl-text" onClick={()=>select(photo)}><Icon name="photo"/>{t('Снимок','Photo')} · {clock(photo.tick)}</button>}
        </section>;
      })}
    </div>
  </div>;
}

function Finish({state:v,director:d,portal:p,story,select}:Props&{story:()=>void;select:(p:Photo)=>void}){
  const w=v.world!, {lang}=v, t=tr(lang);
  const win=w.bank>=w.goal, roof=w.bank>=w.gold;
  const [picked,choose]=useState<Rematch|undefined>(d.voted??undefined);
  const [sending,send]=useState(false),[error,warn]=useState(false);
  const r=p.restart;
  async function again(map:Rematch) {
    if(!p.connection){d.begin(w.crew.length,map==='same'?w.seed:undefined);return;}
    if(!r||sending||r.voted||!r.ready)return;
    warn(false);send(true);
    try{
      const actual=await r.pick(map,w.tick,v.me);
      d.ballot=actual;
      choose(actual);
      // If the previous response was lost, let the crew member see their
      // recorded choice before confirming a return to the water.
      if(actual!==map||!await r.confirm())warn(true);
    }catch{warn(true);}
    finally{send(false);}
  }
  if(w.lesson)return <div className="bl-panel bl-end">
    <small>{t('УРОК','LESSON')} · {clock(w.tick)}</small>
    <h2>{win?t('Лампа и рояль проданы!', 'Lamp and piano sold!'):t('Прилив закрыл сетку','The tide closed the net')}</h2>
    <p>{win?t('В кассе 9 монет. В рейсе следи за пузырьками. Они покажут, куда сносит груз.', 'You earned 9 coins. Watch the bubbles on your voyage to see which way the current runs.'):
      w.bank?t('Сначала зацепи один край рояля. Как только край поднимется, позови бота ко второму.', 'Hook one end of the piano first. When it rises, call the bot to the other end.'):
      t('Зацепи лампу. Подплыви слева и греби вправо, к сетке.', 'Hook the lamp. Swim to its left and push it right towards the net.')}</p>
    <div className="bl-stack">
      <button autoFocus className="bl-cta" onClick={v.saved?d.resume:()=>d.begin(2)}><Icon name="play"/>
        {v.saved?t('Вернуться в рейс','Continue voyage'):t('В рейс','Set sail')}</button>
      <button className="bl-alt" onClick={d.lesson}><Icon name="repeat"/>{t('Ещё раз','Try again')}</button>
      <button className="bl-text" onClick={d.home}><Icon name="back"/>{t('В меню','Menu')}</button>
    </div>
  </div>;
  const heavy=w.sales.filter(s=>big(s.kind)).length, light=w.sales.length-heavy;
  const together=w.sales.filter(s=>peopleIn(s.team)>1).length;
  const idea=retry(lang,w);
  const hold=r&&(!r.ready||r.voted||sending);
  const photo=front(w);
  const hero=w.sales.find(s=>s.rescued>=0)??w.sales.find(s=>s.steered>=0);
  return <div className="bl-panel bl-end">
    <div className="bl-head">
      <small>{t('РЕЙС','VOYAGE')} · {clock(w.tick)}</small>
      <button className="bl-text" onClick={story} autoFocus><Icon name="book"/>{t('Журнал','Log')}</button>
    </div>
    <h2>{roof?t('Золотая крыша!','A golden roof!'):win?t('Ломбард наш!','The shop is ours!'):t('Время вышло','Time’s up')}</h2>
    <div className="bl-total">
      <Icon name="cash"/><strong>{w.bank}</strong> / {w.goal}
      <span>{roof?t('Крыша от ','Roof at ')+w.gold:win?t('До золотой крыши ещё ', 'Coins to a gold roof · ')+(w.gold-w.bank):balance(lang,w)}</span>
    </div>
    <p className="bl-numbers">{w.sales.length>0&&<>{light} × 2 + {heavy} × 7 · {t('Подняли вместе ', 'Lifted together · ')}{together}/{w.sales.length}</>}
      {v.record>0&&<span>{w.sales.length?' · ':''}{t('Рекорд ','Best ')}{v.record}</span>}
      {idea&&<strong className="bl-idea">{idea}</strong>}</p>
    {photo?<button className="bl-saved bl-preview" onClick={()=>select(photo)}>
      <Print director={d} p={photo}/><Credit w={w} lang={lang} p={photo}/><Icon name="photo"/>
    </button>:hero&&<p className="bl-saved">
      <Icon name="fish"/><span>{item(lang,hero.kind)} · {hero.rescued>=0?t('Подхват','Catch'):t('У сетки','Steered')}
        <strong>{credited(w,lang,hero,hero.rescued>=0)}</strong></span></p>}
    {r&&(r.voted||r.humans>1||!idea)&&<p>{r.voted?t('Готовы к реваншу ','Ready to replay ')+r.votes+'/'+r.humans:
      r.humans>1?t('При ничьей решает голос хозяина.','The host’s vote breaks a tie.'):
        t('Тот же экипаж, новый рейс','Same crew, fresh trip')}</p>}
    {error&&<p role="alert">{t('Не удалось отправить голос. Выбери ещё раз.', 'Your vote didn’t go through. Try again.')}</p>}
    <div className="bl-stack">
      <button className="bl-cta" disabled={hold||picked==='same'} onClick={()=>void again('new')}>
        <Icon name="switch"/>{picked==='new'?'✓ ':''}{t('Новый маршрут','New route')}</button>
      <button className="bl-alt" disabled={hold||picked==='new'} onClick={()=>void again('same')}>
        <Icon name="repeat"/>{picked==='same'?'✓ ':''}{t('Повторить карту','Replay this map')}</button>
      <div className="bl-below">
        <button className="bl-text" onClick={()=>p.connection?back(p):d.home()}><Icon name="back"/>
          {p.connection?t('К комнатам','All rooms'):t('В меню','Menu')}</button>
        {r?.edit&&<button className="bl-text" disabled={!r.ready||sending} onClick={r.edit}>{t('Изменить состав','Edit crew')}</button>}
        {rooms(p,lang)}
      </div>
    </div>
  </div>;
}

export function Screens({state:v,director:d,portal:p}:Props){
  const [detail,show]=useState<''|'rules'|'story'>('');
  const t=tr(v.lang);
  const props={state:v,director:d,portal:p};
  const [photo,select]=useState<Photo>();
  const guide=()=>show('rules'),close=()=>photo?select(undefined):show('');
  const expired=v.network==='moved'||v.network==='closed';
  const unavailable=v.panel==='failed'||expired||v.lost;
  if(v.panel==='water'&&!unavailable)return null;
  let content:ReactNode;
  if(unavailable){
    content=<div className="bl-panel">
      <h2>{v.lost?t('Возвращаемся под воду…', 'Restoring the view…'):
        expired?v.network==='moved'?t('Игра открыта в другой вкладке','Playing in another tab'):
        t('Комната изменилась','Room changed'):t('Не удалось открыть игру','Unable to open the game')}</h2>
      <p>{expired?t('Вернись к комнатам, чтобы проверить рейс.','Go to Rooms to check this voyage.'):
        t('Обнови страницу. Если игра не откроется, проверь, включён ли WebGL 2 в браузере.', 'Reload the page. If the game still won’t open, check that your browser supports WebGL 2.')}</p>
      <div className="bl-stack">
        <button className="bl-cta" onClick={()=>location.reload()}>{t('Открыть здесь','Open here')}</button>
        <button className="bl-text" onClick={()=>back(p)}><Icon name="back"/>{p.connection?t('К комнатам','Rooms'):'Iva Games'}</button>
      </div>
    </div>;
  }else if(v.panel==='boot'){
    content=<div className="bl-loading">
      <Icon name="anchor"/><span role="status">{p.connection?t('Подключаемся к экипажу…','Joining the crew…'):t('Спускаем ломбард на воду…','Launching the pawnshop…')}</span>
      <button className="bl-text" onClick={()=>back(p)}><Icon name="back"/>{t('Назад','Back')}</button>
    </div>;
  }else if(photo&&v.world)content=<Album {...props} photo={photo} select={select} back={close} story={detail==='story'}/>;
  else if(detail==='rules')content=<Rules state={v} close={close}/>;
  else if(detail==='story'&&v.world)content=<Tale w={v.world} lang={v.lang} close={close} select={select}/>;
  else if(v.panel==='end')content=<Finish {...props} story={()=>show('story')} select={select}/>;
  else if(v.panel==='pause')content=<Pause {...props} guide={guide}/>;
  else content=<Home key={v.saved?.seed+'-'+v.saved?.tick} {...props} guide={guide}/>;
  const page=photo?'album':detail||v.panel;
  return <div className={'bl-overlay bl-page-'+(unavailable?'failed':page)}
    onKeyDown={e=>{
      if(e.key==='Escape'&&(detail||photo)){close();e.stopPropagation();e.preventDefault();}
    }}>{content}</div>;
}
