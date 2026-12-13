import {R,Z,owners,seat,forecast,dist,Hz} from './rules.mjs'
export const paint=['#fc5147','#47caff','#ffd055','#cc91ff'],sign=['♥','◆','★','♣']
const ink='#361747',milk='#fff8dc',tau=2*Math.PI
const slope=.655, top=396-251*slope
const lift=Math.sqrt(1-slope*slope)
const smooth=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t))
// Keep the lens locked while aiming. Frame both cars on the actual tick of
// impact, then open out before handing back control. No guessed collision.
export function shotCamera(motion,move,reduce){
 const impact=motion.hits.find(h=>h.j>=0&&h.impulse>115)
 const elapsed=Math.max(28,motion.frames.length)
 if(reduce||move.pass||elapsed<45)return time=>({tick:Math.floor(time),zoom:1})
 const at=impact?.tick??elapsed*.48
 const dwell=impact?Math.min(42,impact.impulse*.055):0
 const approach=Math.max(0,at-13),reach=Math.min(elapsed,at+20)-approach
 return time=>{
  const slow=Math.max(0,Math.min(1,(time-approach)/(reach+dwell)))
  const t=time-slow*dwell
  const tick=Math.floor(t)
  const cars=motion.frames[tick]??motion.cars
  const c=cars[move.id]
  const rate=smooth(time/Math.min(49,(elapsed+dwell)*.45))*smooth((elapsed+dwell-time)/Math.min(60,(elapsed+dwell)*.48))
  // Focus the fixed point of impact, letting the rebound leave the frame
  // only as the camera pulls out. Following the faster car makes pans jerk.
  const x=impact?(impact.at.x+impact.other.x)/2:c.x
  const y=impact?(impact.at.y+impact.other.y)/2:c.y
  const strength=impact?smooth((impact.impulse-115)/650):0
  const exit=smooth((t-at-8)/Math.max(24,(elapsed-at)*.62))
  const zoom=1+rate*(.42+1.48*strength*(1-exit))
  return {tick,zoom,x,y}
 }
}
// One projection for the baked terrace, collision plane, cues and pointer.
function projection(width){
 const span=width<=530?1040:1200
 return {span,left:(1200-span)/2,up:span===1200?0:30}
}
export function point(board,e){
 const b=board.getBoundingClientRect(),v=projection(board.clientWidth)
 return {x:(e.clientX-b.left)*v.span/b.width+v.left-150,
  y:((e.clientY-b.top)*v.span*.66/b.height+v.up-top)/slope}
}
export function artist(board,redraw,images){
const assets=['court','fleet'].map(key=>{
 const image=new Image()
 image.src=images?.[key]??new URL('./'+key+'.png',import.meta.url)
 return image
})
const [floor,atlas]=assets

 for(const image of assets)image.decode().then(redraw,()=>{})
 const g=board.getContext('2d')
 const quiet=matchMedia('(prefers-reduced-motion: reduce)')
 function disk(p,r,color,edge,width=2){
  g.beginPath();g.arc(p.x,p.y,r,0,tau)
  if(color){g.fillStyle=color;g.fill()}
  if(edge){g.lineWidth=width;g.strokeStyle=edge;g.stroke()}
 }
 function label(p,str,size,c,dy=0,edge=''){
  g.fillStyle=c;g.textAlign='center';g.textBaseline='middle'
  g.font='900 '+size+'px "Arial Black","Segoe UI Symbol",Arial,sans-serif'
  if(edge){g.strokeStyle=edge;g.lineWidth=1.5;g.strokeText(str,p.x,p.y+dy)}
  g.fillText(str,p.x,p.y+dy)
 }
 function line(points,c,w){
  if(points.length<2)return
  g.beginPath();g.moveTo(points[0].x,points[0].y)
  for(const p of points.slice(1))g.lineTo(p.x,p.y)
  g.strokeStyle=c;g.lineWidth=w;g.stroke()
 }
 function glint(x,y,r,c=milk){
  g.beginPath();g.moveTo(x,y-r)
  g.quadraticCurveTo(x,y,x+r*.79,y)
  g.quadraticCurveTo(x,y,x,y+r)
  g.quadraticCurveTo(x,y,x-r*.79,y)
  g.quadraticCurveTo(x,y,x,y-r)
  g.fillStyle=c;g.fill()
 }
 function arrow(p,color){
  if(!p||(!p.u&&!p.v))return
  const a=Math.atan2(p.v,p.u)
  const tip=(r,k=0)=>({x:p.x+r*Math.cos(a+k),y:p.y+r*Math.sin(a+k)})
  for(const [w,c] of [[11,ink],[6,color]]){
   line([tip(22),tip(62)],c,w);line([tip(47,.23),tip(62),tip(47,-.23)],c,w)
  }
 }
 function sprite(col,row,x,y,side=116){
  if(!atlas.naturalWidth)return
  const size=atlas.naturalWidth/16
  g.drawImage(atlas,col*size,row*size,size,size,x-side*.5,y-side*.5,side,side)
 }
 function porter(x,y,size,phase,hue){
  const bob=Math.sin(phase)
  g.save();g.translate(x+5*Math.sin(phase*.53),y+bob*11);g.scale(size,size)
  g.rotate(.24*Math.sin(phase*.9))
  for(const s of [-1,1]){
   g.save();g.translate(24*s,0);g.scale(-s,1);g.rotate(.15+.72*Math.sin(phase*3.1))
   sprite(4,18,-21,-5,140);g.restore()
  }
  g.save();g.rotate(.18*Math.sin(phase+.7));sprite(hue,18,0,0,131);g.restore()
  glint(21,-22,5+3*bob);glint(-30,20,4-3*bob)
  g.restore()
 }
 function resort(time,mobile){
  const margin=mobile?112:70
  for(const side of [-1,1]){
   const x=600+side*(600-margin)
   porter(x,315, mobile?.62:.97,time*1.6+side,side>0?3:0)
   porter(x+side*7,532,mobile?.57:.83,time*1.95+side*2,side>0?2:1)
  }
  for(let i=0;i<16;i++){
   const x=22+(i*79)%109
   glint(i%2?x:1200-x,245+(i*73)%321,Math.max(0,6*Math.sin(time*1.6+i)))
  }
  glint(568,60,8+Math.sin(time*3)*6)
  glint(755,75,5+Math.cos(time*2.7)*4)
 }
 function coin(p,idx,time,mobile){
  g.save();g.translate(p.x,p.y)
  const q={x:0,y:0}
  const ramp=g.createLinearGradient(-24,-32,23,34)
  ramp.addColorStop(0,'#fff789');ramp.addColorStop(.4,'#ffde26');ramp.addColorStop(.87,'#ff9b0c');ramp.addColorStop(1,'#ffdd2e')
  disk({x:4,y:9},Z+4,'#7732504a')
  disk({x:0,y:5},Z+1,'#d8521c',ink,4)
  disk(q,Z,ramp,ink,3.8)
  disk(q,Z-5,null,'#fff795',3)
  disk(q,Z-8,null,'#ed8720',2)
  g.scale(1,1/slope)
  label(q,p.value,mobile?47:43,'#fff7a4',5,'#fff7a4')
  label(q,p.value,mobile?47:43,ink,2,ink)
  glint(-25,-20,9+4*Math.sin(time*2.1+idx))
  g.restore()
 }
 // Tyres, sprung body and cargo are separately lit Blender turntables.
 // Their response is sampled in simulation time, never integrated back into play.
 function suspension(c,hits,tick,launched){
  const speed=Math.hypot(c.u||0,c.v||0)
  let jump=0,squash=0,hop=0,twist=0,wobble=0
  if(launched){
   const t=tick/Hz
   jump=Math.sin(t*26)*Math.exp(-5*t)*5
   hop=Math.max(0,Math.sin(t*16))*Math.exp(-4*t)*17
  }
  for(const h of hits){
   if(h.i!==c.id&&h.j!==c.id)continue
   const age=(tick-h.tick)/Hz
   if(age>.72||age<0)continue
   const impulse=Math.min(1,h.impulse/670)
   const damp=impulse*Math.exp(-age*7)
   const aim=h.other??rail(h.at)
   const side=(h.i===c.id?1:-1)*Math.sign(aim.x-h.at.x||aim.y-h.at.y||1)
   squash+=damp*Math.cos(age*35)
   jump+=damp*10*Math.sin(age*27)
   twist+=side*damp*.23*Math.sin(age*22)
   wobble+=side*impulse*.78*Math.sin(age*24)*Math.exp(-age*5)
   // Free arc, followed by a smaller rebound on the rack.
   const T=.17+.19*impulse
   const u=age/T,v=(age-T)/(.48*T)
   hop+=impulse*37*(Math.max(0,4*u*(1-u))+.24*Math.max(0,4*v*(1-v)))
  }
  jump+=Math.min(1,speed/620)*Math.sin(tick*.41+c.id)*1.8
  if(quiet.matches)return {jump:0,squash:0,hop:0,twist:0,wobble:0}
  return {jump,squash:Math.min(1,squash),hop:Math.min(47,hop),twist,wobble}
 }
 function cab(c,a,selected,motion){
  const i=seat(c.id),color=paint[i],{jump,squash,hop,twist,wobble}=motion
  const frame=Math.round(a*32/tau),k=(frame+512)%32
  const col=k%16,row=k>>4,delta=a-frame*tau/32
  g.save();g.translate(c.x,c.y)
  const base={x:0,y:0}
  const shade=g.createRadialGradient(6,5,16,6,5,55)
  shade.addColorStop(0,'#370e3dac');shade.addColorStop(.64,'#54133673');shade.addColorStop(1,'#75204600')
  disk({x:6,y:5},56,shade)
  disk(base,R,null,selected?milk:color,3.2)
  if(selected){
   g.setLineDash([9,9]);disk(base,52,null,ink,6);disk(base,52,null,'#fffda5',3);g.setLineDash([])
  }
  g.scale(1,1/slope)
  // Both layers use z=36 in the Blender orthographic atlas. Tyres stay
  // planted at z=0 while the body rolls and the cases arc over the rack.
  g.save();g.translate(0,-lift*36);g.rotate(delta)
  sprite(col,16+row,0,0,144)
  g.restore()
  g.save()
  g.translate(0,-lift*36-jump+4*squash)
  g.rotate(delta+twist);g.scale(1+.07*squash,1-.13*squash)
  sprite(col,i*2+row,0,0,144)
  if(!atlas.naturalWidth){g.fillStyle=color;g.fillRect(-32,-22,64,44)}
  g.restore()
  const x=-30*Math.cos(a),y=-30*slope*Math.sin(a)-lift*51
  g.save();g.translate(x+Math.sin(wobble)*16,y-jump-hop)
  g.rotate(delta+wobble)
  g.shadowColor='#330f48a3';g.shadowBlur=3;g.shadowOffsetY=3
  sprite(col,8+i*2+row,0,0,144)
  g.restore()
  g.restore()
 }
 function marker(c,mobile){
  // Roof badge always projects to the physical centre even when the rack jumps.
  const i=seat(c.id),size=mobile?18:13
  g.save();g.translate(c.x,c.y);g.scale(1,1/slope)
  const p={x:0,y:0}
  disk(p,size,ink,milk,3.2)
  label(p,sign[i],mobile?28:21,paint[i],1)
  g.restore()
 }
 function smoke(x,y,r,alpha){
  g.save();g.globalAlpha=alpha
  for(const [dx,dy,w] of [[0,0,1],[.72,-.3,.72],[-.65,-.42,.58]]){
   disk({x:x+r*dx,y:y+r*dy},r*w,'#c7ade0')
   disk({x:x+r*dx,y:y+r*dy-r*.28},r*w*.94,'#fff9e7')
  }
  g.restore()
 }
 function trail(c,tick){
  const speed=Math.hypot(c.u||0,c.v||0)
  if(speed<180||quiet.matches)return
  const a=Math.atan2(c.v,c.u)
  g.save();g.translate(c.x,c.y);g.rotate(a)
  for(const s of [-1,1]){
   line([{x:-44,y:s*20},{x:-44-speed*.052,y:s*20}],'#72326651',4)
   line([{x:-44,y:s*15},{x:-35-speed*.048,y:s*15}],'#ffffe5',3)
   const t=(tick+c.id*2+9+s*6)%20/20
   smoke(-40-t*speed*.061,(21+9*t)*s,6+10*t,.85*(1-t))
  }
  g.restore()
 }
 function flash(h,tick){
  const life=(tick-h.tick)/41
  if(life>=1||life<0||h.impulse<100||quiet.matches)return
  const a=h.at,b=h.other
  const pos=b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:rail(a)
  const force=Math.min(1,h.impulse/680)
  g.save();g.translate(pos.x,pos.y)
  const r=force*(17+64*life)
  for(let j=0;j<7;j++){
   const theta=j*tau/7+.26
   const x=r*Math.cos(theta),y=r*Math.sin(theta)
   if(j%2)smoke(x,y,force*(6+13*life),1-life)
   else {g.globalAlpha=1-life;glint(x,y,force*(18-9*life),ink);glint(x,y,force*(14-8*life),'#fff454');g.globalAlpha=1}
  }
  if(life<.52){
   g.beginPath()
   for(let j=0;j<18;j++){
    const theta=j*tau/18,rad=(j%2?16:37)*force*(1-life)
    g.lineTo(rad*Math.cos(theta),rad*Math.sin(theta))
   }
   g.closePath();g.fillStyle='#ffed47';g.fill();g.strokeStyle='#e84020';g.lineWidth=4;g.stroke()
   glint(0,0,18*force)
  }
  g.restore()
 }
 function rail(at){
  return [{x:0,y:at.y},{x:900,y:at.y},{x:at.x,y:0},{x:at.x,y:600}].sort((a,b)=>dist(a,at)-dist(b,at))[0]
 }
 let last,preview,idle,frameId=0,lastTime=-100
 function idleFrame(time){
  if(!idle||!board.clientWidth||quiet.matches){frameId=0;return}
  if(time-lastTime>=50){render(...idle);lastTime=time}
  frameId=requestAnimationFrame(idleFrame)
 }
 function render(s,m,cars=s.cars,angles=[],hits=[],tick=0,lens={zoom:1}){
  const width=Math.min(2600,Math.round(board.clientWidth*window.devicePixelRatio))
  if(!width)return
  const view=projection(board.clientWidth),mobile=view.span<1200
  if(board.width!==width){board.width=width;board.height=Math.round(width*.66)}
  const time=quiet.matches?0:performance.now()/1000
  g.setTransform(width/view.span,0,0,board.height/(view.span*.66),0,0)
  g.translate(-view.left,-view.up)
  if(lens.zoom>1){
   const r=lens.zoom-1
   const shift=(pos,left,span)=>Math.max(left*r,Math.min((left+span)*r,pos*r+(pos-left-span/2)*smooth(r/1.15)))
   g.translate(-shift(150+lens.x,view.left,view.span),-shift(top+lens.y*slope-25,view.up,view.span*.66))
   g.scale(lens.zoom,lens.zoom)
  }
  g.fillStyle='#ffe1a0';g.fillRect(0,0,1200,792)
  if(floor.naturalWidth)g.drawImage(floor,0,0,1200,792)
  resort(time,mobile)
  g.translate(150,top);g.scale(1,slope)
  g.lineJoin=g.lineCap='round'
  const held=owners(s,cars)
  const contact=m&&!m.pass
  if(contact){
   const key=[s.turn,m.id,m.a,m.d].join('/')
   if(!last||last.key!==key||last.s!==s){preview=forecast(s,m);last={key,s}}
   const f=preview
   const path=[cars[m.id],...f.path]
   line(path,'#38143de0',9)
   g.setLineDash([3,14]);line(path,'#fff9e6',6);g.setLineDash([])
  }
  // Prices stay clear even if the ray crosses a second parking bay.
  s.spots.forEach((p,i)=>coin(p,i,time,mobile))
  if(contact){
   const q=preview.ghost
   const onCoin=s.spots.some(p=>dist(p,q)<20)
   if(onCoin)g.setLineDash([14,8])
   disk(q,onCoin?44:29,null,ink,6);disk(q,onCoin?44:29,null,'#fff',3)
   g.setLineDash([])
  }
  g.save();g.beginPath();g.rect(0,0,900,600);g.clip()
  for(const c of cars)trail(c,tick)
  g.restore()
  const ordered=[...cars].sort((a,b)=>a.y-b.y)
  ordered.forEach(c=>{
   const selected=contact&&m.id===c.id
   const launched=cars!==s.cars&&tick>0&&Math.hypot(c.u||0,c.v||0)>0&&!hits.some(h=>h.i===c.id||h.j===c.id)
   cab(c,angles[c.id]??(selected?m.a:c.a),selected,suspension(c,hits,tick,launched))
  })
  if(contact&&preview.contact){
   const {at,other}=preview.contact
   g.setLineDash([8,6]);disk(at,R,null,ink,3);g.setLineDash([])
   arrow(at,'#fff6bd');arrow(other,'#ff8154')
   const spot=other?{x:(at.x+other.x)/2,y:(at.y+other.y)/2}:rail(at)
   disk(spot,8,'#fff','#e9542d',4)
  }
  for(const h of hits)flash(h,tick)
  // Reprint covered prices next to the spot, away from roof marks.
  if(lens.zoom<1.32)s.spots.forEach((p,i)=>{
   if(!cars.some(c=>dist(c,p)<R+14))return
   const options=Array.from({length:16},(_,j)=>({x:p.x+65*Math.sin(j*tau/16),y:p.y-65*Math.cos(j*tau/16)}))
   const clearance=v=>Math.min(...cars.map(c=>dist(c,v)),v.y+8,608-v.y,v.x+8,908-v.x)
   const q=options.reduce((a,b)=>clearance(a)>=60||clearance(a)>=clearance(b)?a:b)
   const id=held[i],col=id>=0?paint[seat(id)]:'#fff'
   disk(p,Z,null,ink,6);disk(p,Z,null,col,3)
   line([q,{x:p.x+(q.x-p.x)*.56,y:p.y+(q.y-p.y)*.56}],ink,6)
   disk(q,mobile?27:23,'#ffd53b',ink,4)
   label(q,p.value,mobile?44:37,ink,2)
  })
  g.globalAlpha=1-smooth((lens.zoom-1.21)/.4)
  if(g.globalAlpha)for(const c of cars)marker(c,mobile)
  g.globalAlpha=1
 }
 return (...args)=>{
  idle=args.length<=2?args:null
  render(...args)
  if(idle&&!frameId&&!quiet.matches)frameId=requestAnimationFrame(idleFrame)
 }
}
