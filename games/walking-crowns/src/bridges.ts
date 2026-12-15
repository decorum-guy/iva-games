import { Vector3, type Matrix4 } from 'three';
import { Batches, ease, pi, pivot, tau, unit } from './atelier';
import { colors } from './emblems';
import { gilt, parchment, standard, townhouse, type InView } from './folk';
import { FOLD, HZ, type Point, type Span, type Valley } from './model';
import { WATER, permanent } from './valley';
import { pier } from './piers';

const navy=0x235056, dark=0x713421;
const planks=[0xd3833c,0xe3934a,0xd78b43,0xc57836,0xe79f59,0xcb7234,0xdd8a48];
const size=WATER/2;

function leaf(q:Batches, parent:Matrix4, width:number, sign:number, second:number, paint:number|string) {
  const edge=(width+.13)/2;
  for (let i=0;i<4;i++) {
    const z=-sign*(i+.5)*(size/4);
    const k=(i+(sign===1?2:0)+second*3)%7;
    // The top face is the zero plane shared with the planted shoes.
    q.put('cedar',planks[k],0,-.116,z,width+.39,.228,size/4-.008,0,0,0,parent);
    for(const s of [-1,1]) {
      q.put('post',dark,s*(edge-.326),-.006,z,.091,.022,.091,0,0,0,parent);
      q.put('post',0xffca6a,s*(edge-.326),.003,z,.051,.014,.051,0,0,0,parent);
      const n=(k*7+3*i+s*3+5)%9;
      q.put('flat',n%2===0?0xc57139:0xecaa5a,s*(.317+n*.154),.002,
        z+(n/8-.5)*.212,.49+n*.039,1,.022+n%3*.009,0,(n-.6)*.003,0,parent);
    }
    if(i===2 && second) {
      q.put('round',0xb16532,sign*.644,.003,z,.378,.009,.123,0,0,0,parent);
      q.put('round',0xdb924e,sign*.683,.008,z,.231,.011,.077,0,0,0,parent);
    }
  }
  for(const s of [-1,1]){
    const x=edge*s;
    const z=-sign*size*.5;
    q.put('round',dark,x,-.321,z,.357,.393,size+.014,0,0,0,parent);
    q.put('round',paint,x,.036,z,.299,.175,size+.011,0,0,0,parent);
    q.put('box',gilt,x-s*.118,.124,z,.036,.027,size,0,0,0,parent);
    q.put('round',0xf3b24e,x,.128,-sign*.051,.318,.053,.138,0,0,0,parent);
    q.put('post',dark,x,-.062,-sign*size,.352,.453,.352,0,0,pi/2,parent);
    q.put('pole',gilt,x,-.062,-sign*size,.218,.476,.218,0,0,pi/2,parent);
  }
  const z = second ? -sign*(size-.07) : -sign*.073;
  q.put('box',0x9f4d2d,0,.005,z,width-.274,.018,.104,0,0,0,parent);
  q.put('box',0xf1ad50,0,.015,z,width-.528,.014,.035,0,0,0,parent);
}
function gear(q:Batches,x:number,z:number,angle:number,parent:Matrix4) {
  const pivotPoint=pivot(x,.249,z,angle,0,0,parent);
  q.put('post',0x853234,0,0,0,.964,.203,.964,0,0,pi/2,pivotPoint);
  q.put('post',gilt,0,0,0,.869,.23,.869,0,0,pi/2,pivotPoint);
  q.put('post',navy,0,0,0,.662,.257,.662,0,0,pi/2,pivotPoint);
  q.put('post',gilt,0,0,0,.246,.335,.246,0,0,pi/2,pivotPoint);
  for(let i=0;i<10;i++){
    const a=pi*i/5;
    q.put('box',0xe89327,0,.46*Math.cos(a),.46*Math.sin(a),.207,.182,.123,a,0,0,pivotPoint);
    if(i%2===0)q.put('box',gilt,0,.21*Math.cos(a),.21*Math.sin(a),.28,.306,.057,a,0,0,pivotPoint);
  }
}

function founders(q:Batches, b:Span, layout:number, root:Matrix4, now:number, progress:number) {
    const grant=b.authors[0];
    const berth=pier(layout,b);
    const {x,z,yaw,side}=berth;
    const rise=.035+.965*ease(unit(progress*1.52));
    const scale=rise*berth.scale;
    // The joist and piles attach each monument to its own edge beam.
    const edge=side*(b.width/2+.205);
    const y=berth.tight?.246:.104;
    const join=(x+edge)/2;
    q.put('round',dark,join,y-.26,z,Math.abs(x-edge)+.21,.197,.311,0,0,0,root);
    q.put('round',gilt,join,y-.192,z,Math.abs(x-edge)+.162,.069,.336,0,0,0,root);
    const arch=pivot(x,y,z,0,yaw,0,root);
    arch.scale(new Vector3(scale,scale,scale));
    const paint=colors[grant.seat];
    q.put('round',dark,0,-.346,0,2.276,.249,.798,0,0,0,arch);
    q.put('round',0xd7833d,0,-.2,0,2.368,.156,.919,0,0,0,arch);
    q.put('round',paint,0,-.118,0,2.36,.096,.477,0,0,0,arch);
    q.put('round',gilt,0,-.096,0,2.092,.069,.316,0,0,0,arch);
    for (const s of [-1,1]) {
      q.put('post',navy,s*.829,.295,0,.189,1.314,.189,0,0,0,arch);
      q.put('post',gilt,s*.829,.874,0,.277,.262,.277,0,0,0,arch);
      q.put('round',paint,s*.648,1.021,0,.583,.199,.388,0,0,-s*.368,arch);
    }
    q.put('round',paint,0,1.169,0,1.15,.202,.377,0,0,0,arch);
    q.put('round',gilt,0,1.239,0,1.14,.074,.401,0,0,0,arch);
    for(let i=0;i<grant.houses.length;i++){
      const h=grant.houses[i];
      const stand=pivot((i-1)*.605,(i===1?1.18:.984),0,0,.059*(h.id%3-1),0,arch);
      stand.scale(new Vector3(.394,.394,.394));
      townhouse(q,h.family,stand,now*.91+h.id);
    }
    for(const s of [-1,1]){
      q.put('post',dark,s*.829,-.586,0,.227,.867,.227,0,0,0,arch);
      q.put('post',gilt,s*.829,-.495,0,.251,.091,.251,0,0,0,arch);
    }
    const n=b.authors.length;
    for(const [j,owner] of b.authors.entries()){
      const shift=(j-(n-1)*.5)*(n>2?.685:.972);
      const flag=n>2?.654:n===2?.833:berth.tight?1.33:.946;
      const top=2.689+Math.abs(shift)*.213;
      q.put('pole',dark,shift-.31,1.968,-.251,.063,1.47,.063,0,0,0,arch);
      standard(q,owner.seat,shift-.31,top,-.206,flag,now,arch,-yaw*.48);
    }
}

function bridge(q:Batches, site:Point&{width:number}, b:Span|undefined, time:number, at:number, reduced:boolean,layout:number) {
  const built=!b || (b.opens>=0 && at>=b.opens);
  const started=b && b.started>=0;
  const opening=!b||built?1:started?unit((at-b.started)/FOLD):0;
  const angle=1.431*(1-ease(opening));
  const root=pivot(site.x,0,site.z);
  const edge=site.width/2+.217;
  const paint=b ? b.authors.length===1 ? colors[b.authors[0].seat] : 0x12626d : 0xa64627;
  for(const sign of [-1,1]) {
    const z=sign*WATER;
    // Two folding leaves per bank stay connected at the brass hinge.
    const bottom=pivot(0,0,z,sign*angle,0,0,root);
    const top=pivot(0,0,-sign*size,-sign*2*angle,0,0,bottom);
    leaf(q,bottom,site.width,sign,0,paint);
    leaf(q,top,site.width,sign,1,paint);
    for (const s of [-1,1]) {
      const x=s*edge;
      q.put('post',dark,x,.016,z,.419,1.689,.419,0,0,0,root);
      q.put('post',navy,x,.673,z,.496,.341,.496,0,0,0,root);
      q.put('post',gilt,x,.519,z,.501,.068,.501,0,0,0,root);
      q.put('cone',gilt,x,.986,z,.593,.364,.593,0,0,0,root);
      q.put('ball',0xffd75a,x,1.163,z,.162,.169,.162,0,0,0,root);
      if (b) gear(q,x+s*.267,z,sign*angle*3.59,root);
      if (started&&!built) {
        const size=.586+(reduced?0:.126*Math.sin(time*8));
        q.put('spark',parchment,x,1.284,z,size*.49,size*.49,size*.49,0,0,0,root);
        q.put('flare',0xffec6a,x,1.39,z,size*2.7,size*3,1,-.81,0,0,root);
      }
    }
    if (!built) {
      for(let j=0;j<3;j++){
        const s=(j-1)*.551;
        const h=opening>.93 ? .042:.214;
        q.put('round',0xffe6a1,s,h,z+sign*.214,.233,.066,.233,0,pi/4,0,root);
      }
    }
  }
  if (built) for(const side of [-1,1]){
    const x=edge*side;
    q.put('post',navy,x,-.034,0,.367,1.247,.367,0,0,0,root);
    q.put('post',gilt,x,.563,0,.396,.13,.396,0,0,0,root);
    q.put('ball',gilt,x,.704,0,.274,.25,.274,0,0,0,root);
    for(let s=-1;s<2;s+=2) {
      let prev=new Vector3(x,.493,0);
      for(let i=1;i<=6;i++){
        const f=i/6;
        const next=new Vector3(x,.492-.237*Math.sin(pi*f)+.221*f,s*WATER*f);
        q.rod('pole',0xc47338,prev,next,.057,root);
        prev=next;
      }
    }
  }
  if (b&&started) founders(q,b,layout,root,time,opening);
  if (b&&built&&at-b.opens<19&&!reduced) {
    for(let i=0;i<16;i++){
      const a=i/16*tau;
      const t=unit((at-b.opens)/19);
      q.put('spark',i%3===0?0xffffa4:gilt,Math.sin(a)*(1+t*1.47),
        .218+Math.sin(pi*t)*(1.36+(i%4)*.26),Math.cos(a)*t*2,.124*(1-t),.17*(1-t),.111*(1-t),0,0,0,root);
    }
  }
}
/** Only the post-match flight has a royal seal. The founder's three
 * houses and standards remain on their own pier. The seal turns to face
 * visitors while the four lit caps follow the actual deck corners. */
export function spotlight(q:Batches,b:Span,at:number,reduced:boolean,angle:number) {
  if(b.opens<0||at<b.opens)return;
  const root=pivot(b.x,0,b.z);
  const gleam=reduced?0:Math.sin(at/HZ*2.7)*.09;
  for(const side of [-1,1]){
    const x=side*(b.width/2-.224);
    q.put('round',dark,x,.022,0,.152,.036,WATER*2,0,0,0,root);
    q.put('lit',0xffe68d,x,.048,0,.093,.017,WATER*2,0,0,0,root);
    for(const end of [-1,1]){
      const z=end*WATER;
      const cap=side*(b.width/2+.217);
      q.put('spark',parchment,cap,1.224,z,.242+gleam,.236+gleam,.242+gleam,0,0,0,root);
      q.put('flare',0xffd351,cap,1.247,z,1.526+gleam,1.526+gleam,1,-1.02,angle,0,root);
      for(let j=0;j<3;j++)
        q.put('round',gilt,side*(.56+.356*j),.052,end*(WATER-.29),.18,.042,.18,0,pi/4,0,root);
    }
  }
  const seal=pivot(0,0,0,0,angle,0,root);
  q.put('post',dark,0,.051,0,2.214,.073,2.214,0,0,0,seal);
  q.put('post',gilt,0,.098,0,2.112,.045,2.112,0,0,0,seal);
  q.put('post',0x163948,0,.124,0,1.951,.057,1.951,0,0,0,seal);
  q.put('loop',0xffe190,0,.156,0,1.909,1.909,.82,pi/2,0,0,seal);
  q.put('seal',gilt,0,.174,0,1.118,1,1.118,0,0,0,seal);
  q.put('round',0xffdf7c,0,.207,.445,.959,.109,.133,0,0,0,seal);
  q.put('round',0xd92e24,0,.244,.034,.21,.067,.21,0,pi/4,0,seal);
  for(const s of [-1,0,1])q.put('ball',parchment,s*.609,.232,s?-.322:-.547,.167,.122,.167,0,0,0,seal);
}

export function causeways(q:Batches,w:Valley,at:number,reduced:boolean,visible:InView) {
  for(const p of permanent(w.layout)) if(visible(p,5))bridge(q,p,undefined,at/HZ,at,reduced,w.layout);
  for(const b of w.bridges) if(b.round<=w.round&&visible(b,5))bridge(q,b,b,at/HZ,at,reduced,w.layout);
}
