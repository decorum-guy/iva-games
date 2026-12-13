import {actor,seat,dist,aim,play,over,winners,lesson,start,bot,owners,MAX,Hz} from './rules.mjs'
import {artist,paint,sign,point,shotCamera} from './draw.mjs'
import {unlock,sound} from './audio.mjs'
// The same rules, animation and controls serve a standalone page and a mounted portal game.
export function mountValet(root,options={}){
const life=new AbortController()
const {signal}=life
const listen=(type,fn)=>window.addEventListener(type,fn,{signal})
const $=id=>root.getElementById(id)
const parentRoom=options.room
const standalone=root===document
const board=root.querySelector('canvas'),out=root.querySelector('output')
root.querySelector('.concierge img').src=$('coast').src
const T=(ru,en)=>english?en:ru
const saveKey='riviera.match.1', roomKey='riviera.room.1', read=k=>localStorage.getItem(k)
let english=read('riviera.lang')==='en',n=2,robots=1
let screen='menu',s,m,config,last,practice=false,attempt=false,aimed=false,busy=false,epoch=0
let stage=0,spot=-1
let code='',net,online=false,polling=false,sending=false,previewTimer,noticeTimer
if(options.lang)english=options.lang==='en'
else if(parentRoom)english=parentRoom.lang==='en'
const nodes=[...root.querySelectorAll(standalone?'body *':'.surface *')].filter(el=>!el.childElementCount&&el.textContent.includes('|')).map(el=>[el,...el.textContent.split('|')])
function lang(){
 const element=standalone?document.documentElement:root.host
 element.lang=english?'en':'ru'
 for(const group of root.querySelectorAll('g.russian,g.english')){
  group.style.display=group.classList.contains(english?'english':'russian')?'inline':'none'
 }
 document.title=T('Я на минуточку!','Just a minute!')+' · Iva Games'
 $('lang').textContent=T('EN','RU')
 $('vol').setAttribute('aria-label',T('Громкость','Volume'))
 $('robots').setAttribute('aria-label',T('Из них ботов','Of these, bots'))
 $('seats').setAttribute('aria-label',T('Всего игроков','Players including bots'))
 nodes.forEach(([el,ru,en])=>el.textContent=T(ru,en))
 settings();refresh()
}
$('lang').onclick=()=>{english=!english;localStorage.setItem('riviera.lang',english?'en':'ru');lang()}
$('vol').value=read('riviera.volume')??55
function audio(){unlock(+$('vol').value/100)}
$('vol').oninput=()=>{localStorage.setItem('riviera.volume',$('vol').value);audio();sound('tap')}
listen('pointerdown',audio)
function notice(msg){
 clearTimeout(noticeTimer);$('notice').hidden=!msg;$('notice').textContent=msg
 noticeTimer=setTimeout(()=>$('notice').hidden=true,3200)
}
function modal(html){$('content').innerHTML=html;$('modal').showModal()}
$('ok').onclick=()=>$('modal').close()
function rules(){
 modal(T(
 '<h2>Очки сразу за ход</h2><p><b>Две машины. Один пуск.</b> Когда все остановятся, получишь очки за обе свои машины, у которых знак на крыше попал в круг. Края бампера мало. Выигрывает тот, у кого больше очков. При равенстве победа общая.</p>'+
 '<p><b>Пример.</b> Твои машины на 2 и 3. Сразу получаешь +5. Даже если тебя выбьют, эти пять очков останутся у тебя. Соперник зарабатывает только в свой ход.</p>'+
 '<p>После начисления цена оплаченного места становится 1. Все остальные дорожают на 1, максимум до 5. Если ничего не двигать, кнопка «Стоять» принесёт ровно столько, сколько на ней написано.</p>'+
 '<p>В каждом круге все ходят по одному разу, всегда в одном порядке. Чемпион забирает золотой ключ!</p>'+
 '<p><b>1 / 2</b> — машина, <b>Q / E</b> — место, стрелки — угол и сила. W / S меняют силу на 25%, Shift со стрелками — точная настройка. Пробел — пуск. На телефоне коснись цели или веди пальцем.</p>'+
 '<p>Белое кольцо показывает остановку без столкновений. Красная точка — первое касание, светлая стрелка — твой отскок, оранжевая — чужой.</p>',
 '<h2>Score on your turn</h2><p><b>Two cars. One shot.</b> When the cars stop, both of your roof symbols inside circles earn the displayed amounts. A bumper on the edge is not enough. Most points wins. Ties share the key.</p>'+
 '<p><b>Example.</b> Park on 2 and 3 for +5 right away. Getting knocked off later never takes those points away. Only the player taking a turn earns points.</p>'+
 '<p>Paid spots reset to 1. Every other spot gains 1, up to 5. Hold to score the amount on the button without moving. Everyone plays once per round in the same order.</p>'+
 '<p><b>1 / 2</b> selects a car, <b>Q / E</b> picks a spot. Arrows adjust aim and power. W / S steps by 25%. Hold Shift with arrows for precision. Space launches. On mobile tap a target or drag.</p>'+
 '<p>The white ring predicts a stop with no contact. Red marks first contact. The light arrow shows your exit, orange shows theirs.</p>'))
 if(!parentRoom&&read('riviera.last.2')){
  const btn=document.createElement('button')
  btn.textContent=T('Счёт прошлой партии','Last match scores')
  btn.onclick=()=>ledger(JSON.parse(read('riviera.last.2')))
  $('content').prepend(btn)
 }
}
$('how').onclick=rules
function settings(){
 const buttons=(id,count,base,active,fn)=>{
  const box=$(id);box.replaceChildren()
  for(let i=base;i<base+count;i++){
   const btn=document.createElement('button');btn.textContent=i;btn.onclick=()=>{fn(i);settings();box.children[i-base].focus({preventScroll:true})}
   btn.classList.toggle('chosen',i===active);btn.setAttribute('aria-pressed',i===active);box.append(btn)
  }
 }
 buttons('seats',3,2,n,i=>{n=i;robots=Math.min(robots,n-1)})
 buttons('robots',n,0,robots,i=>robots=i)
 $('local').textContent=n-robots===1?(robots===1?T('Играть с ботом','Play with a bot'):T('Играть с ботами','Play with bots')):T('За одним экраном','Share a screen')
 $('friends').hidden=(!options.invite&&!$('create').hidden)||robots===0
 $('friends').textContent=n===2?T('Вдвоём на одном экране','Two players · one screen'):
  n===3?T('Втроём без ботов','Three players · no bots'):T('Вчетвером без ботов','Four players · no bots')
 $('create').textContent=n-robots===1?T('Пригласить друга','Invite a friend'):T('Ссылка для друзей','Invite by link')
 $('resume').hidden=!read(saveKey)
 if(options.invite)$('create').textContent=T('С другом по ссылке','Invite by link')
 else if(n-robots===1&&n>2)$('create').textContent=T('С другом и ботами','Friend and bots')+' · '+(n-2)
}
function show(next){
 screen=next
 if(!standalone)root.host.dataset.page=next
 for(const name of ['menu','game','lobby'])$(name).hidden=name!==next
 $('home').hidden=next==='menu'
 window.scrollTo(0,0)
}
function reset(){
 epoch++;clearTimeout(previewTimer);previewTimer=0
 practice=false;online=false;net=null;last=null;busy=false;sending=false;polling=false;attempt=false;aimed=false
 m=null;code='';notice('')
}
function home(){
 if(parentRoom)return parentRoom.exit()
 reset();history.replaceState(null,'',location.pathname);show('menu');settings()
}
$('home').onclick=home
function save(){
 if(online||practice)return
 if(over(s)){
  localStorage.setItem('riviera.last.2',JSON.stringify({cash:s.cash,ledger:s.ledger,receipts:s.receipts,n:s.n}))
  localStorage.removeItem(saveKey)
 }
 else localStorage.setItem(saveKey,JSON.stringify({s,config,last}))
}
function begin(first=0,resume=false){
 reset()
 if(!resume){config={human:n-robots};s=start(n,first)}
 else {({s,config,last}=JSON.parse(read(saveKey)));n=s.n;robots=n-config.human}
 save();show('game');ready()
}
function localMatch(allHuman){
 if(read(saveKey)&&!confirm(T('Заменить незавершённую партию?','Replace your unfinished match?')))return
 if(allHuman)robots=0
 begin()
}
$('local').onclick=()=>localMatch(false)
$('friends').onclick=()=>localMatch(true)
$('resume').onclick=()=>{
 const raw=read(saveKey)
 if(!raw)return settings()
 const saved=JSON.parse(raw),old=saved.s
 if(old.scoring!==2){
  if(!confirm(T('Теперь очки начисляются сразу. Сохраним машины и набранные очки. Незаконченный круг начнётся заново с текущего игрока. Продолжить?','Points now count right away. Keep your cars and score, and restart the current round with the current player?')))return
  localStorage.setItem('riviera.backup.1',raw)
  old.first=(old.first+Math.floor(old.turn/old.n)+old.turn%old.n)%old.n
  old.turn=old.ledger.length*old.n
  old.scoring=2;old.receipts=[];saved.last=null
  localStorage.setItem(saveKey,JSON.stringify(saved))
 }
 begin(0,true)
}
function teach(i=0){
 stage=i
 reset();practice=true;config={human:2};s=lesson(stage);show('game');ready()
}
$('lesson').onclick=()=>teach()
$('retry').onclick=()=>teach(stage)
const solved=()=>practice&&attempt&&last.after[stage]===stage
$('skip').onclick=()=>solved()&&!stage?teach(1):home()
const badge=i=>'<span class="badge" style="--team:'+paint[i]+'">'+sign[i]+'</span>'
const botSeat=i=>online?net.view.bots[i]:i>=config.human
const yours=i=>online?i===net.view.you:!botSeat(i)
function name(i){
 if(parentRoom&&!yours(i)&&!botSeat(i))return net.view.names[i].slice(0,14).replace(/[&<>]/g,c=>'&#'+c.charCodeAt(0)+';')
 if(botSeat(i))return T('Бот ','Bot ')+(i+1)
 if((online||config.human===1)&&yours(i))return T('Вы','You')
 return T('Игрок ','Player ')+(i+1)
}
function can(){
 return screen==='game'&&!busy&&!sending&&!over(s)&&yours(actor(s))&&(!practice||!attempt)
}
const draw=artist(board,redraw,options.images)
function redraw(){if(screen==='game'&&!busy)draw(s,m)}
let resizeFrame=0
const resize=new ResizeObserver(()=>{
 cancelAnimationFrame(resizeFrame)
 resizeFrame=requestAnimationFrame(redraw)
})
resize.observe(board)
function story(){
 if(!last)return ''
 const note=s.receipts.at(-1)
 if(!note)return ''
 const {player,items,pass}=note
 const reason=items.length?items.map(item=>item.value).join(' + ')+
  (items.length===2?' = '+last.paid[player]:''):T('знак вне круга','no mark in a circle')
 const label=items.length===2?reason:'+'+last.paid[player]
 const knocked=last.before.some((id,i)=>id>=0&&seat(id)!==player&&id!==last.after[i])
 return '<b>'+sign[player]+' '+label+'</b> · '+(!items.length?reason:
  pass?T('без движения','held position'):knocked?T('чужие очки остались','others keep their points'):
  T('за парковку','parked'))
}
function coaching(){
 if(!attempt){
  if(busy)return T('Кто останется в круге?','Who will stay in the circle?')
  if(stage)return T('Теперь сам. Машиной 2 забери левую четвёрку у ◆. Подбери силу.','Your turn. Take the four on the left from ◆ with car 2. Choose your power.')
  if(m?.id!==0)return T('Выбери <b>машину 1</b>. Она стоит рядом с пятёркой.','Select <b>car 1</b>. It’s right next to the five.')
  const touch=matchMedia('(pointer:coarse)').matches
  const centre=aim(s.cars[0],s.spots[0])
  if(!aimed||Math.cos(m.a-centre.a)<.999)
   return T('Сбей ◆ с пятёрки и оставь там ♥. ','Bump ◆ off the five and park ♥ there.')+
    (touch||spot>=0?T('<b>Коснись ◆ в центре.</b>','<b>Tap ◆ in the centre.</b>'):
     T('<b>Нажми E</b> или кликни по ◆ в центре.','<b>Press E</b> or click ◆ in the centre.'))
  // Show the actual result only for the guided shot. The second drill has no solver.
  if(play(s,m).after[0]===0)return T('<b>Давай!</b> ','<b>Go!</b> ')+
   (touch?T('Жми «Пуск».','Tap Launch.'):T('Нажми пробел.','Press Space.'))+
   T(' За знак в круге сразу получишь +5.',' Land in the circle for +5 now.')
  if(Math.abs(m.a-centre.a)>.012&&m.d>MAX*.7)
   return T('<b>Чуть мимо!</b> Прицелься точно в середину ◆.','<b>A bit wide!</b> Aim at the very centre of ◆.')
  return (m.d<MAX*.75?T('После удара ♥ теряет скорость. ','♥ slows down on impact. '):T('С таким разгоном проскочишь. ','That’s a little too much power. '))+
   (touch?T('<b>Выбери силу 75%.</b>','<b>Set power to 75%.</b>'):T('<b>Выставь 75%</b> клавишами W / S или кнопкой.','<b>Set 75%</b> with W / S or the button.'))
 }
 if(solved())return (stage?T('<b>Четвёрка ваша!</b> ','<b>Four claimed!</b> '):T('<b>Центр ваш!</b> ','<b>Centre won!</b> '))+
  T('Сразу +','Scored +')+last.paid[0]+T('. У ◆ +0. Очки получает только тот, кто ходил.','. ◆ gets 0. Only the active player scores.')
 if(last.car!==stage)return T('Попробуй ещё. Выбери машину ','Try again. Select car ')+(stage+1)+'.'
 if(last.returned)return T('Попробуй ещё. ◆ вернулся от борта и снова ударил ♥. Убавь силу.','Try again. ◆ came back off the rail and hit ♥ again. Reduce power.')
 if(last.direct&&last.short)return T('Попробуй ещё. После удара ♥ не докатился до круга. Добавь силы.','Try again. ♥ stopped short after the bump. Add more power.')
 return T('Попробуй ещё. Нужен прямой удар по ◆. В круге должен остаться твой знак.','Try again. Hit ◆ straight on and leave your mark in the circle.')
}
// The last hand is still visible. No extra tap to dismiss the award or to rematch.
function award(){
 const ids=winners(s), shared=ids.length>1, total=s.cash[ids[0]]
 const title=shared?T('Общая победа','Shared win'):name(ids[0])
 $('winner').innerHTML=ids.map(i=>badge(i)).join('')+'<span>'+title+'</span>'
 $('prizeTitle').textContent=T('Золотой ключ','Golden key')+' · '+total
 if($('prize').hidden){
  $('prize').hidden=false
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const palette=['#ffbf16','#f44836','#27e2d4','#fff4cc','#be60ff']
   const pieces=Array.from({length:44},(_,i)=>{
    const bit=document.createElement('i')
    bit.style.cssText='--x:'+((i*37)%101)+'%;--fly:'+((i*13)%31-15)+'cqw;--delay:'+(i%11)*.047+'s;--tone:'+palette[i%5]
    return bit
   })
   $('shower').replaceChildren(...pieces)
  }
 }
 if(!total)return T('Никто не заработал. Даже портье в шоке. В следующий раз займи круг с цифрой!','No tips for anyone. Even the porter is speechless. Try parking on a number!')
 const lastPayout=s.ledger.at(-1), previous=s.cash.map((sum,i)=>sum-lastPayout[i])
 const i=ids[0]
 if(shared)return T('У лидеров поровну. Делите ключ и требуйте реванш!','Level on tips. Share the key and demand a rematch!')
 if(previous[i]<Math.max(...previous))return T('<b>Обгон в последнем круге!</b> ','<b>Last-round comeback!</b> ')+sign[i]+' +'+lastPayout[i]
 const best=Math.max(...s.ledger.map(round=>round[i]))
 const round=s.ledger.findIndex(line=>line[i]===best)+1
 return T('Лучший заезд ','Best run for ')+sign[i]+' — <b>+'+best+'</b>'+T(' в круге № ',' in round ')+round+'.'
}
function refresh(){
 if(screen==='lobby'&&net){
  $('waiting').textContent=T('Ждём друзей','Waiting for friends')+' · '+net.joined+'/'+net.humans
  $('url').value=location.origin+location.pathname+'#'+code
 }
 if(screen!=='game')return
 const done=over(s),who=actor(s),allowed=can()
 $('round').textContent=practice?(stage?T('2/2 · Новый заезд','2/2 · Your turn'):T('1/2 · Верни пятёрку','1/2 · Reclaim the five')):done?T('Итого за ','Tips after ')+s.rounds+T(' кругов',' rounds'):T('Круг ','Round ')+(1+Math.floor(s.turn/s.n))+'/'+s.rounds+'  ·  '+T('Ход ','Turn ')+sign[who]
 const hold=owners(s).reduce((sum,id,i)=>sum+(seat(id)===who?s.spots[i].value:0),0)
 $('pass').textContent=T('Стоять +','Hold +')+hold
 $('turn').textContent=done||practice?'':T('Очки сразу · далее ','Score now · next ')+sign[(who+1)%s.n]
 $('scores').innerHTML=s.cash.map((v,i)=>{
  const delta=s.ledger.at(-1)?.[i]
  return '<div class="row '+((done?winners(s).includes(i):i===who)?'active':'')+'">'+badge(i)+'<span class="driver">'+name(i)+'</span>'+
   (!practice&&delta!=null&&delta>0?'<em>'+(v-delta)+' →</em>':'')+'<strong>'+v+'</strong>'+'</div>'
 }).join('')
 const result=done?'':story()
 const opener=matchMedia('(pointer:coarse)').matches?
  T('Коснись цифры и нажми «Пуск». Знак в круге — очки сразу.','Tap a number, then Launch. Your mark inside scores right away.'):
  T('Q / E — выбери круг. Пробел — пуск. Знак в круге даёт очки сразу.','Q / E picks a circle. Space launches. Score as soon as you park.')
 if(!done)$('prize').hidden=true
 const lead=done?award():
  busy?T('На площади…','In motion…'):!allowed?T('Целится ','Aiming ')+sign[who]:
  !s.turn?opener:T('Платят за обе машины.','Both cars can score.')
 if(!practice)$('report').innerHTML=(result?result+'<br>':'')+lead
 if(practice){
  $('skip').textContent=solved()?(stage?T('В меню','Menu'):T('Дальше ↵','Next ↵')):T('Пропустить','Skip')
  $('skip').classList.toggle('primary',solved())
 }
 $('keys').hidden=done||practice&&attempt
 $('go').textContent=matchMedia('(pointer:coarse)').matches?T('Пуск','Launch'):T('Пуск · пробел','Launch · Space')
 root.querySelectorAll('#steps button').forEach(b=>b.disabled=!allowed)
 $('practice').hidden=!practice
 $('wheel').hidden=done||practice&&attempt
 $('receipt').hidden=practice
 $('again').hidden=!done||!!parentRoom&&!parentRoom.rematch
 $('again').disabled=!!net?.voted
 if(parentRoom){
  const voted=parentRoom.voted?.()
  $('again').disabled=!!voted||parentRoom.canVote?.()===false
  $('again').textContent=voted?T('Ждём других игроков','Waiting for others'):T('Реванш','Rematch')
 }else if(net?.voted)$('again').textContent=T('Ждём реванш ','Rematch votes ')+net.votes+'/'+net.humans
 else $('again').textContent=T('Реванш','Rematch')
 for(const id of ['go','pass','force','c1','c2'])$(id).disabled=!allowed
 $('pass').hidden=practice
 if(practice)$('retry').textContent=matchMedia('(pointer:coarse)').matches?T('Заново','Retry'):T('Заново · R','Retry · R')
 if(practice)$('go').disabled=!allowed||!aimed
 updateAim()
}
function updateAim(){
 if(practice){
  const cue=coaching()
  if($('report').innerHTML!==cue)$('report').innerHTML=cue
 }
 for(let i=0;i<2;i++)$('c'+(i+1)).classList.toggle('chosen',m?.id%2===i)
 $('force').value=m?.d??1
 $('force').style.setProperty('--charge',((m?.d??0)/MAX*100)+'%')
 root.querySelectorAll('#steps button').forEach((b,i)=>b.setAttribute('aria-pressed',m?.d===MAX*(i+1)/4))
 out.textContent=m?.d?Math.round(m.d/MAX*100)+'%':'—'
 redraw()
}
function ledger(state){
 const rows=state.ledger.map((row,i)=>'<tr><td>'+(i+1)+'</td>'+row.map(v=>'<td>'+(v==null?'—':'+'+Number(v))+'</td>').join('')+'</tr>')
 const notes=state.receipts.slice().reverse().map(({turn,player,items,pass})=>{
  const msg=items.length?items.map(({car,value})=>T('машина ','car ')+Number(car)+' +'+Number(value)).join(' · '):
   T('оба знака вне кругов, +0','both marks outside, +0')
  return '<li>№'+Number(turn)+' '+badge(player)+' '+(pass?T('стоит · ','held · '):'')+msg+'</li>'
 })
 modal('<h2>'+T('Очки за ход','Points per turn')+'</h2><p>'+T('Цифра на месте — его цена до удара. Пока игрок не ходил, в таблице стоит прочерк.','Each spot pays its price before the shot. A dash means the player has yet to act.')+
  '</p><table><tr><th>№</th>'+state.cash.map((_,i)=>'<th>'+badge(i)+'</th>').join('')+'</tr>'+rows.join('')+
  '<tr><th>Σ</th>'+state.cash.map(v=>'<th>'+Number(v)+'</th>').join('')+'</tr></table>'+
  (notes.length?'<h3>'+T('Последние ходы','Recent turns')+'</h3><ul class="ledger">'+notes.join('')+'</ul>':''))
}
$('receipt').onclick=()=>ledger(s)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function ready(){
 const gen=epoch
 m=null;aimed=false;spot=practice?-1:0
 if(!over(s)&&!attempt){
  const id=actor(s)*2
  if(yours(actor(s)))m=aim(s.cars[id],practice?s.spots[2]:s.spots[0])
  else if(online)m=net.view.aim
  else{
   refresh()
   await wait(last?.paid?1650:750)
   if(gen!==epoch)return
   m=bot(s,'smart',Math.random);refresh()
   await wait(1200)
   if(gen===epoch)animate(m)
   return
  }
 }
 refresh()
 if(online&&can())preview()
}
function animate(move){
 const gen=epoch
 busy=true;m=null;refresh()
 const {motion,next,paid,before,after}=play(s,move,s.turn,true)
 const {hits,frames}=motion
 const camera=shotCamera(motion,move,matchMedia('(prefers-reduced-motion: reduce)').matches)
 let time=performance.now(),played=0
 if(!move.pass)sound('start')
 function frame(now){
  if(epoch!==gen)return
  const lens=camera(Math.max(0,(now-time)*Hz/1000))
  const {tick}=lens
  while(played<hits.length&&hits[played].tick<=tick){
   const h=hits[played++]
   if(h.impulse>60)sound(h.j<0?'rail':'car',Math.min(1,h.impulse/670))
  }
  if(tick<Math.max(28,frames.length)){
   const angles=[]
   if(!move.pass){
    const theta=s.cars[move.id].a-move.a
    const home=Math.max(0,1-(frames.length-tick)/24)
    angles[move.id]=move.a+Math.atan2(Math.sin(theta),Math.cos(theta))*home*home*(3-2*home)
   }
   draw(s,null,frames[tick]??next.cars,angles,hits.slice(0,played),tick,lens)
   requestAnimationFrame(frame);return
  }
  const bank=before.some((id,i)=>id>=0&&seat(id)!==actor(s)&&after.indexOf(id)>=0&&after.indexOf(id)!==i&&hits.some(h=>h.i===id&&h.j<0))
  last={before,after,values:s.spots.map(p=>p.value),player:actor(s),paid,pass:!!move.pass,bank}
  if(practice){
   attempt=true
   last.car=move.id
   const impact=hits.filter(h=>[h.i,h.j].includes(2)&&[h.i,h.j].includes(move.id))
   last.returned=impact.length>1&&hits.some(h=>h.i===2&&h.j<0&&h.tick<impact.at(-1).tick)
   const c=s.cars[move.id],p=s.spots[stage],end=next.cars[move.id]
   last.direct=impact.length&&Math.abs(Math.sin(move.a-aim(c,p).a))*dist(c,p)<9
   last.short=(end.x-p.x)*(c.x-p.x)+(end.y-p.y)*(c.y-p.y)>0
  }
  s=online&&net.view.revision===next.turn?net.view.state:next
  busy=false;save()
  if(over(s))sound('win')
  else if(paid?.some(Boolean))sound('coin')
  ready()
 }
 requestAnimationFrame(frame)
}
function shoot(move){
 if(!can()||!move||practice&&(!aimed||move.pass))return
 if(online)submit(move)
 else animate(move)
}
$('go').onclick=()=>shoot(m)
$('pass').onclick=()=>shoot({pass:true})
function changed(){
 aimed=true
 if(practice)$('go').disabled=false
 updateAim();preview()
}
function select(i){
 if(!can())return
 spot=0;m=aim(s.cars[actor(s)*2+i],s.spots[0]);sound('tap');updateAim();preview()
}
$('c1').onclick=()=>select(0);$('c2').onclick=()=>select(1)
$('force').oninput=()=>{if(can()){m.d=+$('force').value;changed()}}
root.querySelectorAll('#steps button').forEach((b,i)=>b.onclick=()=>{
 if(can()){m.d=MAX*(i+1)/4;changed()}
})
let drag=null
function target(e){
 if(!can()||drag!==e.pointerId)return
 const p=point(board,e),c=s.cars[m.id]
 if(dist(c,p)<9)return
 spot=s.spots.findIndex(v=>dist(v,p)<20)
 m=aim(c,s.spots[spot]??p);changed()
}
board.onpointerdown=e=>{
 if(!can()||!e.isPrimary)return
 drag=e.pointerId;board.setPointerCapture(drag)
 const p=point(board,e),own=s.cars.find(c=>seat(c.id)===actor(s)&&dist(c,p)<43)
 if(own)select(own.id%2)
 else target(e)
}
board.onpointermove=target
board.onlostpointercapture=()=>drag=null
// Some WebKit configurations reserve Tab for text controls. Arrow keys move
// between menu rows and never change a match, a save or the browser's Tab order.
function menuKeys(e){
 if(!e.key.startsWith('Arrow'))return
 const active=root.activeElement??document.body,vertical=e.key==='ArrowDown'||e.key==='ArrowUp'
 if(active===$('vol')&&!vertical)return
 const dir=e.key==='ArrowDown'||e.key==='ArrowRight'?1:-1
 const group=active.closest('#seats,#robots')
 if(group&&!vertical){
  const options=[...group.children]
  const index=(options.indexOf(active)+dir+options.length)%options.length
  options[index].click()
 }else{
  const rows=[...root.querySelectorAll('header button,header input,#setup>button,#setup .chosen')]
   .filter(el=>!el.hidden&&el.offsetWidth)
  const index=rows.indexOf(active)
  const next=index<0?(dir<0?$('lesson'):$('resume').hidden?$('local'):$('resume')):rows[(index+dir+rows.length)%rows.length]
  next.focus()
 }
 keyFocus=true
 e.preventDefault()
}
let keyFocus=false
listen('pointerdown',()=>keyFocus=false)
listen('keydown',e=>{
 if(!standalone&&document.activeElement!==root.host&&!['BODY','HTML'].includes(document.activeElement?.tagName))return
 if(e.key==='Tab'){keyFocus=true;return}
 if($('modal').open||e.altKey||e.ctrlKey||e.metaKey)return
 if(screen==='menu'){menuKeys(e);return}
 if(screen!=='game')return
 if(over(s)&&!e.repeat&&e.key==='Enter'&&!keyFocus&&!$('again').hidden){
  e.preventDefault();$('again').click();return
 }
 if(practice&&!e.repeat){
  if(e.code==='KeyR'){e.preventDefault();teach(stage);return}
  if(solved()&&e.key==='Enter'&&!keyFocus){e.preventDefault();$('skip').click();return}
 }
 if(keyFocus&&e.composedPath()[0].matches?.('button,input')&&['Space','Enter'].includes(e.code))return
 if(!['Digit1','Digit2','Numpad1','Numpad2','KeyQ','KeyE','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code))return
 if(e.composedPath()[0]===$('vol')&&keyFocus)return
 e.preventDefault()
 if(!can())return
 keyFocus=false
 if(e.code==='Space'){if(!e.repeat){audio();shoot(m)}return}
 if(e.key==='1'||e.key==='2'){select(+e.key-1);return}
 if(e.code==='KeyE'||e.code==='KeyQ'){
  const count=s.spots.length
  spot=((spot<0&&e.code==='KeyQ'?0:spot)+(e.code==='KeyE'?1:-1)+count)%count
  m=aim(s.cars[m.id],s.spots[spot]);changed();return
 }
 const a=m.a+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)*(e.shiftKey?.003:.026)
 m.a=Math.atan2(Math.sin(a),Math.cos(a))
 if(e.code==='KeyW')m.d=(Math.floor(m.d*4/MAX+.0001)+1)*MAX/4
 else if(e.code==='KeyS')m.d=(Math.ceil(m.d*4/MAX-.0001)-1)*MAX/4
 else m.d+=(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)*MAX*(e.shiftKey?.01:.05)
 m.d=Math.min(MAX,Math.max(1,m.d))
 changed()
})
$('again').onclick=()=>{
 if(parentRoom)return parentRoom.rematch?.()
 if(online)sync('again')
 else begin((s.first+1)%s.n)
}
let secret=standalone&&read(roomKey)
if(standalone&&!secret){secret=crypto.randomUUID();localStorage.setItem(roomKey,secret)}
async function call(op,command){
 if(parentRoom)return {view:await parentRoom.call(command)}
 const response=await fetch('/api/valet',{method:'POST',headers:{'Content-Type':'application/json'},
 body:JSON.stringify({secret,code,op,n,humans:Math.max(2,n-robots),command,match:net?.view?.matchId}),signal:AbortSignal.timeout(6000)})
 const data=await response.json()
 if(!response.ok)throw Error(data.error)
 return data
}
function envelope(payload){return {expectedRevision:s.turn,actionId:crypto.randomUUID(),payload}}
function preview(){
 if(!online||!can()||previewTimer)return
 previewTimer=setTimeout(()=>{
  previewTimer=0
  if(online&&can())call('move',envelope({...m,preview:true})).catch(()=>{})
 },parentRoom?450:115)
}
function accept(data){
 const previous=net?.view
 net=data
 if(data.code){
  code=data.code
  if(location.hash!=='#'+code)history.replaceState(null,'','#'+code)
 }
 const v=data.view
 if(!v){show('lobby');refresh();return}
 if(!previous||previous.matchId!==v.matchId){
  show('game');s=v.state;last=null
  if(s.turn){
   let replay=start(s.n,s.first)
   for(const move of v.moves){
    const {next,before,after,paid}=play(replay,move)
    last={before,after,values:replay.spots.map(p=>p.value),player:actor(replay),paid,pass:!!move.pass}
    replay=next
   }
  }
  ready()
 }else if(v.revision>s.turn)animate(v.moves[s.turn])
 else if(!yours(actor(s))||over(s)){
  if(JSON.stringify(m)!==JSON.stringify(v.aim)||over(s)){
   m=v.aim;refresh()
  }
 }
}
function error(e){
 if(['FULL','FORBIDDEN','NOT_FOUND'].includes(e.message)){
  home();notice(T('Комната закрыта или заполнена.','Room closed or full.'));return
 }
 notice(T('Возвращаем связь…','Reconnecting…'))
}
async function sync(op='poll',command){
 if(!online||busy)return
 if(polling){
  if(op==='again'){
   const gen=epoch
   setTimeout(()=>{if(gen===epoch&&net?.view&&over(s))sync(op)},200)
  }
  return
 }
 const gen=epoch
 polling=true
 try{
  const data=await call(op,command)
  if(gen===epoch){notice('');accept(data)}
 }catch(e){
  if(gen===epoch){
   if(op==='new'||op==='join'){home();notice(T('Не удалось войти в комнату.','Could not join this room.'))}
   else error(e)
  }
 }finally{if(gen===epoch)polling=false}
}
function connect(join=''){
 reset();online=true;code=join
 sync(parentRoom?'poll':code?'join':'new')
}
$('create').onclick=async()=>{
 if(!options.invite)return connect()
 $('create').disabled=true
 try{
  if(!await options.invite(english?'en':'ru')&&!signal.aborted){
   modal(T('<h2>С другом по ссылке</h2><p>Войди, чтобы создать комнату. Друг сможет зайти гостем.</p><a href="/login">Войти</a>',
    '<h2>Invite by link</h2><p>Sign in to host. Your friend can join as a guest.</p><a href="/login">Sign in</a>'))
  }
 }catch{if(!signal.aborted)notice(T('Не получилось открыть комнату. Попробуй ещё раз.','Could not open a room. Try again.'))}
 finally{if(!signal.aborted)$('create').disabled=false}
}
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('url').value);notice(T('Ссылка скопирована','Link copied'))}
 catch{$('url').select();notice(T('Скопируйте выделенную ссылку','Copy the selected link'))}
}
async function submit(move){
 const gen=epoch
 sending=true;refresh()
 while(polling&&gen===epoch)await wait(15)
 if(gen!==epoch)return
 if(busy||!yours(actor(s))||over(s)){sending=false;refresh();return}
 await sync('move',envelope(move))
 if(gen===epoch){sending=false;if(!busy)refresh()}
}
const timer=setInterval(()=>{if(online&&!sending&&!busy&&!polling&&(code||parentRoom)&&!(parentRoom&&s&&over(s)))sync()},parentRoom?900:320)
lang();show('menu')
if(parentRoom||standalone&&location.hash)connect(location.hash.slice(1))
if(standalone)listen('hashchange',()=>location.hash?connect(location.hash.slice(1)):home())

return {
 refresh,
 dispose(){
  epoch++;online=false
  life.abort()
  resize.disconnect()
  cancelAnimationFrame(resizeFrame)
  clearInterval(timer);clearTimeout(noticeTimer);clearTimeout(previewTimer)
 }
}
}
if(document.getElementById('coast'))mountValet(document,{room:window.frameElement?.valetPortal})
