export function mount(root,english,cake,resume){
const T=(ru,en)=>english?en:ru
const life=new AbortController()
const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:life.signal})
const surface=root.querySelector('.surface')
const el=id=>root.getElementById(id),cv=root.querySelector('canvas'),g=cv.getContext('2d')
const pi=Math.PI,tau=2*pi,sin=Math.sin,cos=Math.cos,dist=Math.hypot,clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),pts=[T('Клубника','Strawberry'),T('Фисташка','Pistachio')]
const r=31,R=256,mid=340
// Surface centre at (340,308); 3D orthographic camera in pastry.py.
const tilt=.70, tabletop=y=>y*tilt-32
const quiet=matchMedia('(prefers-reduced-motion: reduce)')
const dessert=new Image()
dessert.src=cake
const trails=[],dents=[]
let transfer
function dent(p,speed){
 if(quiet.matches||speed<52)return
 dents.push({x:p.x,y:p.y,gain:clamp(speed/550,.15,1),t:clock})
}
function folds(){
 g.save()
 g.translate(0,-32);g.scale(1,tilt)
 g.beginPath();g.arc(0,0,R,0,tau);g.clip()
 for(const p of trails){
  const age=clock-p.t
  g.globalAlpha=clamp(1-age/1.05,0,1)*p.opacity
  ellipse(p.x+1,p.y-2,12,8,'#ad4d2ec0',p.a)
  ellipse(p.x,p.y+2,12,8,'#fff5cd',p.a)
  ellipse(p.x,p.y,11,6,'#ed974b',p.a)
 }
 for(const p of dents){
  const u=(clock-p.t)/.75
  if(u>1)continue
  const spread=9+Math.sqrt(u)*64*p.gain
  g.globalAlpha=(1-u)**2*p.gain
  ring(p.x+2,p.y-2,spread,null,'#aa4639',8)
  ring(p.x,p.y+3,spread,null,'#fffbcf',9)
  for(let i=0;i<14;i++){
   const a=tau*i/14,v=spread*(1+.18*sin(8*a))
   const x=p.x+cos(a)*v,y=p.y+sin(a)*v
   ellipse(x+4,y+2,9,6,'#a64a3275',a)
   ellipse(x,y,10,8,'#fff4cf',a)
  }
 }
 g.restore()
}

function at(x,y,f,a=0,s=1){g.save();g.translate(x,y);g.rotate(a);g.scale(s,s);f();g.restore()}
function ring(x,y,r,fill,edge,w=1){g.beginPath();g.arc(x,y,r,0,tau);ink(fill,edge,w)}
function ink(fill,edge,w=1){if(fill){g.fillStyle=fill;g.fill()}if(edge){g.lineWidth=w;g.strokeStyle=edge;g.stroke()}}
function ellipse(x,y,a,b,fill,rad=0){g.beginPath();g.ellipse(x,y,a,b,rad,0,tau);ink(fill)}
function haze(x,y,r,colors){const f=g.createRadialGradient(x-r*.28,y-r*.35,0,x,y,r);colors.forEach((v,i)=>f.addColorStop(i/(colors.length-1),v));return f}
function stroke(c,w,...points){g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(points[0],points[1]);for(let k=2;k<points.length;k+=2)g.lineTo(points[k],points[k+1]);ink(null,c,w)}
function text(t,x,y,size,color){g.fillStyle=color;g.textAlign='center';g.textBaseline='middle';g.font='bold '+size+'px Georgia';g.fillText(t,x,y)}
let seed=47
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function rosette(x,y,s,a){at(x,y,()=>{
 ring(1,2,14,'#923d3666')
 for(let j=0;j<7;j++){const b=j*tau/7;ellipse(cos(b)*7,sin(b)*7,8,4.7,haze(cos(b)*7,sin(b)*7,8,['#fffef2','#ffe1b3','#e7a47f']),b+.6)}
 ring(0,0,6,haze(0,0,6,['#fff','#ffefc6','#feccb0']));ring(0,0,2.6,'#ffe9b6')
},a,s)}
function berry(x,y,sz,a){at(x,y,()=>{
 ellipse(1,2,15,19,'#9b253866')
 g.beginPath();g.moveTo(0,-14);g.bezierCurveTo(23,-22,14,10,1,18);g.bezierCurveTo(-9,16,-24,-17,0,-14);ink(haze(0,1,19,['#ff8b76','#f7344a','#9d1138']),'#bb2545',1)
 for(let row=0;row<4;row++){for(let j=-1;j<2;j++)ellipse(j*(8-row*1.35),row*5-7,.9,1.5,'#ffec93',.25)}
 for(let j=-2;j<3;j++)ellipse(sin(j*.7)*6,-14+cos(j*.7)*4,2.5,6.5,j%2?'#258158':'#5caf64',-j*.7)
},a,sz)}
function icing(){
 ring(0,11,308,haze(0,0,310,['#4c4537','#4c4537','#001b2355']))
 ring(0,3,308,'#be894b','#ffdc99',3);ring(0,0,301,'#f1ddb4','#694432',2)
 ring(0,0,296,'#cee5db','#fffae5',5);ring(0,0,292,'#699894','#a57443',2)
 for(let i=0;i<80;i++)at(0,0,()=>ellipse(0,288,6,3,'#f9dfae'),tau*i/80)
 ring(0,5,280,'#8e1737','#783528',4);ring(0,0,276,'#c64456','#f59483',4)
 ring(0,0,R,haze(0,0,R,['#fff5ce','#ffebbb','#ffc9a1','#f5a888']),'#fff4d0',3)
 for(let i=0;i<24;i++)ring(0,0,10+i*10,null,i%3?'#ae53120c':'#fffad327',2)
 for(let i=0;i<104;i++)at(0,0,()=>ellipse(0,-247,2.7,1.3,'#d7896e'),i*tau/104)
 for(let i=0;i<145;i++){const a=rnd()*tau,d=55+Math.sqrt(rnd())*179;at(cos(a)*d,sin(a)*d,()=>{stroke('#61252033',3,-2,1,3,1);stroke(['#c8614f70','#f0a02f91','#409b8880','#fffaf6','#d85f8566'][i%5],2.7,-2,0,3,0)},rnd()*pi)}
 for(let i=0;i<48;i++){const a=i*tau/48,x=269*cos(a),y=269*sin(a);if(i%3===0)berry(x,y,1.07,a-pi/2);else{rosette(x,y,1.16,a);if(i%3===1)ring(x,y,6,haze(x,y,6,['#9e94be','#605583','#272449']))}}
 ring(0,0,60,'#ffefcc99','#b4504444',2);ring(0,0,54,null,'#b4504433',1)
 for(let i=0;i<16;i++)at(0,0,()=>ring(0,-39,1.4,'#a6493766'),i*pi/8)
}
const plate=document.createElement('canvas');plate.width=plate.height=1360
g.scale(2,2);g.translate(mid,mid);icing();plate.getContext('2d').drawImage(cv,0,0)
function cherry(x,y,s=1,angle=0){at(x,y,()=>{
 g.beginPath();g.moveTo(-2,-6);g.quadraticCurveTo(-3,-25,10,-31);ink(null,'#513b18',3);ellipse(13,-23,10,5,'#388251',.6);stroke('#8ac05d',1.8,5,-29,17,-22)
 ring(0,0,14,haze(0,0,14,['#ff9286','#fb2038','#a10834','#600830']),'#8f1725',1);ellipse(-6,-6,4.7,2.4,'#fff8ed',-.55)
},angle,s)}
// Ownership changes immediately in the simulation. The cherry travels from the
// last visible position, lags behind the hand, then settles into the topping.
function fruitPose(){
 const b=balls[owner],held=!!b
 const p=b||fruit
 const x=p.x-(held?clamp(b.vx/42,-13,13):0),y=tabletop(p.y)-(held?57:10)
 const a=held?clamp(-b.vx/500,-.68,.68):0
 if(!transfer||quiet.matches)return {x,y,a,lift:0}
 const t=clock-transfer.t, u=clamp(t/transfer.duration,0,1),v=clamp((t-transfer.duration)/.128,0,1)
 const lift=4*u*(1-u)*transfer.height+4*v*(1-v)*9
 return {x:x*u+transfer.x*(1-u),y:y*u+transfer.y*(1-u)-lift,
  a:transfer.a*(1-u)+a*u+.64*sin(u*pi)+.25*sin(v*tau)*(1-v),lift}
}
function serveCherry(){
 const p=fruitPose()
 const holder=balls[owner]
 if(!holder){
  const base=tabletop(fruit.y)
  ellipse(fruit.x,base,24+sin(clock*6)*3,15,'#fff7dd')
  ellipse(fruit.x+4,base+2,18,8,'#7c223b62')
 }else{
  ellipse(holder.x,tabletop(holder.y)-41,13,4,'#521a2880')
 }
 cherry(p.x,p.y,1.26+p.lift*.002,p.a)
}
function ball(b,t){
 const x=b.x,y=tabletop(b.y),i=b.i,c=i?'#0c8b7f':'#e13955',d=i?'#096756':'#91283d',h=i?'#a0ffe8':'#ffb3af',s=b.fall>0?Math.max(.22,Math.abs(b.fall/.37-1)):1
 const age=t-b.hit
 const weight=quiet.matches?0:b.force*Math.exp(-age*9)
 const squash=weight*cos(age*33)
 const lost=b.fall>0?sin(pi*b.fall/.74):0
 const up=quiet.matches?0:Math.max(0,weight*24*sin(age*23))
 ellipse(x+6,y+5,35*s,20*s,'#7d293737')
 ellipse(x+1,y+1,28*s,12*s,'#6f202b69')
 at(x,y-17-up+lost*43+4*squash,()=>{
  g.rotate(clamp(b.vx/1400,-.42,.42)+(!active()?.04*sin(t*4+i):0))
  g.scale(1+.22*squash,1-.23*squash)
  for(const a of [-1,1]){
   const step=sin(b.roll+a*pi*.5)
   ellipse(15*a+step*4,24-3*step,9,6,d,-a*.32)
   ellipse(15*a+step*4,23-3*step,7,4,h,-a*.32)
   ellipse(a*28,3-step*4,8,11,'#fff7df',a*.54)
  }
  ring(0,0,r,haze(0,0,r,[h,h,c,d]),'#732629',1.7)
  const bob=Math.sin(t*5+i)*1.3
  at(0,bob,()=>{
   ellipse(0,13,16,13,'#fff3c9')
   ring(0,0,19,haze(0,0,19,['#ffc99e','#ffdfb4','#ed9d79']),'#8a3234',1.2)
   ellipse(-12,6,4,2.9,'#ee7974');ellipse(12,6,4,2.9,'#ee7974')
   for(const a of [-1,1]){
    ellipse(a*7+b.vx/190,0,2.25,sin(t*4+i)>0.979?1:3.3,'#451725')
    if(sin(t*4+i)<.979)ring(a*7+b.vx/190+.65,-1.3,.8,'#fff9ef')
   }
   if(b.owner)ellipse(0,6,3,3.8,'#692336')
   else{g.beginPath();g.moveTo(-3,5);g.quadraticCurveTo(0,9,3,5);ink(null,'#762d2d',1.6)}
   if(i){g.fillStyle='#192e35';g.fillRect(-13,-28,26,17);g.fillStyle='#fdcc69';g.fillRect(-13,-18,26,4);ellipse(0,-12,20,3,'#203541');ellipse(0,-28,13,2.5,'#30505e')}
   else{for(let k=-2;k<=2;k++)rosette(k*7,-17+Math.abs(k)*2,.41,k);ring(-9,-16,3,'#ff4960');ring(7,-14,3,'#ff697d')}
   for(const a of [-1,1])ellipse(a*5,18,6,4,d,a*.36);ring(0,18,3.5,c)
  })
  ring(0,-1,r-2,null,'#fffada95',1.6);ellipse(-14,-19,10,4,'#fffcebce',-.64)
  g.beginPath();g.arc(0,0,25,.15,1);ink(null,'#fffbdd99',2.5)

 },0,s)
 if(b.cool<.12&&b.fall<=0){g.beginPath();g.ellipse(x,y,r+4,(r+4)*tilt,0,.2,pi-.2);ink(null,i?'#00a789':'#fa4954',2)}
 if(b.cool>=.12){g.beginPath();g.ellipse(x,y,r+4,(r+4)*tilt,0,-pi/2,-pi/2+tau*(1-b.cool/.98));ink(null,'#852c4590',3)}
}
function glove(x,y,a){at(x,y,()=>{
 ellipse(-5,7,23,17,'#693b3455');const c='#7e3529'
 g.beginPath();g.moveTo(-19,12);g.bezierCurveTo(-11,21,0,19,7,14);g.bezierCurveTo(29,13,24,4,18,3);g.bezierCurveTo(31,-3,23,-9,16,-7);g.bezierCurveTo(25,-15,14,-20,2,-13);g.bezierCurveTo(-1,-30,-16,-23,-17,-8);g.closePath();ink('#fff6de',c,2)
 stroke('#d4a080',2,14,4,7,4);stroke('#d4a080',2,16,-6,6,-5)
 g.fillStyle='#b02146';g.fillRect(-25,-14,10,30);stroke('#ffd579',2,-16,-13,-16,14)
},a,.95)}
function biscuit(p){at(p.x,tabletop(p.y)-7,()=>{
 ellipse(2,7,24,21,'#61272a66')
 ring(0,4,22,'#95462b');ring(0,2,22,'#fff7d1');ring(0,-2,22,haze(0,-2,22,['#fff0c1','#e9a155','#bf6836']),'#924529',1)
 for(let j=0;j<8;j++)ring(16*cos(j*pi/4),16*sin(j*pi/4)-2,1.3,'#a5482c')
 text('✦',0,0,24,'#ae4e31')
})}
const U=()=>({x:0,y:0}),hands={...U(),angle:0,stamp:0,run:0,armed:true},drag={on:false,...U()},keys=new Set()
let balls=[],fruit,particles=[],biscuits=[],round=0,mode='menu',two=false,owner=-1,score=[0,0],time=8,wait=0,lock=0,tip=0,clock=0,beep=0,shots=0,botAim=U(),botTick=0,muted=false,audio,paused=false
const active=()=>mode==='run'&&!paused
function sound(f=500,l=.12,s='sine',v=.08){if(muted||!audio||audio.state!=='running')return
 const t=audio.currentTime,o=audio.createOscillator(),a=audio.createGain();o.type=s;o.frequency.value=f;o.frequency.exponentialRampToValueAtTime(f*.6,t+l);a.gain.value=v;a.gain.exponentialRampToValueAtTime(.0001,t+l)
 o.connect(a);a.connect(audio.destination);o.start();o.stop(t+l)
}
function shower(p,n,color){for(let i=0;i<n;i++){const a=rnd()*tau,v=50+rnd()*175;particles.push({x:p.x,y:p.y,vx:cos(a)*v,vy:sin(a)*v,life:.17+rnd()*.4,size:2+rnd()*3,color})}}
function say(s,n=.8){el('cue').textContent=s;tip=n}
function scored(){score.forEach((v,i)=>el('s'+i).innerHTML=[0,1,2].map(j=>'<i class="dot '+(v>j?'on':'')+'"></i>').join(''))}
function setup(){
 balls=[0,1].map(i=>({x:(i?1:-1)*153,y:0,vx:0,vy:0,dx:i?-1:1,dy:0,i,owner:false,fall:0,cool:0,hit:-10,force:0,roll:0,trail:0}))
 owner=-1;lock=0;fruit=U();time=8;botTick=0;beep=0;tip=0;hands.armed=true;hands.run=0;drag.on=false
 biscuits=round%3===0?[]:[{x:0,y:-131},{x:0,y:131}]
 transfer=null;trails.length=dents.length=0;particles=[];scored()
}
function hold(k){
 if(owner===k)return
 const prev=fruitPose(),pass=owner!==-1
 transfer={...prev,t:clock,duration:pass?.28:.19,height:pass?67:33}
 owner=k;lock=.51
 balls.forEach(b=>b.owner=b.i===k)
 if(k>=0){sound(890+k*150,.18);shower(balls[k],13,'#f64050');say(T('Вишня у ','Cherry held by ')+(k?T('Фисташки','Pistachio'):T('Клубники','Strawberry')))}
}
function launch(b,dx,dy){
 const l=dist(dx,dy)
 if(b.cool>0||b.fall>0||l<.01||!active())return
 b.vx=clamp(b.vx*.2+dx/l*730,-760,760);b.vy=clamp(b.vy*.2+dy/l*730,-760,760);b.cool=.98
 recoil(b,510);dent(b,510);shower(b,13,'#fff5b9');sound(215,.2,'triangle',.13)
}
function cross(x,y){
 if(!active())return
 const t=performance.now(),b=balls[0],dx=x-hands.x,dy=y-hands.y,n=dist(dx,dy),h=dist(x-b.x,y-b.y),dt=t-hands.stamp
 if(dt>180||!hands.stamp){hands.run=0;hands.armed=h>60}
 else if(n>0){
  if(h>68&&!hands.armed){hands.armed=true;hands.run=0}
  hands.angle=Math.atan2(dy,dx)
  const u=clamp(((b.x-hands.x)*dx+(b.y-hands.y)*dy)/(n*n),0,1)
  const nearest=dist(hands.x+dx*u-b.x,hands.y+dy*u-b.y)
  hands.run=hands.run*Math.exp(-dt/180)+n
  if(hands.armed&&nearest<r+13&&hands.run>=27&&u>0&&n/Math.max(1,dt)>.11){
   const f=Math.max(.001,dist(b.x-hands.x,b.y-hands.y))
   launch(b,dx/n*.68+.32*(b.x-hands.x)/f,dy/n*.68+.32*(b.y-hands.y)/f)
   hands.armed=false;hands.run=0
  }
 }
 Object.assign(hands,{x,y,stamp:t})
}
function steer(b,x,y,dt){
 const l=dist(x,y)
 if(l>.001){b.dx=x/l;b.dy=y/l}
 const target=205*(b.owner?.92:1),decay=Math.exp(-dt*3.35)
 b.vx=b.vx*decay+(l>.001?b.dx*target*(1-decay):0)
 b.vy=b.vy*decay+(l>.001?b.dy*target*(1-decay):0)
}
const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
function wish(b){
 if(!b.i&&drag.on)return[drag.x-b.x,drag.y-b.y]
 return b.i?[axis('KeyD','KeyA'),axis('KeyS','KeyW')]:[axis('ArrowRight','ArrowLeft'),axis('ArrowDown','ArrowUp')]
}
function recoil(b,speed){
 if(speed<52)return
 b.hit=clock;b.force=Math.min(1,speed/530)
}
function drive(b,dt){
 b.cool=Math.max(0,b.cool-dt)
 if(b.fall>0){
  b.fall-=dt
  if(b.fall<=0){const h=b.y/l(b),w=b.x/l(b);b.x=w*187;b.y=h*187;b.vx=-w*129;b.vy=-h*129;b.dx=-w;b.dy=-h}
  return
 }
 if(b.i===1&&!two){
  const a=balls[0];botTick-=dt
  if(botTick<=0){
   const angle=clock*2.1
   const goal=b.owner?{x:-a.x*.45+cos(angle)*63,y:-a.y*.45+sin(angle)*63}:owner===0?{x:a.x+.14*a.vx,y:a.y+.14*a.vy}:fruit
   botAim={x:goal.x-b.x,y:goal.y-b.y};botTick=.12+rnd()*.11
   if(!b.owner&&owner>=0&&dist(botAim.x,botAim.y)>99&&rnd()<.17&&time<5.8)launch(b,botAim.x,botAim.y)
  }
  steer(b,botAim.x,botAim.y,dt*.81)
 }else steer(b,...wish(b),dt)
 b.x+=b.vx*dt;b.y+=b.vy*dt
 for(const p of biscuits){
  const x=b.x-p.x,y=b.y-p.y,d=dist(x,y)||1
  if(d<r+22){
   const nx=x/d,ny=y/d,v=b.vx*nx+b.vy*ny
   if(v<0){recoil(b,-v);dent({x:p.x+nx*22,y:p.y+ny*22},-v);b.vx-=1.86*v*nx;b.vy-=1.86*v*ny;sound(265,.085)}
   b.x=p.x+nx*(r+22);b.y=p.y+ny*(r+22)
  }
 }
 if(l(b)>R){
  const n=l(b);b.vx=b.vy=0;b.fall=.74;shower(b,16,'#fff1c8');sound(128,.32,'triangle')
  if(b.owner){fruit={x:b.x*136/n,y:b.y*136/n};hold(-1);say(T('Вишня упала!','Cherry dropped!'))}
 }
}
function l(p){return dist(p.x,p.y)}
function capture(k){
 const tile=document.createElement('canvas'),z=balls[k]
 tile.width=tile.height=184
 tile.setAttribute('aria-label',T('В кадре ','In the photo · ')+pts[k])
 const c=tile.getContext('2d')
 draw()
 c.drawImage(cv,(z.x+mid-68)*2,(tabletop(z.y)+mid-99)*2,272,272,0,0,184,184)
 el('album').append(tile)
 if(el('album').childElementCount>3)el('album').firstElementChild.remove()
}
function frame(dt){
 if(paused)return
 clock+=dt;tip-=dt;lock-=dt
 for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=dt*190;p.life-=dt}
 particles=particles.filter(p=>p.life>0)
 if(mode==='next'){if((wait-=dt)<=0){round++;setup();mode='run';ui();say(T('Хватай вишню!','Grab the cherry!'))};return}
 if(!active())return
 while(trails.length&&clock-trails[0].t>1.05)trails.shift()
 while(dents.length&&clock-dents[0].t>.75)dents.shift()
 for(const b of balls){
  drive(b,dt)
  if(quiet.matches||b.fall>0)continue
  const speed=dist(b.vx,b.vy)
  b.roll+=speed*dt/11
  b.trail+=speed*dt
  if(b.trail>=8){
   b.trail%=8
   trails.push({x:b.x,y:b.y,a:Math.atan2(b.vy,b.vx),opacity:clamp(speed/430,.24,.8),t:clock})
  }
 }
 const [a,b]=balls,dx=b.x-a.x,dy=b.y-a.y,d=dist(dx,dy)||1
 if(a.fall<=0&&b.fall<=0&&d<2*r){
  const nx=dx/d,ny=dy/d,q=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny
  const gap=r-d/2+.1;a.x-=gap*nx;a.y-=gap*ny;b.x+=gap*nx;b.y+=gap*ny
  if(q>0){
   recoil(a,q);recoil(b,q);dent({x:a.x+r*nx,y:a.y+r*ny},q)
   const j=.95*q+42;a.vx-=nx*j;a.vy-=ny*j;b.vx+=nx*j;b.vy+=ny*j
   if(q>60){sound(138+q*.17,.08);shower({x:a.x+r*nx,y:a.y+r*ny},6,'#ffe7ac')}
   if(lock<=0&&owner>=0)hold(1-owner)
  }
 }
 if(owner===-1){
  const order=round%2?[a,b]:[b,a]
  for(const z of order)if(z.fall<=0&&dist(z.x-fruit.x,z.y-fruit.y)<r+14){hold(z.i);break}
 }
 if(tip<=0)say(owner===-1?T('Вишня на торте','Cherry on the cake'):(owner===0?T('У Клубники','Strawberry has it'):T('У Фисташки','Pistachio has it'))+' ✦ '+(balls[0].cool>0?T('Перчатка отдыхает','Glove cooling down'):T('Перчатка готова','Glove ready')),.35)
 time=Math.max(0,time-dt)
 if(time<=3&&time>0&&Math.ceil(time)!==beep){beep=Math.ceil(time);sound(430+85*(3-beep),.11)}
 if(time===0){
  const k=owner
  if(k>=0){capture(k);score[k]++;shower(balls[k],40,'#ffcc42');scored()}
  sound(135,.09,'square',.045);sound(931,.18);shots++
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)el('flash').animate([{opacity:.76},{opacity:0}],{duration:380})
  say(k<0?T('Мимо! Переснимаем','Missed! Try again'):pts[k]+T(' в кадре! +1',' in frame! +1'),2)
  mode='next';wait=1.35;el('caption').textContent=T('Готово фото ','Photo taken · ')+shots
  if(k>=0&&score[k]>=3){mode='won';ui();el('title').textContent=pts[k]+T(' в кадре!',' in frame!');el('how').textContent=T('Счёт ','Score ')+score.join(' — ')+T('. Сыграем ещё раз?','. Play again?');say(T('Победа! ','Winner · ')+pts[k],10)}
 }
}
function draw(){
 g.clearRect(-340,-340,680,680)
 g.save()
 g.shadowColor='#040d11ad';g.shadowBlur=34;g.shadowOffsetY=20
 if(dessert.naturalWidth)g.drawImage(dessert,-340,-340,680,680)
 else{g.translate(0,-32);g.scale(1,tilt);g.drawImage(plate,-340,-340,680,680)}
 g.restore()
 folds()
 for(const p of biscuits)biscuit(p)
 for(const p of particles){g.globalAlpha=clamp(p.life*4,0,1);ellipse(p.x,tabletop(p.y)-12,p.size,p.size*.73,p.color,p.life*5)}
 g.globalAlpha=1
 for(const b of balls[0].y<=balls[1].y?balls:[balls[1],balls[0]]){
  ball(b,clock)
  if(mode==='menu'){at(b.x,tabletop(b.y)+53,()=>{g.fillStyle=b.i?'#116f67':'#b72741';g.beginPath();g.roundRect(-58,-17,116,32,14);g.fill();text(pts[b.i],0,-1,18,'#fff7dd')})}
 }
 serveCherry()
 if(active()&&hands.stamp>0&&performance.now()-hands.stamp<1650)glove(hands.x,tabletop(hands.y),hands.angle)
 if(active()&&drag.on)ring(drag.x,tabletop(drag.y),18,null,'#8e384b77',3)
 if(paused){ellipse(0,-32,R,R*tilt,'#442e3c88');text(T('Пауза','Paused'),0,0,40,'#fff2b1')}
 const t=mode==='menu'?T('Фото через 8 с','Photo in 8s'):mode==='won'?T('Финал','Final'):mode==='next'?T('Щёлк!','Snap!'):(T('Фото через ','Photo in ')+Math.ceil(time)+T(' с','s'))
 if(el('clock').textContent!==t)el('clock').textContent=t
}
function ui(){
 const play=mode==='run'||mode==='next'
 surface.classList.toggle('play',play&&!paused)
 el('buttons').hidden=play;el('pause').hidden=el('menu').hidden=!play
 el('pause').textContent=paused?T('Продолжить','Resume'):T('Пауза','Paused')
 el('keys2').hidden=!play||!two
 el('caption').textContent=!play?T('До трёх очков','First to three'):T('Фото ','Photo ')+(shots+1)+T(' · до трёх очков',' · first to three')
 el('title').textContent=play?(two?T('Вдвоём рядом','Two players'):T('Против бота','Play a bot')):T('Торт на двоих','Cake for two')
 el('how').textContent=play?T('Отбери вишню столкновением. Улетишь с торта — потеряешь её.','Bump your rival to steal the cherry. Fall off and you lose it.'):T('Коснись вишни. Удержи её до вспышки. Три удачных фото — победа.','Grab the cherry. Hold it until the flash. Three photos win.')
 if(matchMedia('(pointer:coarse)').matches){el('duo').textContent=T('Вдвоём с клавиатурой','Two with keyboard');el('keys1').innerHTML=T('<b>Клубника</b>Веди пальцем по торту. Короткий взмах даёт толчок.','<b>Strawberry</b>Drag on the cake to move. Flick to boost.')}
}
function start(v){el('album').replaceChildren();two=v;mode='run';score=[0,0];shots=0;round=0;paused=false;keys.clear();setup();ui();say(T('Хватай вишню!','Grab the cherry!'));sound(526,.15)}
function home(){el('album').replaceChildren();mode='menu';round=0;paused=false;score=[0,0];shots=0;keys.clear();setup();ui();say(T('Вишня в центре','Cherry in the middle'))}
function pause(){if(mode==='menu'||mode==='won')return;paused=!paused;keys.clear();drag.on=false;ui()}
function prime(){if(muted)return;try{audio??=new AudioContext();if(resume)resume(audio).catch(()=>{});else if(audio.state!=='running')audio.resume().catch(()=>{})}catch{ /* The game also runs without an audio device. */ }}
el('solo').onclick=()=>start(false);el('duo').onclick=()=>start(true)
el('menu').onclick=home;el('pause').onclick=pause
el('music').onclick=()=>{muted=!muted;if(!muted)prime();el('music').textContent=muted?T('♫ Звук выкл.','♫ Sound off'):T('♫ Звук вкл.','♫ Sound on');el('music').setAttribute('aria-pressed',String(!muted));sound()}
listen(document,'keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return
 prime()
 if(e.code==='Escape'&&!e.repeat){pause();return}
 if((mode==='menu'||mode==='won')&&!e.repeat){if(e.code==='Digit1'||e.code==='Digit2')start(e.code==='Digit2');return}
 if(!active()||!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','KeyW','KeyS','KeyA','KeyD','Space','ShiftLeft','ShiftRight'].includes(e.code))return
 e.preventDefault();keys.add(e.code)
 if(!e.repeat&&(e.code==='Space'||e.code.startsWith('Shift')&&two)){const b=balls[e.code==='Space'?0:1],v=wish(b);if(v[0]||v[1])launch(b,...v);else launch(b,b.dx,b.dy)}
})
listen(document,'keyup',e=>keys.delete(e.code))
function stop(){if(!paused&&['run','next'].includes(mode))pause()}
listen(window,'blur',stop);listen(document,'visibilitychange',()=>{if(document.hidden)stop()})
listen(document,'pointerdown',prime)
function xy(e){const box=cv.getBoundingClientRect();return [(e.clientX-box.left)*680/box.width-mid,((e.clientY-box.top)*680/box.height-mid+32)/tilt]}
cv.onpointermove=e=>{if(e.pointerType==='touch'){if(drag.on)[drag.x,drag.y]=xy(e)}else cross(...xy(e))}
cv.onpointerdown=e=>{
 if(!active()||!e.isPrimary)return
 cv.setPointerCapture(e.pointerId)
 if(e.pointerType==='touch'){const [x,y]=xy(e);Object.assign(drag,{on:true,x,y,x0:x,y0:y,t:performance.now()})}
}
cv.onpointerleave=()=>{hands.stamp=0;hands.run=0}
cv.onpointerup=e=>{if(drag.on&&e.isPrimary){const [x,y]=xy(e);if(performance.now()-drag.t<245&&dist(x-drag.x0,y-drag.y0)>30)launch(balls[0],x-drag.x0,y-drag.y0);drag.on=false}}
cv.onpointercancel=()=>drag.on=false
let prev=0,acc=0
let painted=-100,frameId=0
function animate(now){acc+=Math.min(.07,(now-prev)/1000);prev=now
 while(acc>=1/120){frame(1/120);acc-=1/120}
 if(active()||now-painted>=(paused||mode==='won'?125:45)){draw();painted=now}
 frameId=requestAnimationFrame(animate)
}
home();frameId=requestAnimationFrame(animate)
return ()=>{life.abort();cancelAnimationFrame(frameId);audio?.close().catch(()=>{})}
}
