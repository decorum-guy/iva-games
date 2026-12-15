import { Carving, Pattern, brass, copper, glow, ink, leaf, mint, type Ink, type XYZ } from './carving';
import { resortSet } from './resortSet';
import { linen, type Hang } from './hydraulics';
import { cover } from './upper';
import { dice, type Scene, type Wall, type Passage } from './resort';

const {abs}=Math;

const wood:Ink=['#70243a',.51,.19], teal:Ink=['#147682',.4,.19];
const dark:Ink=['#0f3443',.7,.1];
const face:XYZ=[Math.PI/2,0,0];

function bolt(a:Carving,x:number,y:number,z:number,r=.043){
  a.rod(copper,[x,y,z],r,.038,face,r,8);
  a.ball(leaf,[x,y,z+.016],[r*.7,r*.7,r*.45],undefined,8);
}
function anemone(a:Carving,x:number,y:number,z:number,k:number){
  for(let i=0;i<6;i++) {
    const f=dice(121+i,Math.ceil(y*17)), sign=i%2?1:-1;
    const dx=k*f*sign*.44,dy=k*(.43+.46*dice(722,i));
    const top:XYZ=[x+dx,y+dy,z-.17*f];
    a.pipe(i%2?'#106973':'#128b93',[[x,y,z],[x+.123*k*sign,y+dy*.42,z+.07],[x+dx*1.1,y+dy*.78,z-.15],top],.066*k,7,9);
    a.ball(i===1?glow:mint,top,.078*k,undefined,8);
  }
  for(const s of [-1,1])a.ball(teal,[x+s*k*.17,y,z],[.34*k,.19*k,.29*k],undefined,10);
}

function fixed(w:Wall,leg:number,a:Carving) {
  if(a.baked)return a;
  const half=w.hx, r=w.hy;
  const frame:Ink=[['#ae482a',.48,.11],teal,wood,['#234d9b',.36,.1],
    ['#b52f29',.39,.14],['#562a55',.46,.22]][leg] as Ink;
  if(w.style==='wheel'){linen(a);return a;}
  if(w.style==='floor'){
    a.box(dark,[0,-.7,0],[half*2,2.4,2.23],.06);
    for(let i=-16;i<=16;i++) {
      const x=.652*i;
      a.box(i%2?frame:ink,[x,.408,.02],[.64,.17,2.19],.029);
      a.ball('#166372',[x,-.21,1.12],[.4,.37,.11],undefined,7);
      if(i%4===0)anemone(a,x,.43,-1.13,.53+.46*dice(424,i));
    }
    a.box(brass,[0,.233,1.06],[2*half,.149,.112]);
    return a;
  }
  if(w.style==='pier'){
    a.box(dark,[0,0,0],[1,r*2,1.71],.056);
    a.box(teal,[0,0,.91],[.67,r*2,.09]);
    for(const i of [-1,1])a.rod(brass,[i*.36,0,.924],.037,r*2,undefined,.037,8);
    for(let i=Math.ceil(-r);i<r-1;i+=2){
      a.rod(ink,[0,i,.964],.213,.098,face);
      a.ring(brass,[0,i,1.013],.193,.029);
      bolt(a,0,i,1.031,.106);
      a.box(brass,[0,i+.48,.877],[.943,.089,.129]);
    }
    return a;
  }
  const sill=w.style==='sill';
  const base=2*half, front=.81;
  // The straight part of the upper rim is tangent to the collision face.
  a.box(ink,[0,0,0],[base,2*r,1.62],.043);
  a.box(frame,[0,0,front],[base-.18,2*r-.118,.06],.025);
  for(const i of [-1,1]) {
    a.box(i>0?leaf:brass,[0,(r-.039)*i,front-.023],[base-.076,.065,.114],.014);
    a.box(brass,[i*(half-.093),.009,.005],[.163,2*r-.041,1.7],.031);
    a.box(copper,[i*(half-.183),.0,.841],[.039,r*1.67,.033]);
    bolt(a,i*(half-.088),0,.87,.054);
    a.box(leaf,[i*(half-.28),r-.003,.0],[.052,.011,1.54]);
  }
  const strips=Math.floor(base/.27);
  for(let i=0;i<strips;i++) {
    const x=(i+.5-strips/2)*base/strips;
    if(abs(x)>half-.255)continue;
    a.box(i%2===0?'#384f55':'#304a53',[x,r-.01,-.012],[base/strips-.01,.023,1.485],.006);
  }
  const edge=half-.224;
  for(let i=0;i<3;i++){
    const d=(i+1)*.056;
    a.pipe(i===1?leaf:brass,[[-edge,d*.23,.853],[-edge+.31,.021-d*.38,.862],
      [-.23,.017-d*.49,.864],[0,.107-d,.862],[.23,.017-d*.49,.864],[edge-.31,.021-d*.38,.862],[edge,d*.23,.853]],
      .012,5,20);
  }
  a.rod(copper,[0,0,.863],.155,.054,face,.15,18);
  a.ring(leaf,[0,0,.897],.119,.015,undefined,18);
  a.ball(sill?mint:glow,[0,0,.9],[.071,.074,.032]);
  if(w.style==='hatch')cover(a);
  return a;
}

function stop(side:number,a:Carving){
  if(a.baked)return a;
  a.box(ink,[0,0,0],[1.874,.478,1.62],.044);
  a.box(teal,[0,0,.786],[1.77,.339,.099],.043);
  for(const i of [-1,1]) {
    a.box(brass,[0,i*.179,.792],[1.83,.078,.147],.02);
    bolt(a,i*.787,0,.847,.069);
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.24;
    a.box(brass,[x,.227,0],[.042,.026,1.32]);
    a.pipe(leaf,[[x-side*.067,-.107,.855],[x+.035*side,.0,.855],[x-side*.067,.107,.855]],.026,7,4);
  }
  return a;
}


export function architecture(w:Passage,s:Scene,pattern:Pattern,hang:Hang){
  const backdrop=resortSet(pattern.part(),w,s,hang);
  const surfaces=s.walls.filter(p=>p.style!=='plug').map(wall=>({wall,shape:fixed(wall,w.leg,pattern.part())}));
  const gate=(!w.lesson||w.leg===2)?[-1,1].map(side=>stop(side,pattern.part())):[];
  return {backdrop,surfaces,gate};
}
