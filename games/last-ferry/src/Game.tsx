import {useEffect,useRef,useState} from 'react'
import '@fontsource/roboto-condensed/700.css'
import {H,LIMIT,RAMP,rear,step,start,mix,clamp} from './race'
import {view} from './view'
import {audio} from './audio'
import './style.css'

const mapping:Record<string,string>={ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'}
const keys=['left','right','brake','gas']
const read=(key:string)=>{try{return localStorage.getItem('iva.last-ferry.1.'+key)}catch{return null}}
function save(key:string,value:string){try{localStorage.setItem('iva.last-ferry.1.'+key,value)}catch{/* private window */}}
export default function LastFerry({lang}:{lang:'ru'|'en'}){
 const root=useRef<HTMLDivElement>(null)
 const [en,set]=useState(lang==='en')
 const t=(ru:string,eng:string)=>en?eng:ru
 useEffect(()=>{
 const el=root.current!
 const find=(s:string)=>el.querySelector<HTMLElement>('.lf-'+s)!
 const canvas=el.querySelector('canvas')!
 const g=view(canvas),sound=audio()
 let q=start(),before=start(),best=Number(read('best'))||0
 let mode='ready',lesson=false,muted=read('muted')==='1'
 let reduced=read('still')===null?matchMedia('(prefers-reduced-motion: reduce)').matches:read('still')==='1'
 let last=performance.now(),acc=0,raf=0,exit=0,corrected=false
 const held=new Map<string,string>()
 const down=(s:string)=>[...held.values()].includes(s)
 function labels(){
 find('sound').textContent=t('Звук','Sound')+(muted?' −':' +')
 find('motion').textContent=reduced?t('Спокойная камера','Steady camera'):t('Живая камера','Chase camera')
 find('best').textContent=best?t('Рекорд ','Best ')+best.toFixed(2):''
 }
 function show(next:string){
 mode=next;el.dataset.mode=next;last=performance.now()
 if(next!=='run')held.clear()
 sound.enable((next==='run'||next==='done')&&!muted)
 labels()
 }
 function reset(practice=false){
 sound.reset();lesson=practice;corrected=false;q=start();before=start();acc=exit=0
 el.dataset.lesson=String(lesson)
 show('ready')
 }
 function pause(){
 if(mode==='run')show('paused')
 else if(mode==='paused')show('run')
 }
 function press(id:string,key:string){
 if(mode==='ready'&&key==='gas')show('run')
 if(mode==='run'||mode==='ready')held.set(id,key)
 }
 function keydown(e:KeyboardEvent){
 if(e.altKey||e.ctrlKey||e.metaKey)return
 if(mapping[e.code]){e.preventDefault();if(!e.repeat)press(e.code,mapping[e.code]);return}
 if(e.repeat)return
 if(e.code==='Escape'||e.code==='KeyP')pause()
 if(e.code==='KeyR')reset(lesson)
 }
 const up=(e:KeyboardEvent)=>held.delete(e.code)
 const blur=()=>{held.clear();if(mode==='run')pause()}
 const visibility=()=>{if(document.hidden)blur()}
 window.addEventListener('keydown',keydown)
 window.addEventListener('keyup',up)
 window.addEventListener('blur',blur)
 document.addEventListener('visibilitychange',visibility)
 const pads=keys.map(key=>{
 const button=find(key)
 button.tabIndex=-1
 button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);press('#'+e.pointerId,key)}
 button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>{held.delete('#'+e.pointerId)}
 return button
 })
 find('sound').onclick=()=>{muted=!muted;save('muted',String(+muted));sound.enable(!muted&&mode==='run');labels()}
 find('motion').onclick=()=>{reduced=!reduced;save('still',String(+reduced));labels()}
 find('pause').onclick=find('resume').onclick=pause
 find('learn').onclick=()=>reset(true)
 find('skip').onclick=find('race').onclick=()=>reset()
 find('repeat').onclick=find('again').onclick=()=>reset(lesson)
 function finish(){
 const win=q.result>0
 const remaining=RAMP-rear(q.s,q.yaw)
 const skew=!win&&remaining<=0
 const success=lesson&&!q.impacts&&corrected&&q.s>=181
 find('title').textContent=lesson?(success?t('Дуга пройдена','Clean turn'):t('Попробуй ещё','Try again')):win?t('Успели!','On board!'):skew?t('Въезд под углом','Too far sideways'):t('Рампа закрыта','Ramp closed')
 find('detail').textContent=lesson?(success?t('У склада слева мокро, справа сухо.','Wet left, dry right at the warehouse.'):t('Чуть вправо у стрелок. Затем отпусти руль.','Tap right at the arrows, then release.')):win?q.finish.toFixed(2)+t(' с · запас ',' s · spare ')+(LIMIT-q.finish).toFixed(2)+t(' с',' s'):skew?t('Выровняй машину между огнями','Straighten up between the lights'):t('Не хватило ','Short by ')+Math.ceil(remaining)+t(' м',' m')
 find('reason').textContent=lesson||skew?'':(q.impacts?t('Касаний ограды · ','Rail hits · ')+q.impacts:!win?t('На прямой держи газ','Hold the throttle on the straight'):q.fork===1?t('Сухая дуга','Dry road'):t('Мокрый срез','Wet shortcut'))
 if(!lesson&&win&&(!best||q.finish<best)){
 const gain=best-q.finish
 best=q.finish;save('best',String(best))
 find('reason').textContent+=t(' · Рекорд',' · Best')+(gain>0?' −'+gain.toFixed(2):'')
 }
 exit=0;show('done')
 }
 function loop(now:number){
 const dt=clamp((now-last)*.001,0,LIMIT);last=now
 if(mode==='run'){
 acc+=dt
 const input={gas:down('gas'),brake:down('brake'),turn:+down('right')-+down('left')}
 while(acc+1e-10>=H&&mode==='run'){
 before={...q};step(q,input);acc-=H
 if(q.s>32&&input.turn>0)corrected=true
 if(q.result||lesson&&(q.impacts||q.s>=181))finish()
 }
 }
 if(mode==='done'){
 if(exit<2.85&&exit+dt>=2.85)sound.enable(false)
 exit+=dt
 }
 const txt=lesson?(q.s<34?t('Держи газ и пройди поворот без удара','Hold gas and clear the turn without a hit'):q.x>2? t('Чуть влево и отпусти газ','Tap left and lift'):q.s<140?t('Коротко вправо у стрелок','Tap right at the arrows'):t('Отпусти руль','Release steering')):mode==='ready'?t('Успей на паром за 42 с · Держи газ','Catch the ferry in 42 s · Hold gas'):q.hit>.1?t('Сбавь газ и выровняй машину','Lift and straighten up'):q.s>160&&q.s<256?t('↖ Мокрый срез    ·    Сухая дуга ↗','↖ Wet shortcut    ·    Dry road ↗'):q.warning?t('Гудок! Рампа закрывается','Horn! Ramp closing'):q.s>950?t('Между огнями','Between the lights'):''
 const setText=(id:string,text:string)=>{if(find(id).textContent!==text)find(id).textContent=text}
 setText('hint',txt)
 setText('clock',lesson?'∞':Math.max(0,LIMIT-(q.finish||q.t)).toFixed(2))
 setText('speed',String(mode==='done'?0:Math.round(q.v*3.6)))
 setText('gear','D'+q.gear)
 el.dataset.alert=String(q.warning&&!lesson&&!q.result)
 pads.forEach((p,j)=>p.classList.toggle('active',down(keys[j])))
 const f=mode==='run'?clamp(acc/H):1
 const pose={...q}
 for(const k of ['s','x','yaw','roll','pitch','spin'] as const)pose[k]=mix(before[k],q[k],f)
 g.draw(pose,mode==='paused'?0:Math.min(dt,.5),reduced,exit)
 sound.send(q,exit)
 raf=requestAnimationFrame(loop)
 }
 reset()
 raf=requestAnimationFrame(loop)
 return ()=>{cancelAnimationFrame(raf);sound.close();g.close();window.removeEventListener('blur',blur);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',up);document.removeEventListener('visibilitychange',visibility)}
 },[en])
 return <div ref={root} className="lf-root" data-mode="ready">
 <canvas/>
 <div className="lf-top"><div className="lf-dial"><strong className="lf-speed"/> {t('км/ч','km/h')} <b className="lf-gear"/></div>
 <div className="lf-time"><b className="lf-clock"/><small className="lf-best"/></div>
 <button title={t('Пауза · Esc','Pause · Esc')} className="lf-pause" aria-label={t('Пауза','Pause')}>Ⅱ</button></div>
 <div className="lf-hint"/>
 <div className="lf-home"><h1>{t('Последний паром','Last Ferry')}</h1>
 <button className="lf-learn">{t('Обучение','Practice')}</button>
 <button onClick={()=>set(!en)}>{en?'RU':'EN'}</button>
 <a href="/games">{t('К играм','Games')}</a></div>
 <button className="lf-skip">{t('К заезду','Skip')}</button>
 <div className="lf-pads">{keys.map((k,i)=><button key={k} className={'lf-'+k}>
 <span>{['←','→','↓','↑'][i]}</span> <small>{['A','D','S','W'][i]}</small>
 {i===3?t(' Газ',' Go'):i===2?t(' Тормоз',' Brake'):''}</button>)}</div>
 <div className="lf-settings"><button className="lf-sound"/><button className="lf-motion"/></div>
 <div className="lf-overlay"><section>
 <div className="lf-pausebox"><h2>{t('Пауза','Paused')}</h2><button className="primary lf-resume">{t('Продолжить','Resume')}</button><button className="lf-repeat">{t('Сначала','Restart')} · R</button></div>
 <div className="lf-result"><h2 className="lf-title"/><p className="lf-detail"/><p className="lf-reason"/>
 <button className="primary lf-again">{t('Ещё раз','Retry')} · R</button></div>
 <button className="lf-race">{t('К заезду','Race')}</button>
 <a href="/games">{t('К играм','Games')}</a></section></div>
 </div>
}
