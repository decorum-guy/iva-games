import { Batches, mix, pi, tau, unit } from './atelier';
import { colors } from './emblems';
import { add, arc, dist, lerp, point, sub, unit as headingUnit } from './geometry';
import { cloth, link, threat, warning } from './procession';
import { HZ, type Point, type Valley } from './model';
import { peace } from './valley';
import type { InView } from './folk';

const ivory = 0xfff1ab, night = 0x3c2140;

export function strip(q: Batches, a: Point, b: Point, tint: number|string, level: number, width: number,
  height: number, shape='box') {
  const d=dist(a,b);
  if (d<.001) return;
  q.put(shape,tint,(a.x+b.x)/2,level,(a.z+b.z)/2,width,height,d+.009,0,Math.atan2(b.x-a.x,b.z-a.z));
}

/** Two pairs of painted chevrons in the practice lane point across the
 * actual segment. Leave its ends, colours and width intact. */
function crossingMarks(q:Batches, seam:Point[]) {
  const centre=lerp(seam[1],seam[2],.5);
  const x=headingUnit(sub(seam[2],seam[1])),z=point(-x.z,x.x);
  for(const sign of [-1,1]) {
    for(const n of [0,1]){
      const root=add(centre,z,sign*(.39+.74*n));
      for(const wing of [-1,1]){
        const end=add(add(root,x,wing*.276),z,sign*.275);
        strip(q,root,end,0x743914,.025,.187,.028,'lit');
        strip(q,root,end,0xffed81,.045,.112,.028,'lit');
      }
    }
  }
}

/** The luminous stitches sit exactly on the swept polyline. Even where two
 * roofs overlap, the coloured portion and its two pins stay visible. */
export function ribbons(q: Batches, w: Valley, seat: number, at: number, reduced: boolean, visible: InView, crossingHint = false) {
  const now=at/HZ;
  for (let i=0;i<w.streets.length;i++) {
    const s=w.streets[i], last=s.row.length-1, tint=colors[i], end=s.row[last];
    if (!last || !s.row.some(h=>visible(h,4))) continue;
    const seam=cloth(s);
    const protectedNow=s.safeUntil>w.tick || peace(w,s.row[0]) || seam.every(p=>peace(w,p));
    const danger=seat===i?warning(w,i):threat(w,i);
    const near=seat===i || danger===seat || dist(w.streets[seat].row[0],end)<7;
    const alert=near && danger>=0 && !protectedNow;
    // Keep the blue seam and clasp shut until the actual release tick.
    const imminent=protectedNow && danger>=0 && i===seat;
    for (let j=1;j<=last;j++) {
      const path=link(s,j);
      const joining=arc(path)>2.47;
      for(let k=1;k<path.length;k++){
        const a=path[k-1], b=path[k];
        strip(q,a,b,tint,joining ? .132:.381,joining ? .045:.102,joining ? .049:.081);
        if (!joining) strip(q,a,b,ivory,.423,.031,.018);
      }
    }
    if (!seam.length) continue;
    if(crossingHint && i!==seat && !protectedNow) crossingMarks(q,seam);
    const flash=reduced?0:Math.sin(now*19);
    const gold=protectedNow?0x97e2e8:alert?0xfff572:ivory;
    const band=protectedNow?0x326486:tint;
    const highlight=alert&&!protectedNow;
    for (let k=1;k<seam.length;k++) {
      const a=seam[k-1], b=seam[k];
      const width=alert ? .205:.158;
      strip(q,a,b,night,.13,width+.045,.052,'lit');
      strip(q,a,b,gold,.152,width,.043,'lit');
      strip(q,a,b,band,.177,width*.62,.034,'lit');
      if(highlight) {
        strip(q,a,b,gold,.156,.148,.064,'stitch');
        strip(q,a,b,band,.162,.083,.061,'stitch');
      }
      if (protectedNow) {
        const c=lerp(a,b,.5);
        q.put('lit',0xd2fbff,c.x,.195,c.z,.242,.067,.051,0,Math.atan2(b.x-a.x,b.z-a.z)+.49);
      }
    }
    for (const k of [0,seam.length-1]) {
      const p=seam[k];
      const r=alert ? .244+.046*flash:.182;
      q.put('spark',band,p.x,.183,p.z,r);
      if (near&&!protectedNow) q.put('pin',gold,p.x,.189,p.z,r*1.14,r*1.14,1,-.84);
      if (imminent) q.put('band',0xffdf62,p.x,.21,p.z,.51,1,.51);
    }
    if (protectedNow) {
      const m=lerp(seam[1],seam[2],.5);
      q.put('loop',imminent?0xffdf62:0x91f6ff,m.x,.459,m.z,.348,.395,.348,-.523);
      q.put('round',0x165474,m.x,.319,m.z,.381,.299,.226,-.523);
      q.put('spark',0xf3ffff,m.x,.38,m.z+.11,.106);
    }
  }
  for(const e of w.events) {
    const age=(at-e.tick)/HZ;
    if (age<0 || age>1.3 || e.seat<0) continue;
    if (e.kind==='cut' && age<.64 && visible(e.at,2)) {
      const t=unit(age/.64);
      const reach=reduced ? .42:1.26;
      const a=e.at, b=e.house;
      const heading=Math.atan2(b.x-a.x,b.z-a.z);
      for(let j=0;j<7;j++) {
        const angle=j*tau/7+.43;
        const x=a.x+Math.sin(angle)*(.31+t*reach);
        const z=a.z+Math.cos(angle)*(.31+t*reach);
        const k=.189*(1-t);
        q.put('stitch',j%3===0?0xffef6a:0xffffff,x,.256,z,k*.5,1,k*1.65,0,angle);
      }
      for(const s of [-1,1]) {
        let start=point(a.x+s*reach*t*Math.sin(heading),a.z+s*reach*t*Math.cos(heading));
        for(let i=0;i<5;i++){
          const spin=heading+s*(.98+t)*Math.cos(1.11*i+t*3.86);
          const next=point(start.x+s*.205*Math.sin(spin), start.z+s*.205*Math.cos(spin));
          const y=.44+Math.sin(pi*t)*(.72+i*.139);
          strip(q,start,next,i%2?ivory:colors[e.opponent],y,.184*(1-t),.106*(1-t));
          start=next;
        }
      }
      q.put('band',0xffef91,a.x,.086,a.z,.56+1.86*t,1,.56+1.86*t);
      const h=w.streets[e.seat].row.find(h=>h.id===e.house.id);
      if(h) q.put('band',colors[e.seat],h.x,.072,h.z,1.79,1,1.79);
    }
    if (e.kind==='take' && age<.42 && visible(e.house)) {
      const t=age/.42;
      q.put('band',colors[e.seat],e.house.x,.042,e.house.z,.67+t*.79,1,.67+t*.79);
    }
    if (e.kind==='deliver' && age<1.1) {
      // Exactly one bell of light per actual coin. They rise from the line, never from a theft.
      const centre=[-8,8,0][e.gate];
      if (!visible(point(centre,-10),5)) continue;
      for(let i=0;i<e.value;i++) {
        const t=unit((age-.029*i)/.74);
        if (t<=0||t>=1)continue;
        const rad=.326*unit((1-t)*4);
        const x=centre+(i-(e.value-1)/2)*Math.min(.475,4.6/e.value);
        const y=.64+mix(.48,reduced?1.27:2.86,t)+Math.sin(pi*t)*.49;
        q.put('post',0xffb226,x,y,-10.045,rad,.092,rad,1.26,t*tau);
        q.put('spark',0xfff49e,x,y+.094,-10.018,.117*(1-t));
      }
    }
  }
}
