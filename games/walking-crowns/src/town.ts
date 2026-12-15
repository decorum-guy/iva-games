import { Vector3 } from 'three';
import { Batches, ease, pi, pivot, unit } from './atelier';
import { colors } from './emblems';
import { parade, type Family, type Gate, type Valley } from './model';
import { point } from './geometry';
import { gates } from './valley';

export const plot = (gate: Gate, seat: number, family: Family) =>
  point(gates[gate] + (family-1)*1.71 + (seat%2?.13:-.13), -14.12 - 1.996 * seat+.117*(family===1?-1:1));

const sills=[0xcc4723,0x0b7f76,0x383c98];
const walls=[0xffd692,0xffebbe,0x8770bf];
const arches=[0xff9358,0x39c59f,0x5c6db9];

// Brass corner joints define the empty lots even before the first crossing.
export function lots(q:Batches, w:Valley, visible:(p:{x:number;z:number},margin:number)=>boolean) {
  for(const gate of [0,1,2] as const) {
    if(gate===2&&!parade(w)||!visible(point(gates[gate],-17.23),5.7))continue;
    for(let i=0;i<w.streets.length;i++){
      const centre=plot(gate,i,1);
      q.put('round',0xb97442,centre.x,.009,centre.z+.12,5.31,.025,1.882);
      q.put('round',0xffd480,centre.x,.028,centre.z+.12,5.22,.021,1.818);
      q.put('round',0xe8a768,centre.x,.039,centre.z+.12,5.14,.017,1.744);
      const built=w.districts.find(d=>d.gate===gate&&d.seat===i);
      for(const f of [0,1,2] as const) {
        const {x,z}=plot(gate,i,f);
        if(built?.counts[f])continue;
        q.put('round',0xf3bc79,x,.048,z,1.428,.011,1.415);
        for(const side of [-1,1]) {
          q.put('flat',0xf9dc98,x+side*.55,.062,z+side*.406,.045,1,.344);
          q.put('flat',0xf9dc98,x+side*.406,.062,z+side*.55,.344,1,.045);
        }
      }
      for(const side of [-1,1]){
        q.put('box',0x945032,centre.x+2.408*side,.061,centre.z+.911,.148,.029,.147,0,pi/4);
        q.put('post',0xffcf5a,centre.x+2.408*side,.083,centre.z+.911,.089,.056,.089);
      }
    }
  }
}

export function neighbourhood(q:Batches, w:Valley, gate:Gate, owner:number, family:Family, count:number, now:number, age=2) {
  const {x,z}=plot(gate,owner,family);
  const parcel=pivot(x,.051,z);
  const livery=colors[owner], base=sills[family], face=walls[family];
  const levels=1+Number(count>=2)+Number(count>=6)+Number(count>=13)+Number(count>=25);
  let space=1;
  if(w.phase!=='result')for(const s of w.streets)for(const h of s.row) {
    const d=Math.hypot((h.x-x)*1.24,h.z-z);
    space=Math.min(space,ease(unit((d-.763)/1.84)));
  }
  const impact=Math.sin(pi*unit(age/.46)), bloom=Math.sin(pi*unit(age/.87));
  const lift=.283+.031*family;
  const root=pivot(0,0,0,0,.057*Math.sin(owner*4.394+family*3.79),0,parcel);
  const height=(.244+.756*space)*(count===1?.4+.6*ease(unit(age/.315)):1);
  const size=.808+.192*space+.041*impact;
  root.scale(new Vector3(size,height*(1+.049*impact),size));
  q.put('shadow',0x773b2a,0,.009,0,2.1,1,1.67,0,0,0,parcel);
  q.put('round',0x944726,0,.063,0,1.411,.142,1.462,0,0,0,root);
  q.put('round',0xe8a047,0,.116,0,1.374,.093,1.433,0,0,0,root);
  q.put('round',livery,0,.177,0,1.323,.108,1.36,0,0,0,root);
  const h=lift*levels+.165;
  q.put('round',face,0,.212+h*.5,0,1.093,h,.921,0,0,0,root);
  q.put('round',base,0,.28,0,1.172,.108,1.019,0,0,0,root);
  q.put('round',base,0,.402,.478,.264,.441,.072,0,0,0,root);
  q.put('ball',base,0,.581,.477,.264,.247,.081,0,0,0,root);
  q.put('lit',0xffe682,0,.464,.525,.136,.385,.034,0,0,0,root);
  for(let i=0;i<levels;i++) {
    const y=.469+i*lift;
    q.put('box',arches[family],0,y+.151,0,1.122,.048,.952,0,0,0,root);
    for(const s of [-1,1]) {
      const x=s*.336;
      q.put('round',base,x,y,.462,.232,.235,.047,0,0,0,root);
      q.put('lit',i%2===0 ? 0xfff593:0xffbb39,x,y,.491,.143,.163,.012,0,0,0,root);
      q.put('box',0xab6b31,x,y,.502,.024,.153,.017,0,0,0,root);
      q.put('box',0xfecc61,x,y-.118,.514,.264,.048,.085,0,0,0,root);
      if(w.round===4)q.put('flare',0xffc634,x,y,.566,.624,.679,.02,0,0,0,root);
    }
  }
  // A pastry awning, mill struts and a curved dark-blue balcony make the
  // silhouettes readable in a district with all four households present.
  if(family===0){
    for(let j=-2;j<=2;j++){
      const cloth=j%2===0?0xfc673f:0xfff4b4;
      q.put('box',cloth,j*.194,.666,.583,.192,.078,.319,.375,0,0,root);
      q.put('ball',cloth,j*.194,.583,.726,.204,.137,.082,0,0,0,root);
    }
    q.put('round',0x8c3926,0,.352,.556,.808,.059,.139,0,0,0,root);
  }else if(family===1){
    for(const s of [-1,1]){
      q.put('box',0x157059,s*.482,.285+h/2,.496,.065,h,.069,0,0,0,root);
      q.put('box',0x65b776,s*.535,.267+h/2,0,.071,h,.167,0,0,0,root);
    }
  }else{
    q.put('round',0x453087,0,.361,.596,.627,.091,.268,0,0,0,root);
    for(let j=-1;j<=1;j++)q.put('box',0xffc960,j*.251,.458,.696,.032,.192,.047,0,0,0,root);
    q.put('round',0xffc960,0,.549,.693,.615,.054,.064,0,0,0,root);
  }
  const cap=pivot(0,h+.179+.222*impact,0,0,0,.041*impact,root);
  cap.scale(new Vector3(.925,.878,.961));
  q.draw(['Loaf','Cap','Dome'][family],cap);
  if(family===1)q.put('Sails',0xffffff,0,.436,.662,.706,.706,.706,-.012,0,now*.826+owner,cap);
  if(family===0) {
    for(let i=0;i<2;i++) {
      const r=(now*.671+.571*i)%1;
      const puff=.152*Math.sin(pi*r);
      if(puff>.014)q.put('bead',0xfffbea,-.37-.27*r,.849+.511*r,-.316,puff,puff,puff,0,0,0,cap);
    }
  }
  if(family===2) {
    q.put('lit',0xffe69b,0,.628,.073,.116,.116,.116,0,0,pi/4,cap);
    q.put('loop',0xffdc61,0,.576,0,.438,.437,.344,pi*.293,0,now*.43,cap);
  }
  if(bloom>.01) {
    q.put('flare',0xffcb43,0,.551,.695,1.7*bloom,1.11*bloom,.025,-.46,0,0,root);
    for(let i=-2;i<=2;i++) {
      const t=unit(age/.87),k=bloom*(i%2===0?.139:.091);
      q.put('spark',i===0?0xfffbda:0xffce34,i*(.218+t*.312),h+.62+1.092*bloom-.317*Math.abs(i),.369,k,k,k,0,0,i+t*pi,root);
    }
  }
  for(let j=0;j<Math.min(count,6);j++)
    q.put('spark',0xffed83,-.463+j*.182,.231,.652,.096,.096,.091,0,0,0,root);
}
