import { clamp, HZ, length, span, type Point } from './contact';
import { big, closestNet, COOLDOWN, crossing, HALF_NET, MOUTH, type Scene } from './resort';
import { stations, WINDOW_X, WINDOW_Y } from './crossroads';
import { target } from './swimmer';
import { cargoOf, cleat, holder, type Target, type World } from './voyage';
import { contestedGrip, tr, type Lang } from './words';
import type { Lens } from './camera';
import type { Helm } from './helm';

export const paint = ['#ffbd39', '#ff7098', '#64ecc5', '#b69bff'];
const dark = '#082939', milk = '#fff7dd';
const tau = Math.PI * 2;
const font = (size: number) => '800 ' + size + 'px "Golos Text", Arial, sans-serif';
type Pen = CanvasRenderingContext2D;
type Pose = Point & {z:number};

function callsign(name: string, limit: number) {
  const letters=Array.from(name);
  return letters.length<=limit?name:letters.slice(0,limit-1).join('').trimEnd()+'…';
}

function disc(c: Pen, x: number, y: number, r: number, fill: string, ink = '', weight = 1) {
  c.beginPath(); c.arc(x, y, r, 0, tau);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (ink) { c.lineWidth = weight; c.strokeStyle = ink; c.stroke(); }
}
function capsule(c: Pen, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
}
function text(c: Pen, s: string, x: number, y: number, size: number, fill: string) {
  c.font = font(size); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = fill;
  c.fillText(s, x, y + 0.6);
}

function badge(c: Pen, x: number, y: number, r: number, seat: number) {
  const clr = paint[seat];
  c.fillStyle = clr; c.strokeStyle = dark; c.lineWidth = 2.5;
  c.beginPath();
  if (seat === 1) {
    c.moveTo(x, y - 1.26*r); c.lineTo(x + 1.24*r, y); c.lineTo(x, y + 1.26*r); c.lineTo(x - 1.24*r, y); c.closePath();
  } else if (seat === 2) {
    c.moveTo(x, y - 1.32*r); c.lineTo(x + 1.24*r, y + 0.82*r); c.lineTo(x - 1.24*r, y + 0.82*r); c.closePath();
  } else if (seat === 3) c.roundRect(x - r, y - r, r*2, r*2, r*0.32);
  else c.arc(x, y, r, 0, tau);
  c.fill(); c.stroke();
  text(c, String(seat + 1), x, y + (seat === 2 ? 1 : 0), r*1.24, dark);
}

function grip(c: Pen, p: Point, size: number, live: boolean, seat: number, highlight: boolean) {
  const {x,y} = p;
  if (live) {
    const r = size * 1.44;
    disc(c, x, y, r, '#ffef9521', dark, 4.8);
    disc(c, x, y, r, '', '#fffde1', 2.6);
    c.strokeStyle = paint[seat]; c.lineWidth = 3.4;
    for (let i = 0; i < 4; i++) {
      const t = i * Math.PI / 2;
      c.beginPath(); c.arc(x, y, r + 4, t - 0.28, t + 0.28); c.stroke();
    }
  } else if (highlight) disc(c, x, y, size * 1.42, '', '#fffbd8', 2);
  disc(c, x, y, size, '#072d3ccc', '#603f23', 2.6);
  disc(c, x, y, size * 0.84, '', '#ffcb5b', 2.8);
  c.strokeStyle = '#fffccd'; c.lineWidth = 1.7;
  c.beginPath(); c.arc(x, y, size * 0.9, Math.PI + 0.15, Math.PI * 1.64); c.stroke();
  if (live) disc(c, x, y, size * 0.33, paint[seat]);
}

type Place = Point & {key:string};

/** Keep the same live region in the DOM. Only move its paper if the camera
 * brings the mouth, our face or a grip behind it. Hold a safe alternative
 * until this message ends so the label does not chase the camera. */
function placeMessage(node:HTMLElement, rect:DOMRect, frame:DOMRect, other:DOMRect[],
  occupied:(x:number,y:number,hx:number,hy:number,keepClear:boolean)=>boolean, previous?:Place) {
  const {width:w,height:h}=rect, W=frame.width, H=frame.height;
  const last=node.style.translate||(!previous?.x&&!previous?.y)?previous:undefined;
  const homeX=rect.left-frame.left-(last?.x??0), homeY=rect.top-frame.top-(last?.y??0);
  const key=[W,H,w,h,node.textContent].join('/');
  const safe=(x:number,y:number,extra=0)=>{
    if(x<0||y<0||x+w>W||y+h>H||occupied(x+w*.5,y+h*.5,w*.5+4+extra,h*.5+5+extra,extra>0))return false;
    const left=frame.left+x, top=frame.top+y;
    return !other.some(r=>left+w+3>r.left&&left<r.right+3&&top+h+3>r.top&&top<r.bottom+3);
  };
  if(last?.key===key&&safe(homeX+last.x,homeY+last.y))return last;
  let x=0,y=0;
  if(!safe(homeX,homeY,1)){
    const pad=Math.max(10,Math.min(homeX,W-homeX-w,14)), right=W-pad-w;
    const top=W>910&&H>490?83:59;
    const bottom=H-h-(H>490?99:55);
    const rows=[homeY,top,bottom,top+h+12,bottom-h-12,(H-h)*.24,(H-h)*.76,(H-h)*.5];
    // Try the edges with some lead for movement. In tight spaces keep
    // grips, the active diver and openings ahead of decorative clearance.
    outer: for(const extra of [11,1,0]){
      // During a four-seat lift an upright chest can occupy every dock.
      // Only then check the gaps between moving objects, before falling
      // back to the original HUD position on a very small screen.
      if(!extra){
        for(let cy=10;cy<(H-h)*.5;cy+=6)rows.push(cy,H-h-cy);
      }
      for(const cy of rows)for(const cx of [pad,right,(W-w)*.5]){
        const dx=Math.round(cx-homeX),dy=Math.round(cy-homeY);
        if(!safe(homeX+dx,homeY+dy,extra))continue;
        x=dx;y=dy;
        break outer;
      }
    }
  }
  if(x||y)node.style.translate=x+'px '+y+'px';
  else if(last)node.style.removeProperty('translate');
  rect.x=frame.left+homeX+x;rect.y=frame.top+homeY+y;
  return {x,y,key};
}

export class Marks {
  private message?:Place;
  private offer?:Place;
  private ctx: Pen;
  private hits: { p: Point; target: Target; r: number }[] = [];
  focus?: Target;
  constructor(canvas: HTMLCanvasElement) {
    const pen = canvas.getContext('2d');
    if (!pen) throw Error('Canvas 2D');
    this.ctx = pen;
  }
  resize(width: number, height: number, ratio: number) {
    const c = this.ctx;
    c.canvas.width = Math.round(width * ratio); c.canvas.height = Math.round(height * ratio);
    c.setTransform(c.canvas.width/width, 0, 0, c.canvas.height/height, 0, 0);
  }
  reset() {
    this.hits.length = 0;
    this.focus = undefined;
    const c = this.ctx;
    c.clearRect(0,0,c.canvas.width,c.canvas.height);
  }
  pick(p: Point) {
    let best: Target | undefined, min = Infinity;
    for (const hit of this.hits) {
      const d = length(hit.p, p);
      if (d < hit.r && d < min) { best = hit.target; min = d; }
    }
    return best;
  }
  draw(w: World, s: Scene, me: number, lens: Lens, helm: Helm, lang: Lang, touch: boolean,
    fish: Pose[] = [], suits: Pose[] = [], layout?: (grip?:Target)=>void) {
    const c = this.ctx, W = lens.width, H = lens.height;
    const t = tr(lang);
    const small = H < 480 || W < 590;
    const safeTop = (small ? 53 : 78);
    const safeBottom = H - (touch ? 95 : small ? 40 : 72);
    const d = w.crew[me], size = clamp(lens.scale * 0.098, small ? 6.8 : 7.7, 12);
    const at = (p: Point, z = 0) => lens.project(p, z);
    this.reset();
    this.focus = w.phase==='dive'&&!d.hook&&!d.recall ? target(w,s,d,helm.axis) : undefined;
    // The label that appeared or disappeared on this frame already owns
    // its rectangle. Avoid measuring a previous receipt after a catch.
    layout?.(this.focus);
    c.lineJoin = 'round'; c.lineCap = 'round';
    // Reserve the actual control rows, including safe areas. Their layout
    // changes with the locale, pointer type and orientation.
    const root=c.canvas.parentElement;
    const base=c.canvas.getBoundingClientRect();
    const hud:DOMRect[]=[];
    let toast:HTMLElement|undefined, advice:HTMLElement|undefined;
    for(const node of root?.querySelectorAll<HTMLElement>('.bl-hud > *')??[]) {
      if(node.dataset.bl==='toast'){toast=node;continue;}
      if(node.dataset.bl==='grip'){advice=node;continue;}
      const rect=node.getBoundingClientRect();
      if(rect.width)hud.push(rect);
    }
    const covered=(x:number,y:number,hw:number,hh:number)=>hud.some(r=>
      x+hw+base.left>r.left&&x-hw+base.left<r.right&&y+hh+base.top>r.top&&y-hh+base.top<r.bottom);
    const avoid = fish.map(f=>at(f,f.z));
    const hats = suits.map(p=>at(p,p.z));
    const overSuit=(q:Point,hw:number)=>hats.some(p=>Math.abs(p.x-q.x)<hw+lens.scale*.45 &&
        Math.abs(p.y-q.y)<13+lens.scale*.56);
    const mouths=s.nets.map(x=>at({x,y:MOUTH},.3));
    const hulls = w.cargo.filter(b=>big(b.kind)).map(b=>({
      p:at(b,.49),c:Math.cos(b.a),s:Math.sin(b.a),
      x:(b.hx+.04)*lens.scale, y:(b.hy+.07)*lens.scale,
    }));
    const overHull=(q:Point,hw:number,hh:number)=>hulls.some(v=>{
      const x=q.x-v.p.x,y=q.y-v.p.y, ax=Math.abs(v.c), ay=Math.abs(v.s);
      return Math.abs(x)<v.x*ax+v.y*ay+hw && Math.abs(y)<v.x*ay+v.y*ax+hh &&
        Math.abs(x*v.c-y*v.s)<v.x+ax*hw+ay*hh && Math.abs(x*v.s+y*v.c)<v.y+ay*hw+ax*hh;
    });
    if((toast?.textContent||advice?.textContent)&&w.phase==='dive'){
      const handles:Point[]=[];
      for(const b of w.cargo){
        for(let h=0;h<=Number(big(b.kind));h++)handles.push(at(cleat(b,h),big(b.kind)?.67:.41));
      }
      const occupied=(x:number,y:number,hx:number,hy:number,keepClear:boolean)=>{
        const covers=(p:Point,r:number,u=r)=>Math.abs(p.x-x)<hx+r&&Math.abs(p.y-y)<hy+u;
        return mouths.some(p=>covers(p,lens.scale*1.52,lens.scale*.32))||
          covers(hats[me]??at(d,.72),lens.scale*.4,lens.scale*.49)||
          handles.some(p=>covers(p,size*1.4+3))||
          !!(avoid[me]&&covers(avoid[me],lens.scale*(d.hook?.42:.23)))||
          !!(helm.pad?.moved&&covers(helm.pad.home,49))||
          (keepClear&&(overHull({x,y},hx,hy)||hats.some(p=>covers(p,lens.scale*.44,lens.scale*.54))||
            avoid.some((p,i)=>covers(p,lens.scale*(w.crew[i]?.hook?.57:.32)))));
      };
      const place=(node?:HTMLElement,previous?:Place)=>{
        if(!node?.textContent){
          if(node?.style.translate)node.style.removeProperty('translate');
          return;
        }
        const box=node.getBoundingClientRect();
        const value=placeMessage(node,box,base,hud,occupied,previous);
        hud.push(box);
        return value;
      };
      this.message=place(toast,this.message);
      this.offer=place(advice,this.offer);
    }else{
      if(toast?.style.translate)toast.style.removeProperty('translate');
      if(advice?.style.translate)advice.style.removeProperty('translate');
      this.offer=this.message=undefined;
      if(toast?.textContent)hud.push(toast.getBoundingClientRect());
    }
    const overMouth=(q:Point,hw:number)=>mouths.some(p=>
      Math.abs(p.x-q.x)<hw+lens.scale*HALF_NET+4 && Math.abs(p.y-q.y)<17+lens.scale*.18);
    const inWater=(q:Point,hw:number)=>overHull(q,hw,12) ||
      avoid.some((f,i)=>Math.abs(q.x-f.x)<hw+lens.scale*(w.crew[i]?.hook?.54:.32) &&
      Math.abs(q.y-f.y)<13+lens.scale*(w.crew[i]?.hook?.49:.27));
    const used: {x:number;y:number;half:number}[] = [];
    const marked=(x:number,y:number,hw:number)=>used.some(p=>Math.abs(p.x-x)<hw+p.half+7&&Math.abs(p.y-y)<28);
    const indicator = (q: Point, name: string, color: string, seat = -1, force = false) => {
      if (!force && q.x > 4 && q.x < W - 4 && q.y >= 16 && q.y <= H-15 && !covered(q.x,q.y,9,13)) return;
      c.font=font(small?11:12);
      const half = clamp(c.measureText(name).width*.5 + (seat >= 0 ? 21 : 11), 24, 80);
      const min = half + 17, max = W - half - 17;
      // Trace a ray to the edge of the frame. A lead below the player
      // should not turn into a left arrow just because the phone is narrow.
      const kx=Math.abs(q.x-W/2)/(W/2-min),ky=Math.abs(q.y-H/2)/(H/2-24);
      const k=Math.max(1,kx,ky);
      const x = clamp(W/2+(q.x-W/2)/k, min, max);
      const lateral = kx>ky;
      const sx=q.x<W/2?-1:1;
      const sy=q.y<H/2?1:-1;
      const edge=sy===1?30:H-30;
      const tipX=lateral?sx*(half+7):0, tipY=lateral?0:-sy*19;
      const options:Point[]=[];
      if(lateral) {
        const first=clamp(H/2+(q.y-H/2)/k,23,H-23);
        for(let i=0;i<9;i++){
          for(const side of [sy,-sy])options.push({x,y:first+i*31*side});
        }
      }else{
        for(const offset of [0,37,-37,74,-74,112,-112,154,-154]) {
          options.push({x:x+offset,y:edge},{x:x+offset,y:sy===1?safeTop+30:safeBottom-32});
        }
      }
      // Test both the capsule and its pointer. A control bar may otherwise
      // hide just the arrowhead even when all of the text is readable.
      const fitsHere=(p:Point)=>{
        if(p.x<min||p.x>max||p.y<=16||p.y>=H-16)return false;
        const tip={x:p.x+tipX,y:p.y+tipY};
        if((lateral?sx*(q.x-tip.x):sy*(tip.y-q.y))<0)return false;
        return !covered(p.x,p.y,half+5,16)&&!covered(tip.x,tip.y,10,10)&&
          !marked(p.x,p.y,half)&&!marked(tip.x,tip.y,9)&&
          !overMouth(p,half)&&!overMouth(tip,9)&&
          !this.hits.some(f=>Math.abs(f.p.x-p.x)<half+15&&Math.abs(f.p.y-p.y)<32 ||
            Math.abs(f.p.x-tip.x)<24&&Math.abs(f.p.y-tip.y)<24);
      };
      const fits=options.filter(fitsHere);
      if(!fits.length) {
        // With the top rail busy, look along the very ends and then one
        // line inwards. Don't put an arrow on the far side of its target.
        const inset=sy===1?safeTop+30:safeBottom-32;
        const across=lateral?x-sx*38:x;
        for(let i=0;i<2&&!fits.length;i++){
          const strip:Point[]=[];
          if(lateral){
            const cx=across-sx*i*31;
            for(let y=21;y<H-16;y+=19)strip.push({x:cx,y});
          }else{
            for(let cx=min;cx<=max;cx+=18)
              strip.push({x:cx,y:i?inset+sy*33:inset},{x:cx,y:edge});
          }
          fits.push(...strip.filter(fitsHere).sort((a,b)=>lateral?
            Math.abs(a.y-q.y)-Math.abs(b.y-q.y):Math.abs(a.x-q.x)-Math.abs(b.x-q.x)));
        }
      }
      const chosen=fits.find(p=>!inWater(p,half)&&!overSuit(p,half))??fits.find(p=>!overSuit(p,half))??fits[0];
      if(!chosen)return;
      const {x:ax,y}=chosen;
      used.push({ x: ax, y, half },{x:ax+tipX,y:y+tipY,half:9});
      c.save(); c.translate(ax,y);
      const dx=q.x-ax-tipX,dy=q.y-y-tipY;
      c.save(); c.translate(tipX,tipY);
      // Keep the whole arrowhead outside the label, even on a diagonal.
      // Its dark outline separates it from opposing currents in the water.
      c.rotate(dx*dx+dy*dy<1?Math.atan2(tipY,tipX):Math.atan2(dy,dx));
      c.beginPath(); c.moveTo(6,0); c.lineTo(-1,-5.2); c.lineTo(-1,-1.7);
      c.lineTo(-5.5,-1.7); c.lineTo(-5.5,1.7); c.lineTo(-1,1.7); c.lineTo(-1,5.2);
      c.closePath(); c.lineJoin='round'; c.strokeStyle=dark; c.lineWidth=4;
      c.stroke(); c.fillStyle = color; c.fill(); c.restore();
      capsule(c, -half, -12, half*2, 24, 12, '#052335ec');
      if (seat >= 0) badge(c, -half+12, 0, 9.5, seat);
      text(c, name, seat >= 0 ? 9 : 0, 0, small ? 11 : 12, color);
      c.restore();
    };
    if (w.phase === 'dive') {
      const hand = this.focus;
      const race = contestedGrip(w,me);
      let spare:Point|undefined;
      const held = d.hook && cargoOf(w, d.hook.id);
      const notices:{at:Point;hx:number;hy:number;still:number;heavy:boolean}[]=[];
      let visible = 0;
      const seenTypes=new Set<boolean>();
      const urgent = !w.lesson && (w.bank < w.goal || w.bank < w.gold);
      const need = (w.bank < w.goal ? w.goal : w.gold) - w.bank;
      const last = urgent && w.leg === 5 && need > 0 && need <= 12;
      for (const b of w.cargo) {
        const age = w.tick - b.born;
        if (age < 12) continue;
        const middle = at(b, 0.38);
        const inside = middle.x > 0 && middle.x < W && middle.y > safeTop && middle.y < safeBottom;
        if (inside) {visible++;seenTypes.add(big(b.kind));}
        if (middle.x < -220 || middle.x > W + 220 || middle.y < -200 || middle.y > H + 200) continue;
        const heavy = big(b.kind);
        this.hits.push({p:middle, r:Math.max(31, lens.scale * (heavy ? 0.87 : 0.55)), target:{ id:b.id, hand:0 }});
        for (let h=0;h<=Number(heavy);h++) {
          const p = at(cleat(b, h), heavy ? 0.67 : 0.41);
          this.hits.push({p, r:Math.max(33, lens.scale * (heavy ? 0.91 : 0.4)), target:{id:b.id,hand:h}});
          const owner = holder(w, b.id, h);
          const preview = hand?.id === b.id && h === hand.hand;
          if (owner) badge(c, p.x, p.y, size, owner.seat);
          else {
            grip(c, p, size, preview, me, last);
            if (race?.cargo===b.id && race.size===h) spare=p;
          }
        }
        // A brief pause at the apex of a throw is not a return countdown.
        const waiting=b.still>=HZ/5?b.still:0;
        if((waiting||last&&inside)&&middle.x>=0&&middle.x<=W&&middle.y>=0&&middle.y<=H){
          notices.push({at:middle,hx:span(b,1,0)*lens.scale,hy:span(b,0,1)*lens.scale,still:waiting,heavy});
        }
      }
      if (spare) {
        // Point at the actual free ring, without painting the solid centre
        // that normally means the fish can already reach it.
        const {x,y}=spare;
        c.beginPath();
        for(const side of [-1,1]){
          const a=x+side*(size*1.5+7), b=a+side*5;
          c.moveTo(b,y-6);c.lineTo(a,y);c.lineTo(b,y+6);
        }
        c.strokeStyle=dark;c.lineWidth=6;c.stroke();
        c.strokeStyle='#8dfadc';c.lineWidth=3;c.stroke();
        indicator(spare,t('Ручка','Grip'),'#8dfadc');
      }
      if (held && d.hook) indicator(at(cleat(held, d.hook.hand)), t('Рыба', 'Fish'), paint[me], me);
      for (const m of w.crew) {
        const ping = m.ping;
        if (!ping) continue;
        const b = cargoOf(w, ping.id);
        const by=b&&holder(w,b.id,ping.hand);
        // A call made just before the caller took this grip is fulfilled
        // too. Keep explicit calls from an already occupied grip.
        if(by&&b&&big(b.kind)&&(by.seat!==m.seat||by.since>=ping.tick))continue;
        const dest = at(b ? cleat(b, ping.hand) : ping, b&&big(b.kind)?.67:.41);
        if (dest.x < 18 || dest.x > W - 18 || dest.y < 17 || dest.y > H-17 || covered(dest.x,dest.y,12,12)) {
          indicator(dest, t('Сюда!', 'Here!'), paint[m.seat], m.seat, true);
          continue;
        }
        const radius = 15 + ((w.tick - ping.tick) % 54) * 0.47;
        disc(c, dest.x, dest.y, radius, '', paint[m.seat], 2.4);
        const px=clamp(dest.x,45,W-45);
        const spots=[{x:px,y:dest.y-36},{x:px,y:dest.y+36},
          {x:px+71,y:dest.y},{x:px-71,y:dest.y},{x:px,y:dest.y-68},
          {x:px+72,y:dest.y+40},{x:px-72,y:dest.y+40},{x:px,y:dest.y+68}];
        const positions=spots.filter(p=>p.x>40&&p.x<W-40&&p.y>15&&p.y<H-15&&
          !covered(p.x,p.y,41,13)&&!overMouth(p,39)&&!overSuit(p,39)&&!marked(p.x,p.y,39)&&
          !this.hits.some(f=>Math.abs(p.x-f.p.x)<54&&Math.abs(p.y-f.p.y)<27));
        const place=positions.find(p=>!inWater(p,39))??positions[0];
        if(!place)continue;
        const {x,y}=place;
        used.push({x,y,half:39});
        capsule(c,x-39,y-12,78,24,12,dark);
        badge(c,x-27,y,10,m.seat);
        text(c,t('Сюда!', 'Here!'),x+8,y,12,paint[m.seat]);
      }
      const net = closestNet(s.nets, held?.x ?? d.x);
      indicator(at({x:net, y:MOUTH}), t('Сетка', 'Net'), '#afffdd');
      const gate=!w.open&&!w.lesson&&cargoOf(w,w.gateId);
      if(gate&&!held)indicator(at(gate),t('Люк · +7','Hatch · +7'),'#ffd270');
      if(!held&&!w.lesson) {
        const choices=w.cargo.filter(b=>w.tick-b.born>=12&&(!holder(w,b.id,0)||big(b.kind)&&!holder(w,b.id,1)));
        for(const heavy of [false,true]) {
          if(seenTypes.has(heavy)||heavy&&gate)continue;
          if(visible&&!last&&heavy)continue;
          const b=choices.filter(b=>big(b.kind)===heavy).sort((a,b)=>length(a,d)-length(b,d))[0];
          if(b)indicator(at(b),heavy?'+7':'+2','#ffd77a');
        }
      }
      // Keep the handle and the object itself readable during a return.
      // Choose after all grips, signals and the HUD have reserved their space.
      for(const note of notices.sort((a,b)=>b.still-a.still)){
        const {at:p,hx,hy,still,heavy}=note;
        const seconds=Math.max(1,Math.ceil(6-still/HZ));
        const remain=clamp(1-still/(6*HZ),0,1);
        const price=heavy?'+7':'+2';
        const words=still?[t('Возврат ','Back in ')+seconds,seconds+t(' с',' s')]:[price];
        for(const word of words){
          c.font=font(still?12:13);
          const half=Math.ceil(c.measureText(word).width*.5)+(still?15:7);
          const x=clamp(p.x,half+5,W-half-5),top=p.y-hy-20,below=p.y+hy+19;
          const side=p.x<W*.5?1:-1;
          const sides=[p.x+side*(hx+half+8),p.x-side*(hx+half+8)];
          const spaces=[{x,y:top},{x,y:below},...sides.map(x=>({x,y:p.y})),
            {x,y:top-29},{x,y:below+29},
            ...sides.flatMap(x=>[{x,y:p.y-33},{x,y:p.y+33}]),
            ...sides.flatMap(x=>[{x,y:top},{x,y:below}]),
            ...[side,-side].flatMap(dir=>[top,below,top-29,below+29].map(y=>({x:x+dir*(hx+6),y})))];
          const place=spaces.find(q=>q.x>half+3&&q.x<W-half-3&&q.y>14&&q.y<H-14&&
            !covered(q.x,q.y,half+3,14)&&!marked(q.x,q.y,half)&&!overMouth(q,half)&&!inWater(q,half)&&!overSuit(q,half)&&
            !this.hits.some(f=>Math.abs(q.x-f.p.x)<half+13&&Math.abs(q.y-f.p.y)<26));
          if(!place)continue;
          const {x:cx,y:cy}=place;
          used.push({x:cx,y:cy,half});
          capsule(c,cx-half,cy-11,half*2,22,11,dark);
          if(still){
            const sx=cx-half+10;
            disc(c,sx,cy,5,dark,'#446774',2);
            c.beginPath();c.arc(sx,cy,5,-tau*.25,tau*(remain-.25));
            c.strokeStyle='#ffcb5b';c.lineWidth=2;c.stroke();
          }
          text(c,word,cx+(still?6:0),cy,still?12:13,still?milk:'#ffcc6d');
          break;
        }
      }
      const labels:Point[]=[];
      for (const p of w.crew) {
        const self = p.seat === me;
        const loc = hats[p.seat] ?? at(p, 0.48);
        if (loc.x < 0 || loc.x > W || loc.y < safeTop - 14 || loc.y > H) {
          if (self || (p.hook && p.hook.id === d.hook?.id) || !small)
            indicator(loc, self ? t('Ты', 'You') : (p.bot || p.substitute) ? t('Бот','Bot') : callsign(p.name,8), paint[p.seat], p.seat,true);
          continue;
        }
        const radius = small ? 9 : 10.7, y = loc.y - lens.scale * 0.49 - radius - 5;
        const label = self ? t('Ты','You') : (p.bot || p.substitute) ? t('Бот','Bot') : callsign(p.name,10);
        c.font = font(small?11:12);
        const width = Math.ceil(c.measureText(label).width) + 32;
        const out = loc.x > W/2 ? 1 : -1;
        const pad=width*.5+Math.max(14,.46*lens.scale);
        const options=[
          {x:loc.x,y},
          {x:loc.x+out*pad,y:y+.22*lens.scale},
          {x:loc.x-out*pad,y:y+.22*lens.scale},
          {x:loc.x+out*pad,y:loc.y},
          {x:loc.x-out*pad,y:loc.y},
          {x:loc.x+out*pad,y:loc.y+.33*lens.scale},
          {x:loc.x,y:loc.y+lens.scale*.65+radius+9},
        ];
        const place=options.find(q=>q.x>width*.5+5 && q.x<W-width*.5-5 && q.y>safeTop-10 && q.y<safeBottom &&
          !overMouth(q,width*.5)&&!inWater(q,width*.5)&&!marked(q.x,q.y,width*.5)&&!covered(q.x,q.y,width*.5,13)&&
          !w.crew.some(other=>{
            if(other===p)return false;
            const centre=hats[other.seat]??at(other,.56);
            return Math.abs(q.x-centre.x)<width*.5+lens.scale*.44 && Math.abs(q.y-centre.y)<13+lens.scale*.57;
          }) &&
          !labels.some(l=>Math.abs(l.x-q.x)<width+6 && Math.abs(l.y-q.y)<27) &&
          !this.hits.some(f=>Math.abs(f.p.x-q.x)<width*.5+18 && Math.abs(f.p.y-q.y)<31));
        if (place) {
          labels.push(place);
          capsule(c, place.x-width/2, place.y-11, width,22,11, '#032836e8');
          badge(c,place.x-width/2+10,place.y,radius,p.seat);
          text(c,label,place.x+9,place.y,small?11:12,self?milk:'#e0f6f7');
        }
        if (self && p.cooldown > 0) {
          const x = loc.x, r = clamp(lens.scale*0.28,12,26);
          const y = loc.y + lens.scale * 0.65;
          capsule(c, x-r-2, y, r*2+4, 5, 3, dark);
          capsule(c, x-r, y+1, 2*r*(1-p.cooldown/COOLDOWN),3,2,'#83fbda');
        }
      }
    }
    if(w.phase==='vote')this.ballot(w,me,lens,lang,touch,hats);
    if (helm.pad?.moved) {
      const { home } = helm.pad, a = helm.axis;
      disc(c, home.x, home.y, 47, '#07243768', '#dbfffd9c', 2);
      disc(c, home.x + a.x*34, home.y - a.y*34, 20, '#cbf9f1ce', '#103744', 2);
    }
  }

  private ballot(w:World,me:number,lens:Lens,lang:Lang,touch:boolean,hats:Point[]){
    const c=this.ctx,t=tr(lang);
    const W=lens.width,H=lens.height;
    const compact=H<510||W<701,tall=W/H<.81;
    const votes=w.crew.map(p=>p.vote);
    const total=votes.reduce((a,b)=>a+b,0);
    const wheel=votes.map((_,i)=>(i+w.leg)%votes.length).find(j=>votes[j])??w.leg%votes.length;
    const winner=crossing(votes,w.leg,w.seed);
    const arrow=winner<0?'←':'→';
    const count=votes.filter(Boolean).length;
    const status=!count?t('Маяк ','Beacon ')+arrow+'   ·   '+t('Рулевой ','Helm ')+'№'+(wheel+1):
      total===0?t('Поровну · Решает №','Tie · Helm #')+(wheel+1)+' '+arrow:
      t('Выбрали ','Leading ')+arrow+'   ·   '+t('Рулевой ','Helm ')+'№'+(wheel+1);
    const title=touch?t('Выбери путь. Плыви в иллюминатор', 'Swim into a porthole to vote'):
      t('←  Плыви к окну  →','←  Swim to a window  →');
    const size=compact?13:18;
    const centre=lens.project({x:0,y:WINDOW_Y});
    const tops=lens.project({x:0,y:WINDOW_Y+2.56},-1).y;
    const top=Math.max(compact?67:100,tops-(compact?14:38));
    const y=lens.project({x:0,y:WINDOW_Y-2.565},-1).y;
    for (const route of stations){
      const {x}=lens.project({x:WINDOW_X*route,y:WINDOW_Y},-.88);
      const fleck=route===-1?'←':'→';
      const label=route<0?t('Обход слева','Left passage'):t('Правый вход','Right passage');
      const line=w.open?(route<0?t('Струя для мелочи','Bypass lift'):t('Наклон струёй','Tilt with the jet')):
        t('Без струи из прошлого района', 'No jet from the last district');
      const n=votes.filter(s=>s===route).length;
      const width=Math.min(2*(Math.min(W-x,x)-5),lens.scale*5.1,compact?147:227);
      const h=compact?38:54;
      const active=route===winner&&count>0;
      capsule(c,x-width*.5,y-h*.5,width,h,13,active?'#b1fce9':'#052739f7');
      const f=active?'#063947':milk;
      text(c,fleck+' '+label+' · '+n,x,y-(compact?8:11),compact?11:16,f);
      text(c,line,x,y+(compact?7:10),compact?10:13,active?'#165165':'#ffce87');
    }
    const labels:Point[]=[];
    for (const p of w.crew) {
      const {x,y:py}=hats[p.seat]??lens.project(p,1.08);
      const r=compact?8.7:11.4;
      const dx=(p.vote||((p.seat%2)?1:-1))*(lens.scale*.4+1.1*r);
      let ax=x+dx,ay=py-.113*lens.scale;
      if(ax<2*r||ax>W-2*r)ax=x-dx;
      for(let i=0;i<5&&labels.some(b=>Math.hypot(ax-b.x,ay-b.y)<r*2.7);i++)ay+=r*2.75;
      labels.push({x:ax,y:ay});
      if(p.seat===me){
        disc(c,ax,ay,r*1.41,dark,milk,2);
        disc(c,x,py,lens.scale*.454+3,'','#ffebacbd',1.8);
      }
      badge(c,ax,ay,r,p.seat);
    }
    const footer=Math.min(H-(tall?106:compact?17:32),y+(tall?85:compact?43:67));
    const tag=(label:string,y:number,sz:number,fg:string)=>{
      c.font=font(sz);
      const width=c.measureText(label).width+29;
      capsule(c,centre.x-width*.5,y-sz*.89,width,sz*1.78,14,'#022632f2');
      text(c,label,centre.x,y,sz,fg);
    };
    tag(title,top,size,milk);
    tag(status,footer,compact?12:16,'#abffe1');
  }
}
