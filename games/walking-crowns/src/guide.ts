import { banner, colors, families, icon, tr, words, type Language } from './emblems';
import { dist, point, pos } from './geometry';
import type { Lens } from './camera';
import { taskPoint, type Lesson } from './lesson';
import { drawMap } from './map';
import { dock, fixedHud, rect, type Bounds } from './dock';
import { HZ, price, remaining, type Point, type Valley } from './model';
import { gatePoint, LINE, nearest, network, plaza, routesFrom, sight } from './valley';

function place(node:HTMLElement,p:Point){
  node.style.transform='translate3d('+Math.round(p.x)+'px,'+Math.round(p.z)+'px,0) translate(-50%,-50%)';
}
function bearing(at:Point,lens:Lens) {
  const {width:w,height:h}=lens;
  const x=at.x-w/2,z=at.z-h/2;
  const extentX=Math.max(55,w/2-48),extentZ=Math.max(47,h/2-(h<460?72:102));
  const k=Math.max(1,Math.abs(x)/extentX,Math.abs(z)/extentZ);
  return {x:w/2+x/k,z:h/2+z/k,angle:Math.atan2(z,x),off:k>1};
}
export function guide(root:HTMLElement,lang:Language,button:HTMLElement) {
  const t=tr(lang);
  const el=document.createElement('div');
  el.className='wc-guide';
  el.innerHTML=`
    <div class="wc-atlas">
      <canvas role="img"></canvas>
      <div class="wc-atlas-title"></div>
      <div class="wc-atlas-key"></div>
    </div>
    <div class="wc-direction">${icon('gate')}<span></span><i></i></div>
    <div class="wc-end"><b></b><i></i></div>
    <div class="wc-task"><i></i></div>
    <div class="wc-preview"></div>`;
  root.appendChild(el);
  const query=(name:string)=>el.querySelector<HTMLElement>('.wc-'+name)!;
  const map=query('atlas'),key=query('atlas-key'),direction=query('direction'),tail=query('end'),task=query('task'),preview=query('preview');
  const roofs=[0,1,2].map(()=>{
    const node=document.createElement('span');
    node.className='wc-roof-sign';
    node.innerHTML='<b></b><i></i>';
    el.appendChild(node);
    return node;
  });
  const reserve=fixedHud(root);
  const notice=root.querySelector<HTMLElement>('.wc-notice')!;
  const canvas=map.querySelector('canvas')!,placeName=query('atlas-title');
  canvas.setAttribute('aria-label',t('Дома, флаги и путь к воротам','Houses, flags and route to the gate'));
  let large=false, last=-1000, lastSerial=-1, lastValue='', lastClaim=-1;
  let trace:Point[]=[];
  let gatePin:Point|undefined;
  let path:Point=point(0,0), gate:Point=point(0,0);
  function expand(value:boolean) {
    last=-1000;
    large=value;
    map.classList.toggle('wc-expanded',large);
    button.setAttribute('aria-pressed',String(large));
    button.setAttribute('aria-label',large?t('Уменьшить карту','Shrink map'):t('Увеличить карту','Enlarge map'));
  }
  function draw(w:Valley,seat:number,lens:Lens,lesson?:Lesson,badges:Bounds[]=[]) {
    const s=w.streets[seat],h=s.row[0],end=s.row[s.row.length-1];
    const value=price(s.row);
    const urgent=remaining(w)<HZ*20&&w.phase==='run';
    const leave=plaza(h);
    const showGate=!leave && (value>0||urgent);
    const {width,height}=lens;
    const update=last>w.tick||lastSerial!==w.serial||w.tick-last>=3;
    if(update){
      const route=routesFrom(w,h);
      const near=nearest(w,h,route);
      gate=gatePoint(near.gate,leave?LINE+2:LINE-.7);
      trace=[pos(h)];
      route(gate,trace);trace.push(gate);
      path=trace.slice(1).find(p=>dist(p,h)>1.05)??gate;
      if(!lesson)drawMap(canvas,w,seat,showGate||leave?trace:[],large);
      last=w.tick;lastSerial=w.serial;
    }
    map.hidden=!!lesson;
    if(large&&placeName.dataset.layout!==String(w.layout)) {
      placeName.dataset.layout=String(w.layout);
      placeName.textContent=words(lang).places[w.layout];
    }
    if(large&&w.priority!==lastClaim) {
      lastClaim=w.priority;
      key.innerHTML=icon('gate')+t(' Ворота',' Gate')+'<span></span>'+banner(lastClaim)+t(' Первый при равенстве', ' First in a tie');
    }
    const label='+'+value;
    if(label!==lastValue) {
      lastValue=label;
      direction.querySelector('span')!.textContent=label;
    }
    const waypoint=lens.project(path,dist(gate,path)>.01 ? .23 : 3.26);
    const cash=bearing(waypoint,lens);
    const hero=lens.project(h,1.58);
    if(cash.z<height*.44&&Math.abs(cash.x-width/2)<(lesson?305:185)){
      const top=lesson ? (width/height<.97?148:height>510?135:91) : (height>510?97:76);
      cash.z=Math.max(top,cash.z);
    }
    const invalidation=w.streets.map(p=>String(p.score).length).join('')+'-'+w.serial;
    const blocks=reserve(width,height,large,s.row.length,invalidation);
    const labelBox=blocks.find(b=>b.notice);
    // Keep the text available to assistive technology while the physical
    // crown or the pennant exchange occupies the same part of the screen.
    const hide=labelBox&&badges.some(b=>b.left<labelBox.right&&b.right>labelBox.left&&
      b.top<labelBox.bottom&&b.bottom>labelBox.top);
    notice.style.opacity=hide?'0':'';
    blocks.push(...badges);
    const head=lens.project(h,2.95),foot=lens.project(h,.07);
    const radius=(foot.z-head.z)*.42+4;
    blocks.push({left:hero.x-radius,right:hero.x+radius,top:head.z-3,bottom:foot.z+3});
    if(s.row.length>1){
      const last=lens.project(end,1.05);
      blocks.push(rect(last,radius*.79,radius));
    }
    const fit=dock(width,height,blocks);
    const small=width<=980||height<=605;
    direction.hidden=!showGate||lesson?.stage===2||lesson?.phase==='won';
    if(direction.hidden)gatePin=undefined;
    else {
      const pin=fit(cash,small?39:48,small?22:27,Infinity,gatePin)??cash;
      gatePin=pin;
      const moved=dist(pin,cash)>18;
      place(direction,pin);
      const angle=moved?Math.atan2(waypoint.z-pin.z,waypoint.x-pin.x):cash.angle;
      direction.style.setProperty('--angle',angle+'rad');
      direction.classList.toggle('wc-at-gate',!moved&&!cash.off&&path===gate);
    }
    direction.classList.toggle('wc-urgent',urgent);
    const atTail=bearing(lens.project(end,1.2),lens);
    tail.hidden=s.row.length<2||!atTail.off;
    if(!tail.hidden){
      const flag=String(seat)+'-'+end.family;
      if(tail.dataset.flag!==flag){
        tail.dataset.flag=flag;
        tail.style.setProperty('--owner',colors[seat]);
        tail.querySelector('b')!.innerHTML=icon(families[end.family]);
      }
      place(tail,fit(atTail,19,19)??atTail);
      tail.style.setProperty('--angle',atTail.angle+'rad');
    }
    const goal=lesson&&taskPoint(lesson);
    task.hidden=!goal||(lesson?.stage===1&&!w.free.length)||lesson?.stage===3||
      (lesson?.stage===2&&dist(h,goal)<3.54);
    if(goal&&!task.hidden) {
      const pin=bearing(lens.project(goal,.09),lens);
      task.classList.toggle('wc-off',pin.off);
      task.style.setProperty('--angle',pin.angle+'rad');
      place(task,pin);
    }
    // On leaving town empty, give a choice of nearby streets, without
    // suggesting a single "best" purchase or pointing through a river.
    let used=0;
    if(!value&&!lesson&&!large&&!urgent&&w.phase==='run') {
      const covered:number[]=[];
      const choices=w.free.filter(f=>!f.boat&&dist(h,f)<31&&sight(network(w).boxes,h,f))
        .sort((a,b)=>dist(h,a)-dist(h,b));
      for(const f of choices) {
        if(used===roofs.length||dist(h,f)>dist(h,choices[0])+4.2)break;
        const p=lens.project(f,1.3);
        if(p.x>18&&p.x<width-18&&p.z>35&&p.z<height-34)break;
        const pin=bearing(p,lens);
        if(covered.some(a=>Math.cos(pin.angle-a)>.73))continue;
        const radius=width<=640||height<=490?17:22;
        const placed=fit(pin,radius,radius,Math.min(116,height*.225));
        if(!placed) continue;
        covered.push(pin.angle);
        const item=roofs[used++];
        if(item.dataset.type!==String(f.family)) {
          item.dataset.type=String(f.family);
          item.querySelector('b')!.innerHTML=icon(families[f.family]);
        }
        item.style.setProperty('--angle',pin.angle+'rad');
        place(item,placed);
      }
    }
    for(let i=0;i<roofs.length;i++)roofs[i].hidden=i>=used;
    const next=w.next.find(p=>!p.special);
    preview.hidden=!next||!!lesson;
    if(next){
      const point=lens.project(next,1.31);
      const left=Math.max(0,Math.ceil((next.due-w.tick)/HZ));
      const pin=point.x<15||point.x>width-15||point.z<40||point.z>height-51||dist(hero,point)<58
        ? undefined : fit(point,32,20,45);
      preview.hidden=!pin;
      if(pin) {
        const name=next.family+'-'+left;
        if(preview.dataset.value!==name){
          preview.dataset.value=name;
          preview.innerHTML=icon(families[next.family])+'<b>'+left+'</b>';
        }
        place(preview,pin);
      }
    }
  }
  expand(false);
  return {draw,expand,get large(){return large;}};
}
