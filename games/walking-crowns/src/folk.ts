import { DoubleSide, Matrix4, MeshBasicMaterial, Shape, ShapeGeometry, Vector3 } from 'three';
import { Atelier, Batches, decay, ease, mix, pi, pivot, tau, unit } from './atelier';
import { Stride } from './stride';
import { colors } from './emblems';
import { along, arc, clamp, lerp, point } from './geometry';
import { HZ, TURN, type Body, type Family, type Gate, type House, type Point, type Tale, type Valley } from './model';
import { threat, warning } from './procession';
import { gatePoint, LINE, network, routesFrom, walkable } from './valley';
import { lots, plot, neighbourhood } from './town';

const bodies = ['Bakery', 'Mill', 'Tower'], roofs = ['Loaf', 'Cap', 'Dome'];
const heights = [1.262, 1.307, 1.285];
const white = 0xffffff;
export const primaries = [0xff4b31, 0x18b393, 0x5852d4];
export const parchment = 0xfff3c9, gilt = 0xffc33d, timber = 0x86412a;

export function makeStandards(kit: Atelier) {
  const silk = new MeshBasicMaterial({side:DoubleSide});
  const edges = [
    [[.92,0],[.67,-.29],[.92,-.61]],
    [[1,-.28],[0,-.61]],
    [[.86,0],[.82,-.37],[.43,-.72],[.05,-.45]],
    [[.97,0],[.71,-.25],[.92,-.47],[.62,-.54],[.46,-.72]],
  ];
  for (let i=0; i<4; i++) {
    const shape = new Shape();
    shape.moveTo(0,0);
    for (const [x,y] of edges[i]) shape.lineTo(x,y);
    shape.lineTo(0,-.61);
    shape.closePath();
    kit.add('flag' + i, new ShapeGeometry(shape),silk,false,false);
  }
}

/** Cloth is double faced so banners remain recognisable from the town flyover. */
export function standard(q: Batches, seat: number, x: number, y: number, z: number, size: number,
  now: number, parent?: Matrix4, yaw = 0) {
  const head = pivot(x, y, z, -.29, yaw, Math.sin(now * 5 + x) * .056, parent);
  head.scale(new Vector3(size,size,size));
  q.put('pole', timber,0,-.57,0,.066,1.37,.066,0,0,0,head);
  q.put('ball',gilt,0,.112,0,.145,.145,.145,0,0,0,head);
  q.put('flag' + seat,parchment,0,.01,0,1.04,1.04,1,0,0,0,head);
  q.put('flag' + seat,colors[seat],.035,-.035,.014,.85,.85,1,0,0,0,head);
  q.put('lit',0xfff0a1,.263,-.278,.037,.155,.155,.024,0,0,pi/4,head);
}

export function townhouse(q: Batches, family: Family, origin: Matrix4, time: number, tint = white) {
  q.draw(bodies[family], origin, tint);
  q.draw(roofs[family],pivot(0,heights[family],0,0,0,0,origin),tint);
  if (family === 1) q.put('Sails', tint, 0,1.77,.594,.85,.85,.85,0,0,time,origin);
  if (family === 2) q.draw('Pupil',pivot(0,1.17,.78,-.455,0,0,origin));
  else {
    q.draw('Eyes',pivot(0,1.028,.585,-.345,0,0,origin));
    q.draw('Smile',pivot(0,.902,.597,-.37,0,0,origin));
  }
}

type Journey = { path: Point[]; length: number; plot: Point };
type Role = House & Point & {
  heading: number; seat: number; place: number; scale: number; level: number;
  sway?: number; boat?: number; look?: Point; alarm?: boolean;
  offset: number; dz:number; pass?:{ side:number; age:number; from:number }; change: number; jump: number;
};
type Rig = { stride: Stride; x: number; z: number; gaze: number; seen: number; lean: number; bounce: number; };
export type InView = (p: Point, margin?: number) => boolean;
const newest = (w: Valley, seat: number, type: Tale['kind'], at: number) => {
  for (let j = w.events.length - 1; j >= 0; j--) {
    const e = w.events[j];
    if (at - e.tick > HZ * 1.75) break;
    if (e.seat === seat && e.kind === type) return e;
  }
};

function layout(w: Valley, list: Role[], rigs: Map<number,Rig>) {
  // Feet can sidestep on crowded boards. Do not write to the simulation.
  // Crown ground marks, both ends of a live seam and the cut stay at their
  // true positions. Re-use the preceding pose to keep passing lanes stable.
  list.sort((a,b)=>a.id-b.id);
  const boxes = network(w).boxes;
  for (const a of list) {
    if (a.place < 0) continue;
    const r=rigs.get(a.id);
    a.offset=(r?.x??0)*.62;
    a.dz=(r?.z??0)*.62;
    let close=0;
    for (let j=0;j<w.streets.length;j++) {
      if (j===a.seat) continue;
      const h=w.streets[j].row[0], dx=h.x-a.x, dz=h.z-a.z;
      close += unit((5.5-Math.hypot(dx,dz))*.36);
    }
    const tail=w.streets[a.seat].row.length===a.place+1;
    const contact=unit(close*.6);
    a.scale -= contact*(a.pass ? .025 : a.place===0 ? .086 : tail ? .137 : .201);
    if (a.pass && a.place>0) {
      // The runner goes round the outside during the protected handoff.
      const bend = Math.sin(pi*unit(a.pass.age/.677));
      a.offset += a.pass.side*(.29+1.01*bend)*(1-unit((a.pass.age-.54)/.45));
    }
  }
  for(let k=0;k<8;k++) {
    for(let i=0;i<list.length-1;i++) for(let j=i+1;j<list.length;j++){
      const a=list[i], b=list[j];
      if (a.place<0 || b.place<0) continue;
      if (Math.abs(a.x-b.x)>4.78 || Math.abs(a.z-b.z)>5.15) continue;
      const sx=(a.scale+b.scale)*.756;
      const sy=(a.scale+b.scale)*1.163 + (a.place===0 || b.place===0 ? .278 : 0);
      let dx=(a.x-b.x+a.offset-b.offset)/sx;
      let dz=(a.z-b.z+a.dz-b.dz-.92*(a.scale-b.scale))/sy;
      if(Math.abs(dx)+Math.abs(dz)<.004)dx=(i%2 ? .014:-.014);
      const d=Math.hypot(dx,dz);
      if (d>=1) continue;
      if (Math.abs(dx)<.048) dx += a.id%2===0 ? -.041 : .041;
      if (Math.abs(dz)<.036) dz += a.seat<b.seat ? -.03 : .03;
      const f=1/Math.hypot(dx,dz)-1;
      const weight = a.place===0 ? (b.place===0 ? .5 : .35) : (b.place===0 ? .65 : .5);
      const x=dx*f*sx, z=dz*f*sy;
      a.offset+=x*weight;
      a.dz+=z*weight;
      b.offset-=x*(1-weight);
      b.dz-=z*(1-weight);
    }
    for (const a of list) {
      if (a.place<0) continue;
      const max = a.place===0 ? .752 : a.pass ? 1.536 : 1.347;
      const scale = 1/Math.max(1,Math.hypot(a.offset,a.dz)/max);
      a.offset*=scale;
      a.dz*=scale;
      if (!walkable(boxes,point(a.x+a.offset,a.z+a.dz))) {
        if(walkable(boxes,point(a.x+a.offset,a.z))) a.dz=0;
        else if(walkable(boxes,point(a.x,a.z+a.dz))) a.offset=0;
        else a.dz=a.offset=0;
      }
    }
  }
}

function livery(q:Batches, a:Role, root:Matrix4, roof:Matrix4, now:number) {
  const tint = colors[a.seat], flash = a.pass && a.pass.age<.12;
  const edge = flash ? 0xfffbc3 : tint;
  // A continuous narrow enamel edge and a band of owner-coloured shingles
  // stay legible from above when the pennant or the front door is hidden.
  const pad = a.pass ? 1.078+.012*Math.sin(now*17) : q.foreground ? 1.069 : a.place===0 ? 1.039 : 1.034;
  q.put('rim'+bodies[a.family],edge,0,-.043,0,pad,1.047,pad,0,0,0,root);
  q.put('rim'+roofs[a.family],edge,0,-.016,0,pad,1.051,pad,0,0,0,roof);
  if(a.family===0) {
    for (const s of [-1,1]) {
      q.put('round',tint,.358*s,.489,-.178,.957,.103,.236,0,0,-.652*s,roof);
      q.put('lit',0xffe491, .35*s,.511,-.061,.94,.037,.036,0,0,-.652*s,roof);
    }
  } else {
    q.put('loop',tint,0,a.family===1 ? .146:.137,0,1.359,1.359,2.638,pi/2,0,0,roof);
    q.put('loop',tint,0,a.family===1 ? .216:.207,0,1.309,1.309,2.322,pi/2,0,0,roof);
    q.put('loop',0xffeb9c,0,a.family===1 ? .28:.26,0,1.264,1.264,.656,pi/2,0,0,roof);
  }
  q.put('round',tint,0,.594,-.025,1.13,.151,.93,0,0,0,root);
  q.put('round',gilt,0,.606,.448,.178,.139,.064,0,0,pi/4,root);
}

function legs(q: Batches, r: Rig, person: Role, base: Matrix4) {
  const { stride: g } = r;
  const scale = person.scale;
  const hip = new Vector3(), ankle = new Vector3(), bend = new Vector3(), middle = new Vector3();
  for (const f of g.feet) {
    const y = f.pos.y*scale + person.level;
    const x = f.pos.x, z = f.pos.z;
    const shoe = pivot(x, y, z, f.pitch, f.yaw);
    shoe.scale(new Vector3(scale,scale,scale));
    q.draw('Shoe', shoe);
    if(person.seat>=0) {
      const tint=colors[person.seat];
      q.put('ball',tint,0,.159,.207,.382,.233,.323,0,0,0,shoe);
      q.put('post',tint,0,.307,-.039,.376,.098,.374,0,0,0,shoe);
      q.put('round',0xffd074,0,.196,.366,.121,.064,.046,0,0,0,shoe);
    }
    hip.set(.278*f.side,.59,0).applyMatrix4(base);
    ankle.set(0,.235,-.015).applyMatrix4(shoe);
    middle.copy(hip).lerp(ankle,.5);
    // Two equal rods, knee opens as the heel rolls forward.
    bend.set(Math.sin(g.heading),-.064,Math.cos(g.heading));
    const vector = new Vector3().subVectors(hip,ankle);
    const d = vector.length();
    vector.normalize();
    bend.addScaledVector(vector,-bend.dot(vector)).normalize();
    const length = Math.max(.331*scale,d/2+.011);
    middle.addScaledVector(bend,Math.sqrt(Math.max(0,length*length-d*d/4)));
    q.rod('Link',white,ankle,middle,scale);
    q.rod('Link',white,middle,hip,scale);
    q.put('Pin',white,middle.x,middle.y,middle.z,scale,scale,scale,0,g.heading);
    q.put('shadow',0x542a3f,x,person.level+.013,z,.59*scale,1,.76*scale,0,f.yaw);
  }
}

function act(q: Batches | undefined, r: Rig, a: Role, now: number, dt: number, reduced: boolean) {
  const {stride:g} = r;
  const x = a.x+r.x, z = a.z+r.z, family = a.family;
  const t = now + a.id*1.713;
  const king = a.place===0, living = a.place>=0;
  const alert = Boolean(a.alarm || a.jump>.08);
  const energy = reduced ? .28 : 1;
  const look = a.look ? clamp((a.look.x-a.x)/2.4,-1,1) : Math.sin(t*1.34)*.38;
  r.gaze = mix(r.gaze,look,decay(9,dt));
  g.advance(point(x,z),a.heading,family,t,dt,reduced,r.gaze);
  const scale = a.scale;
  const age = a.change;
  const ripple = age>=0 && age<.64 ? Math.sin(age*12.3)*Math.exp(-age*3.2) : 0;
  r.bounce = g.bob + (ripple*.202 + a.jump*(a.pass ? .36 : .215))*energy;
  const roll = (a.pass ? a.jump*a.pass.side*.236 : 0) + g.roll + Math.sin(t*2.35)*.026*(1-g.weight)+ripple*.08;
  r.lean=mix(r.lean, g.pitch-.116 + (a.sway??0),decay(11,dt));
  if(!q)return;
  const root = pivot(x, a.level+(.156+r.bounce)*scale, z-.048*scale, r.lean, g.yaw, roll);
  root.scale(new Vector3(scale,scale,scale*.94));
  q.put('shadow',0x4b2236,x,a.level+.009,z,1.91*scale,1,1.48*scale);
  legs(q,r,a,root);
  q.draw(bodies[family],root);
  const tiles = Math.max(0,Math.sin(tau*(2*g.phase-.42)))*g.weight*.049;
  const lift = (.122*Math.max(0,ripple)+tiles)*energy;
  const roof = pivot(0,heights[family]+lift,0,ripple*.086,0,-roll*.27,root);
  q.draw(roofs[family],roof);
  if (family===1) {
    q.put('Sails',white,0,.464,.604,.841,.841,.841,0,0,pi/4+g.wind+t*.143-g.roll,roof);
  }
  // Opposite mitten and shoe move forward together. An endangered house puts both arms up.
  for (const s of [-1,1]) {
    const wave = alert ? 1.12 + Math.sin(now*21)*.17*energy : .29+.18*Math.cos(2*t);
    const hand = pivot(.541*s,.984,0, .84*Math.sin(g.phase*tau)*s*g.weight - .23,
      s===1?0:pi, wave,root);
    q.draw('Mitten',hand);
  }
  const blink = (t*1.28)%4.37;
  const eyes = alert ? 1.15 : blink<.16 ? .08+.92*Math.abs(blink-.08)/.08 : 1;
  if (family===2) {
    const pupil = pivot(0,1.035,.488,-.455,0,0,root);
    const gaze = r.gaze*.099;
    q.put('Pupil',white,gaze,.014+.036*Math.cos(t*2.3),.313-.21*gaze*gaze,1,eyes,1,0,0,0,pupil);
  } else {
    q.put('Eyes',white,r.gaze*.039,1.033,.587, 1, eyes, 1,-.345,0,0,root);
    q.draw(alert?'Gasp':'Smile',pivot(0,.903,.593,-.37,0,0,root));
  }
  if (living) {
    livery(q,a,root,roof,now);
    if (king) {
      const side = a.seat%2===0 ? -1 : 1;
      const pole = pivot(.507*side,2.025,-.199,0,-g.yaw,0,root);
      standard(q,a.seat,0,0,0,.774,now,pole,side===1 ? 0 : pi);
    }
  }
  if (a.place===-2) {
    // Paid houses keep their boots and enamel until the windows light up.
    // No target ring or active seam follows them inside.
    const tint=colors[a.seat];
    q.put('round',tint,0,.597,-.019,1.165,.181,.944,0,0,0,root);
    q.put('round',gilt,0,.629,.471,.173,.129,.072,0,0,pi/4,root);
    if(family===0)for(const s of [-1,1])
      q.put('round',tint,.359*s,.481,-.195,.954,.108,.263,0,0,-.652*s,roof);
    else q.put('loop',tint,0,family===1?.174:.139,0,1.372,1.372,3.54,pi/2,0,0,roof);
  }
  if (family===0 && (g.weight>.07 || king) && !reduced) {
    const phase = now*2.6+a.id;
    for (let i=0; i<3; i++){
      const p=((phase+i)%3)/3;
      const puff=.216*Math.sin(pi*p);
      if (puff>.031) q.put('bead',0xfff8d7,-.371-.514*p, .823+p*.743, -.321+.119*Math.sin(5*p),
        puff*1.38,puff,puff,0,0,0,roof);
    }
  }
  return root;
}
function crown(q: Batches, w: Valley, a: Role, r: Rig, time: number, at: number,
  reduced: boolean, local: boolean) {
  const seat = a.seat, tint = colors[seat];
  const s = w.streets[seat];
  const remaining = unit((s.turnAt-at)/TURN);
  const event = newest(w,seat,'flip',at);
  let x = a.x + r.x, z = a.z+r.z-.281*a.scale, y = (2.273+r.bounce+.044*Math.sin(time*5))*a.scale;
  let turn = .41 + time*.53, roll = r.stride.roll*.63 + .053;
  let amount = a.scale*(local?1.077:.854);
  if (event?.kind==='flip' && at>=event.tick) {
    const f = unit((at-event.tick)/(HZ*.35));
    const bow = Math.sin(pi*f);
    const u = ease(f);
    const rival = event.opponent<0 ? null : w.streets[event.opponent]?.row[0];
    const side = rival && rival.x > event.to.x ? -1 : 1;
    const flourish=side*(reduced ? .092 : .718);
    x = mix(event.from.x,x,u) + flourish*bow*(1-u);
    z = mix(event.from.z-.281,z,u);
    y += (reduced ? .32:1.224)*bow;
    turn += reduced?0:tau*u;
    roll += bow*(reduced ? .07:.32);
    amount += bow*.19;
    if (f<1) {
      for (let i=0; i<10; i++){
        const d = Math.max(0,f-i*.041);
        const mid = lerp(event.from,a,ease(d));
        const trail = Math.sin(pi*d);
        q.put('spark',i%2===0?0xffd534:0xfff6b6,mid.x+flourish*trail*(1-ease(d)),
          2.42+trail*(reduced ? .32:1.224),mid.z-.29,Math.max(.025,(1-i*.1)*.142));
      }
    }
  }
  const shade = remaining>0 ? 0xf2c9b2 : 0xffffff;
  if(local) {
    q.put('flare',0xffec6a,x,y+.31,z-.193,2.139*amount,2.08*amount,.061,-.91);
    q.put('loop',0xfff9cd,x,y+.073,z,1.486*amount,1.486*amount,1.19*amount,-.775,0,0);
    q.put('ball',tint,x,y+.455*amount,z, .694*amount,.527*amount,.678*amount);
    q.put('spark',0xfff3b2,x,y+.654*amount,z,.176*amount);
    // The target ring snaps onto the new king on the accepted tick even
    // while the physical carousel is still in the air.
    if(event?.kind==='flip' && at-event.tick<HZ*.35) {
      q.put('loop',tint,a.x+r.x,2.048,a.z+r.z-.216,1.544,1.544,2.091,-.928);
      q.put('loop',0xfffbd0,a.x+r.x,2.057,a.z+r.z-.203,1.479,1.479,1.074,-.928);
    }
  }
  q.put('Carousel',shade,x,y,z,1.22*amount,1.266*amount,1.22*amount,-.22,turn,roll);
  q.put('loop',tint,x,y+.012,z,1.056*amount,1.056*amount,3.55*amount,pi/2-.22);
  q.put('rimCarousel',tint,x,y-.014,z,1.298*amount,1.34*amount,1.298*amount,-.22,turn,roll);
  q.foreground=false;
  q.put('band',tint,a.x,a.level+.033,a.z,1.68,1,1.68);
  q.put('band',local?0xfffbd0:0xffed94,a.x,a.level+.035,a.z,1.42,1,1.42);
  const h = a.heading;
  const dx = Math.sin(h), dz=Math.cos(h);
  for (const sign of [-1,1]) {
    const xx=a.x+1.066*dx+.15*sign*dz, zz=a.z+1.066*dz-.15*sign*dx;
    q.put('round',local?0xfffbed:tint,xx,.057,zz,.169,.049,.491,0,h-sign*.76);
  }
  // Nine sapphires refill in the coronet itself. The accessible clock is in the crown control.
  if (remaining>0 && local) {
    const halo=pivot(x,y+.22,z,-.905);
    for(let i=0; i<9; i++) {
      const t=(i+1)*pi/10;
      q.put('spark',i+1<=(1-remaining)*9?0xfff0a2:0x762850,.661*Math.cos(t),-.662*Math.sin(t),.086,.096,.096,.096,0,0,0,halo);
    }
  }
  return {x,z,y:y+.1,radius:.85*amount};
}

export class Cast {
  // Render-space extents only. The camera, ribbon and terrain still use
  // the authoritative procession. Keep a flying crown clear of gate labels.
  readonly foreground: (Point & { y:number; radius:number })[]=[];
  readonly otherCrowns: (Point & { y:number; radius:number })[]=[];
  readonly rigs = new Map<number,Rig>();
  private journeys = new Map<number,Journey>();
  private lastTick = -1;
  private generation = 0;
  private lastSerial = -1;

  reset() {
    this.rigs.clear();
    this.journeys.clear();
    this.lastTick = this.lastSerial = -1;
  }
  private home(w: Valley, gate: Gate, seat: number, h: Body, i: number, paid: number) {
    let way = this.journeys.get(h.id);
    if (!way) {
      const end=plot(gate,seat,h.family), via=gatePoint(gate,LINE+.89);
      // Resolve simultaneous receipts in the same lateral order as the
      // incoming streets. Each group uses its part of the gate, then fans
      // out to its actual lots. This path begins after the server's receipt.
      const arriving=w.events.filter((e):e is Tale&{kind:'deliver'}=>
        e.kind==='deliver' && e.gate===gate && e.tick===paid);
      arriving.sort((a,b)=>a.sold[0].x-b.sold[0].x||a.seat-b.seat);
      const n=arriving.length;
      const lane=(arriving.findIndex(e=>e.seat===seat)-(n-1)*.5)*4.65/Math.max(1,n);
      via.x+=lane+(h.family-1)*(n>1?.115:.456);
      const path: Point[]=[h];
      routesFrom(w,h)(via,path);
      const rowTurn = Math.min(LINE-1.22,end.z + 1.65 + i*.12);
      path.push(via,point(via.x,rowTurn),end);
      way={path,length:arc(path),plot:end};
      this.journeys.set(h.id,way);
    }
    return way;
  }

  draw(q: Batches | undefined, w: Valley, local: number, at: number, dt: number, reduced: boolean, visible: InView) {
    if (w.tick<this.lastTick || w.serial<this.lastSerial || w.tick>this.lastTick+HZ*2) this.reset();
    this.lastTick=w.tick;
    this.lastSerial=w.serial;
    this.generation++;
    const now=at/HZ;
    const actors:Role[]=[];
    const pending = new Map<string,number>(),settling = new Map<string,number>();
    for (const h of w.free) if (visible(h,3)) {
      let level=0;
      if (h.boat) {
        level=-.334+.053*Math.sin(now*3.47+h.id);
        const base=pivot(h.x,level-.066,h.z,0,Math.sign(h.boat)*pi/2,.081*Math.sin(now*4));
        q?.put('ball',0x127958,0,-.116,0,1.368,.395,2.52,0,0,0,base);
        q?.put('ball',0x7ec53e,0,-.038,0,1.268,.252,2.401,0,0,0,base);
        q?.put('cone',0x9fe154,0,.172,.965,.541,.876,.671,.59,0,0,base);
      }
      actors.push({...h,seat:-1,place:-1,heading:Math.sin(h.id*16)*.45,scale:1,level,offset:0,dz:0,change:-1,jump:0});
    }
    for (let i=0;i<w.streets.length;i++) {
      const s=w.streets[i], rival=i===local ? warning(w,i) : threat(w,i);
      const flip=newest(w,i,'flip',at), cut=newest(w,i,'cut',at), picked=newest(w,i,'take',at);
      for (let j=0;j<s.row.length;j++) {
        const h=s.row[j];
        if (!visible(h,4)) continue;
        const change=flip ? (at-flip.tick)/HZ-.043*(s.row.length-1-j) : -1;
        const age=cut?.kind==='cut' && cut.house.id===h.id ? (at-cut.tick)/HZ :
          picked?.kind==='take' && picked.house.id===h.id ? (at-picked.tick)/HZ : 1;
        actors.push({...h,heading:h.yaw,seat:i,place:j,scale:1,level:0,offset:0,dz:0,change,
          pass:cut?.kind==='cut' && cut.house.id===h.id && age>=0 && age<1.17 ?
            {age,from:cut.opponent,side:cut.at.x>=cut.house.x?-1:1} : undefined,
          jump:Math.sin(pi*unit(age/.49)),look:rival<0?undefined:w.streets[rival].row[0],
          alarm:rival>=0 && (!j || j===s.row.length-1) || (flip?.kind==='flip' && h.id===flip.to.id && at-flip.tick<14)});
      }
    }
    for (const e of w.events) if (e.kind==='deliver' && at>=e.tick && at-e.tick<4.8*HZ) {
      for (let i=0;i<e.sold.length;i++) {
        const h=e.sold[i], journey=this.home(w,e.gate,e.seat,h,i,e.tick);
        const t=Math.max(0,(at-e.tick)/HZ-i*.06);
        const pace=Math.max(journey.length/4.2,6.93);
        const length=Math.min(journey.length,t*pace);
        const key=e.gate+'-'+e.seat+'-'+h.family;
        if(length>=journey.length-.003){
          const age=Math.max(0,t-journey.length/pace);
          if(!reduced&&age<.87)settling.set(key,Math.min(age,settling.get(key)??2));
          continue;
        }
        pending.set(key,(pending.get(key)??0)+1);
        const p=along(journey.path,length), goal=along(journey.path,length+.14);
        if (!visible(p,3)) continue;
        actors.push({...h,...p,seat:e.seat,place:-2,level:0,heading:Math.atan2(goal.x-p.x,goal.z-p.z),
          scale:mix(1,.634,ease(unit((-p.z-6.46)/5.78))),offset:0,dz:0,change:-1,jump:0});
      }
    }
    if (this.journeys.size>54) {
      const live = new Set(w.events.flatMap(e=>e.kind==='deliver'?e.sold.map(h=>h.id):[]));
      for (const id of this.journeys.keys()) if (!live.has(id)) this.journeys.delete(id);
    }
    if(q)lots(q,w,visible);
    if(q)for (const d of w.districts) for (let i=0;i<3;i++) {
      const family=i as Family;
      const n=d.counts[i]-(pending.get(d.gate+'-'+d.seat+'-'+i)??0);
      if (n<=0) continue;
      const site=plot(d.gate,d.seat,family);
      if (!visible(site,2)) continue;
      neighbourhood(q,w,d.gate,d.seat,family,n,reduced?0:now,settling.get(d.gate+'-'+d.seat+'-'+i));
    }
    layout(w,actors,this.rigs);
    this.foreground.length=0;
    this.otherCrowns.length=0;
    for (const a of actors) {
      let r=this.rigs.get(a.id);
      if (!r) {
        r={stride:new Stride(),x:a.offset,z:a.dz,gaze:0,seen:0,lean:-.116,bounce:0};
        this.rigs.set(a.id,r);
      }
      r.seen=this.generation;
      const step=Math.hypot(a.offset-r.x,a.dz-r.z);
      const closing=Math.min(decay(24,dt),dt*7.7/Math.max(.0001,step));
      r.x=mix(r.x,a.offset,closing);
      r.z=mix(r.z,a.dz,closing);
      if(!q) {
        act(undefined,r,a,now,dt,reduced);
        continue;
      }
      const key=a.seat===local && (a.place===0 || a.place===w.streets[local].row.length-1);
      q.foreground=key;
      if(key) {
        a.scale=Math.max(a.scale,a.place===0?1:.957);
        if(a.place!==0)q.put('band',colors[local],a.x+r.x,a.level+.045,a.z+r.z,1.536,1,1.536);
      } else if(a.seat>=0 && a.seat!==local && a.place>=0) {
        let overlap=0;
        const row=w.streets[local].row;
        for(const h of [row[0],row[row.length-1]]) {
          overlap=Math.max(overlap,unit((3.725-Math.hypot(a.x-h.x,a.z-h.z))/2.83));
        }
        a.scale*=1-.137*overlap;
      }
      act(q,r,a,now,dt,reduced);
      if (key) this.foreground.push({x:a.x+r.x,z:a.z+r.z,y:1.115+r.bounce,radius:1.067});
      if (a.place===0) {
        const arc=crown(q,w,a,r,now,at,reduced,local===a.seat);
        if(key)this.foreground.push(arc);
        else this.otherCrowns.push(arc);
      }
      q.foreground=false;
    }
    for (const [id,r] of this.rigs) if (r.seen+4<this.generation) this.rigs.delete(id);
  }
}
