import { Group, Quaternion, Vector3 } from 'three';
import { blocked, clamp, HZ, length, lerp, point, surface, type Point } from './contact';
import { Carving, Cord, ink, leaf, type Ink, type XYZ } from './carving';
import type { Company, Rig } from './cast';
import { inflation } from './dive';
import { target } from './swimmer';
import type { Glaze } from './glaze';
import { paint } from './marks';
import { big, COOLDOWN, RECALL, water, type Scene } from './resort';
import { cargoOf, cleat, nearest, type Cargo, type CueType, type Diver, type World } from './voyage';

const { sin, cos, abs, exp, min, max }=Math;
const sides=[-1,1];
const unit=(x:number)=>clamp(x,0,1);
const smooth=(x:number)=>unit(x)**2*(3-2*unit(x));
const blink=(t:number,speed:number)=>1-.91*Math.pow(max(0,cos(t*speed)),215);
const a=new Vector3(), b=new Vector3(), bend=new Vector3();
const reach=new Quaternion();

// Divers pass in front of the basket. The cargo and bridle stay inside.
function foreground(s:Scene,d:Diver) {
  const across=Math.min(...s.nets.map(x=>Math.abs(x-d.x)));
  return smooth((d.y-6.64)/1.23)*(1-smooth((across-1.81)/.86))*.859;
}

function emblem(seat:number,glaze:Glaze) {
  const part=new Carving(), accent:Ink=[paint[seat],.39,.14];
  const turn:XYZ=[Math.PI/2,0,seat===1?Math.PI/4:0];
  const n=seat===0?18:seat===2?3:4;
  part.rod(leaf,[0,0,0],.089,.023,turn,.089,n);
  part.rod(accent,[0,0,.013],.076,.023,turn,.076,n);
  const pattern=[
    [[-.013,.012],[.001,.023],[.001,-.031]],
    [[-.018,.015],[-.008,.026],[.012,.025],[.019,.009],[-.018,-.024],[.019,-.024]],
    [[-.016,.018],[.006,.018],[.011,.006],[-.004,-.002],[.018,-.012],[.01,-.028],[-.013,-.029]],
    [[.012,-.025],[.012,.026],[-.021,-.007],[.021,-.007]],
  ][seat];
  part.pipe(ink,pattern.map(([x,y])=>[x,y,.028]),.008,6,12);
  return part.build(glaze.porcelain);
}

function recent(w:World,type:CueType,id:number,life:number) {
  for (let i=w.cues.length-1;i>=0;i--) {
    const e=w.cues[i];
    if (w.tick-e.tick>life) break;
    if (e.type===type && e.cargo===id) return e;
  }
}

// A passing diver dips a shoulder and moves towards the audience. The crew
// may share a point in the simulation. Give their helmets a stable depth
// order there without ever changing a seat's reach, facing or collision.
export function passing(w:World,s:Scene,me:number) {
  const lanes=w.crew.map(d=>({z:.716+d.seat*.013+foreground(s,d),front:0,back:0}));
  const n=lanes.length;
  for(let i=n-2;i>=0;i--){
    const a=w.crew[(i+me)%n],near=lanes[a.seat],base=near.z;
    for(let j=i+1;j<n;j++){
      const b=w.crew[(j+me)%n],far=lanes[b.seat],gap=length(a,b);
      if(gap>1.18)continue;
      const weight=1-smooth((gap-.39)/.79);
      near.z=max(near.z,lerp(base,far.z+.889,weight));
      const lean=1-smooth((gap-.15)/.73);
      near.front=max(near.front,lean);
      far.back=max(far.back,lean);
    }
  }
  return lanes;
}

/** A loose fish feels the same stream as its diver. A tethered fish follows
 * its own grip, even if the diver has gone to the other wing. At the opera
 * door it anticipates the cross-current through the narrow centre. */
export function feelWater(s:Scene,leg:number,p:Point) {
  const local=water(s,p.x,p.y);
  if(leg===2&&p.y>=0&&p.y<3.35&&abs(p.x)<2.64) {
    local.x=water(s,0,3.35).x;
  } else if(p.y>=0&&p.y<2.1&&abs(local.x)<.04) {
    local.x=s.tide;
  }
  return local;
}

/** Suited diver and a second independent, softly tethered character. */
export class DoubleAct {
  readonly root=new Group();
  readonly suit:Rig;
  readonly fish:Rig;
  private strap:ReturnType<typeof emblem>;
  private length:Cord;
  private hoses:Cord[];
  private previous:Point={x:0,y:0};
  private loose=new Vector3();
  private held=new Vector3();
  private facing=0;
  private roll=0;
  private drift=0;
  private clock=0;
  private previousTick=-1;
  private lastLeg=-1;
  private beforeHook=false;
  private current=0;
  private surge=0;
  private clearance=0;
  private swing=0;
  private dodge=0;
  private tuck=0;
  private pass=0;
  private watching=0;
  private brace=0;
  private bow=0;
  private travel=0;
  private seat:number;

  constructor(company:Company,glaze:Glaze,seat:number){
    this.seat=seat;
    this.suit=company.take('Copper',seat);
    this.fish=company.take('Fish'+seat,seat);
    this.strap=emblem(seat,glaze);
    this.strap.position.set(0,-.153,.192);
    this.suit.joint.Suit.add(this.strap);
    this.length=new Cord(glaze.crew[seat],['#ffe87e',-.31,.26],.015,9);
    this.hoses=sides.map(()=>new Cord(glaze.porcelain,['#172738',.43,.17],.026));
    this.root.add(this.suit.root,this.fish.root,this.length.mesh,...this.hoses.map(h=>h.mesh));
  }

  update(w:World,s:Scene,t:number,dt:number,lane:ReturnType<typeof passing>[number]) {
    const d=w.crew[this.seat];
    this.root.visible=!!d;
    if (!d) return;
    const jump=this.previousTick<0 || this.lastLeg!==w.leg || w.tick+12<this.previousTick ||
      w.tick-this.previousTick>30 || length(d,this.previous)>2.1;
    this.previousTick=w.tick;this.lastLeg=w.leg;
    this.previous.x=d.x;this.previous.y=d.y;
    const pace=(k:number)=>jump?1:1-exp(-min(.1,dt)*k);
    const held=d.hook&&cargoOf(w,d.hook.id);
    const age=(COOLDOWN-d.cooldown)/HZ;
    const push=exp(-age*5.2)*unit(age*24);
    const speed=Math.hypot(d.vx,d.vy);
    const work=unit(speed*.35);
    const atRest=1-work;
    const local=t+this.seat*1.916;
    const hand=d.hook??(w.phase==='dive'&&!d.recall?target(w,s,d,{x:d.dx,y:d.dy}):undefined);
    const load=hand&&cargoOf(w,hand.id);
    const look=load&&hand?cleat(load,hand.hand):w.phase==='dive'?nearest(w,d):undefined;
    // A diver can push a different object while their fish is away. Follow the
    // contacted surface, including the end of a long load far from its centre.
    let contact:ReturnType<typeof surface>|undefined;
    if(w.phase==='dive')for(const v of w.cargo){
      if(w.tick-v.born<20||abs(v.x-d.x)>v.hx+v.hy+.72)continue;
      const hit=surface(v,d);
      if(hit.distance<min(.72,contact?.distance??1)&&!blocked(d,hit,s.walls))contact=hit;
    }
    const touch=contact?1-smooth((contact.distance-.36)/.33):0;
    const sx=contact?clamp(-contact.nx*1.17,-1,1):0;
    const struck=d.strokeHit>=0&&age<.13?d.strokeX*(1-smooth((age-.05)/.08)):0;
    this.brace=lerp(this.brace,abs(struck)>touch?struck:touch*sx,pace(23));
    const want=d.face*(.55+work*.39)+touch*.22*sx;
    this.facing=lerp(this.facing,want,pace(10.2));
    this.pass=lerp(this.pass,lane.back-lane.front,pace(16));
    const pitch=(d.vx*.163+push*d.strokeX*.65+sx*touch*.15)*(1-.66*abs(this.brace))+this.pass*.254;
    this.roll=lerp(this.roll,clamp(-pitch,-1.05,1.05),pace(8.7));
    this.clock+=Math.min(.1,dt)*(3.1+speed*2.35);
    const idle=sin(local*3.1), rhythm=this.clock, breath=atRest*.018*idle;
    const root=this.suit.root, j=this.suit.joint;
    let heel=0;
    if(w.phase==='dive')for (const below of [...w.cargo,...s.walls]){
      if(d.y-below.y>below.hx+below.hy+1||Math.abs(d.x-below.x)>below.hx+below.hy+.3)continue;
      const near=surface(below,d);
      if(near.ny>.41)heel=max(heel,unit((.72-near.distance)/.36)*near.ny);
    }
    this.tuck=lerp(this.tuck,max(heel,lane.front*.76,lane.back*.43),pace(18));
    root.position.set(d.x+.137*this.pass,d.y+.063+breath+.031*this.tuck+.137*this.pass,
      lane.z+.139*this.tuck);
    root.rotation.set(clamp(d.vy*.051,-.32,.23)-.055,this.facing,this.roll,'ZXY');
    const nearby=look&&length(look,d)<4.4?look:contact;
    const sight=nearby?clamp((nearby.y-d.y)*.12,-.18,.18):d.vy*.029;
    const watch=nearby?clamp((nearby.x-d.x)*.89,-.53,.53)-this.facing:0;
    this.watching=lerp(this.watching,clamp(watch,-.61,.61)*(1-.6*work),pace(7.5));
    j.Helmet.rotation.set(-sight+.029*sin(local*3.6),this.watching+.048*sin(local*2.2),-this.roll*.59-.04*sin(local*4.4));
    j.Mask.rotation.set(-sight*.3,.045*cos(local*2.36)+this.watching*.14,.022*idle);
    j.Peek.scale.y=blink(local+.94,1.61);
    j.Peek.position.y=.01+sight*.083;
    j.Peek.position.x=sin(local*2.06)*.009+.009*sx+.019*this.watching;
    j.Suit.rotation.set(.27+max(0,-d.vy)*.31+work*.35+.32*this.tuck,0,this.roll*.29+.093*sin(rhythm-.5));
    const bottom=this.tuck;
    if(abs(this.brace)>.01)j.Suit.updateWorldMatrix(true,false);
    for(const i of sides){
      const k=i+1;
      const arm=j['Sleeve'+k], knee=j['Hip'+k];
      const pull=sin(rhythm+i*.98);
      const hand=touch*unit(i*sx+.45);
      arm.rotation.set(-.26+.38*pull*work-.53*push-.46*hand,
        i*(.16+.23*work+.25*hand),i*(.18+.16*pull+.95*push+hand*.94));
      // Aim from the actual shoulder to a spot on the case. The wrist follows
      // through for a few frames after contact before the ordinary stroke resumes.
      const palm=i*this.brace;
      const press=smooth(palm);
      arm.position.set(i*(.154+.031*press),-.062+.052*press,.021*press);
      if(palm>.01){
        a.set(i*.113,-.156,.149).normalize();
        b.set(d.x+i*(.414+.074*push),d.y-.121-(contact?.ny??0)*.155,root.position.z-.052);
        j.Suit.worldToLocal(b).sub(arm.position).normalize();
        arm.quaternion.slerp(reach.setFromUnitVectors(a,b),press);
      }
      const extension=1+press*(.129+.155*push);
      arm.scale.setScalar(extension);
      j['Mitten'+k].scale.setScalar(1/extension);
      j['Mitten'+k].rotation.set(.3*pull-.52*hand,.22*i*idle,.29*i*push);
      knee.rotation.set(.23+i*sin(rhythm)*(.18+work*.51)+push*.55+bottom*.45,0,i*(.12+bottom*.61));
      j['Fin'+k].rotation.set(-.17+i*sin(rhythm-.91)*(.22+work*.5)-push*.42,
        i*.14,i*(.16+.135*atRest*sin(rhythm-1.42)));
    }
    // Both ends follow the moving joints. Slack trails the torso, then settles.
    root.updateMatrixWorld(true);
    for(const i of sides) {
      a.set(i*.3,-.052,-.057).applyMatrix4(j.Helmet.matrixWorld);
      b.set(i*.082,.096,-.205).applyMatrix4(j.Suit.matrixWorld);
      bend.copy(a).lerp(b,.5);
      bend.x+=i*.296-d.vx*.04;
      bend.y-=.53+.04*sin(rhythm-.7)-d.vy*.024;
      bend.z-=.18;
      this.hoses[(i+1)/2].span(a,b,bend);
    }
    this.puffer(w,s,d,held,local,pace,jump);
  }

  private puffer(w:World,s:Scene,d:Diver,load:Cargo|null|undefined,t:number,pace:(v:number)=>number,jump:boolean) {
    const {root, joint:j}=this.fish;
    const prefix='Fish'+d.seat;
    const age=w.tick-d.since;
    const k=load?inflation(age):d.recall ? smooth(d.recall/RECALL) : 0;
    const wave=sin(t*3.61), sway=sin(t*2.75);
    const pin=load&&d.hook?cleat(load,d.hook.hand):undefined;
    const flow=feelWater(s,w.leg,pin??d);
    this.current=lerp(this.current,Math.tanh(flow.x*8.15),pace(7.5));
    this.surge=lerp(this.surge,Math.tanh(flow.y*1.35),pace(6.7));
    this.drift=lerp(this.drift,clamp(-d.vx*.095,-.56,.56),pace(4.2));
    this.travel=lerp(this.travel,abs(this.facing)<.24 ? this.travel : Math.sign(this.facing),pace(8));
    const loft=.247+wave*.087-.078*d.vy+(.212+.044*sway)*this.surge;
    const home=a.set(d.x-this.travel*.798+this.drift+(.14+.066*wave)*this.current, d.y+.1+loft, .8+foreground(s,d));
    if(w.phase==='dive')for(const wall of s.walls){
      if(abs(wall.y-home.y)>wall.hx+wall.hy+.43)continue;
      home.z=max(home.z,.8+(1-smooth(surface(wall,home).distance/.49))*.47);
    }
    let dodge=0;
    if(!load&&w.phase==='dive')for(const obj of w.cargo){
      for(let h=0;h<=(big(obj.kind)?1:0);h++){
        const p=cleat(obj,h);
        const offset=home.y-p.y;
        const depth=big(obj.kind)||offset>0?.54:.92;
        const strength=(1-smooth((abs(home.x-p.x)-.27)/.49))*(1-smooth((abs(offset)-.24)/depth));
        dodge=max(dodge,strength*clamp(.58-offset,0,1.22));
      }
    }
    if(!load)for(const p of w.crew){
      if(p===d)continue;
      const dx=abs(p.x-home.x),dy=home.y-p.y;
      const weight=(1-smooth((dx-.28)/.56))*(1-smooth((-dy-.07)/.59));
      dodge=max(dodge,weight*clamp(.94-dy,0,.95));
    }
    this.dodge=lerp(this.dodge,dodge,pace(11.25));
    home.y+=this.dodge;
    if(!load && (!d.recall || jump)) this.loose.copy(home);
    if (load&&d.hook&&pin) {
      const heavy=big(load.kind), tail=heavy?smooth((load.y-pin.y+.08)/1.21):0;
      const side=d.hook.hand ? 1 : -1;
      const edge=heavy?.19+tail*.818:.085;
      const goal=b.set(pin.x+side*edge+this.current*.117+sway*.056-load.vx*.055,
        pin.y+.58+.31*k+.052*wave-.055*tail+.072*this.surge,1.085);
      let rise=0, sweep=0;
      // When the far grip swings below its diver the inflated cheek glides
      // around the diver's outside shoulder, leaving the keyboard in sight.
      for (const p of w.crew) {
        const dx=abs(p.x-goal.x),dy=p.y+.075-goal.y;
        const weight=(1-smooth((dx-.38)/.69))*(1-smooth((dy-.36)/.64));
        if(heavy&&p===d) {
          const arc=1-smooth((dy-.54)/.7);
          const shoulder=arc*smooth((dy+1.54)/.58)*(1-smooth((dx-.82)/.62));
          sweep=max(sweep,shoulder*tail*clamp(1.05-(goal.x-p.x)*side,0,1.03));
          rise=max(rise,shoulder*tail*clamp(.98+dy,0,1.5));
        }
        rise=max(rise,weight*clamp(.984+dy,0,1.33));
      }
      this.swing=lerp(this.swing,sweep,pace(14));
      goal.x+=this.swing*side;
      this.clearance=lerp(this.clearance,max(0,rise-this.swing*.188),pace(13.5));
      goal.y+=this.clearance;
      const leap=smooth(age/9);
      if (jump) this.loose.copy(goal);
      root.position.copy(this.loose).lerp(goal,leap);
      root.position.y+=.36*sin(Math.PI*leap);
      root.position.z+=.31*sin(Math.PI*leap);
      this.held.copy(root.position);
      this.length.mesh.visible=true;
      const tip=a.set(pin.x,pin.y,heavy?.703:.45);
      b.copy(root.position);b.y-=.315*(.61+.47*k); b.z+=.045;
      bend.copy(b).lerp(tip,.5); bend.x+=.028*wave+this.current*.105+side*this.swing*.58;
      if(leap<1 && (pin.x-d.x)*(b.x-d.x)<0 && abs(b.y-d.y)<.8){
        bend.y+=.42*(1-smooth(leap));
      }
      const wrap=blocked(pin,root.position,s.walls)?1:0;
      this.bow=lerp(this.bow,wrap,pace(wrap?42:15));
      bend.z=lerp(bend.z+.11-.39*this.clearance-.55*this.swing,1.94,this.bow);
      this.length.span(tip,b,bend);
    } else {
      this.length.mesh.visible=false;
      this.clearance=0;
      this.swing=0;
      this.bow=0;
      if (d.recall && (this.beforeHook||!jump)) {
        const back=smooth(1-d.recall/RECALL);
        root.position.copy(this.held).lerp(home,back);
        root.position.y+=.39*sin(Math.PI*back);
      } else {
        root.position.lerp(home,pace(12));
        this.held.copy(root.position);
      }
    }
    this.beforeHook=Boolean(load);
    const pop=k && load ? sin(max(0,age-22)*.35)*exp(-max(0,age-22)*.12)*.077:0;
    const size=.71+.32*k+pop;
    root.scale.set(size*(.98-.015*wave),size*(.83+.18*k+.042*wave),size);
    const toss=load?sin(unit(age/14)*Math.PI)*.44:unit(d.recall/RECALL)*1.32;
    // The pair of eyes leads the body into a reversing current.
    const gaze=.36*Math.tanh(flow.x*8.15)+.64*this.current;
    const glance=gaze*(load?.76:1.04)+this.travel*(load?.38-.27*abs(gaze):.16)+.126*cos(t*1.68);
    root.rotation.set(.02+.071*wave+(d.recall?.22:0)-.176*this.surge,glance+toss*.47,
      -.091*sway-this.current*((load?.245:.427)+.087*wave)-.26*this.drift+toss,'ZXY');
    j[prefix+'Tail'].rotation.set(.356*this.surge,.88*sin(t*12),0);
    j[prefix+'Crest'].rotation.z=-.16*sin(t*4.03)-.23*this.current;
    j[prefix+'Lips'].scale.y=.74+.25*cos(t*5.1)+.46*k;
    for(const i of sides) {
      const n=i+1;
      const cheek=j[prefix+'Air'+n];
      cheek.position.x=i*(.18+.073*k);
      cheek.scale.setScalar(.41+k*(.67+.025*sin(t*5.2+i*.74))+pop);
      cheek.position.y=-.068+.015*sin(t*4.51+i*.7);
      const eye=j[prefix+'Eye'+n], brow=j[prefix+'Brow'+n];
      eye.scale.y=blink(t+.38,1.79)*(.87+.16*k);
      brow.rotation.z=i*(.051*sin(t*3.03)+.24*k-.29*toss);
      const pupil=j[prefix+'Pupil'+n];
      pupil.position.x=-i*.012+.022*Math.tanh(3.5*sin(t*2.1))+.023*gaze;
      pupil.position.y=.019*sway-.019*k+.021*this.surge;
      j[prefix+'Wing'+n].rotation.set(.41*cos(t*12.7)-.38*this.surge,.38*i*wave,i*(.31*sin(t*11.2)+.32*this.surge));
    }
  }

  close() {
    this.strap.geometry.dispose();
    this.length.close();
    for (const hose of this.hoses) hose.close();
  }
}

export function playGrand(rig:Rig,w:World,load:Cargo,t:number,s:Scene) {
  const j=rig.joint;
  const note=recent(w,'note',load.id,61);
  const impact=recent(w,'bump',load.id,73);
  const age=note ? (w.tick-note.tick)/HZ : 2;
  const chord=note ? Math.round((1-note.size)*12) : 6;
  const hit=impact ? (w.tick-impact.tick)/HZ : 2;
  const recoil=impact ? Math.min(1,impact.size*.88)*exp(-hit*4):0;
  const surprise=max(recoil,exp(-age*4.3));
  const tilt=sin(t*4.55)*.018+recoil*.094*abs(sin(hit*11));
  j.Lid.rotation.x=-tilt;
  const stretch=surprise*sin(hit*16);
  const place=-.695+.137*sin(t*1.51)+.036*stretch;
  const crown=point(load,place,.827);
  const wedge=s.walls.reduce((n,wall)=>min(n,surface(wall,crown).distance),2);
  const duck=1-smooth((wedge+.03)/.32);
  j.Pinza.position.y=.391+sin(t*5.4)*.021+.127*surprise+.04*stretch-duck*.36;
  j.Pinza.position.z=.256+duck*.614;
  j.Pinza.position.x=place;
  j.Pinza.scale.y=1-duck*.335;
  j.Pinza.rotation.x=duck*.26;
  j.Pinza.rotation.z=-.12*sin(t*3.2)-.18*load.w+.14*stretch;
  for(let k=0;k<13;k++) {
    const struck=exp(-abs(k-chord)*2.3)*exp(-age*6.3);
    j['Ivory'+k].rotation.x=struck*.23*(.6+.4*sin(age*34));
  }
  for(const i of sides) {
    const k=i+1;
    const swing=sin(t*8.15+i*1.57);
    const reach=note&&Math.sign(chord-6)===i ? exp(-age*4.9):0;
    j['Pincer'+k].rotation.set(.22+swing*.29+reach*.31-surprise*.75,i*.09*swing,i*(.34*surprise-.15*load.w));
    j['Snip'+k].rotation.y=i*(.14+.27*swing+.45*surprise);
    const eye=j['CrabEye'+k];
    eye.scale.y=blink(t+.8,1.46)*(1+surprise*.31);
    eye.rotation.y=.23*sin(t*1.99)+load.w*.16;
  }
}
