import { clamp, HZ, lerp } from '../src/contact';
import { step } from '../src/dive';
import { voyage, type Sale, type Order, type Voyage, type World } from '../src/voyage';
import { unpack, type DiveView } from '../src/wire';

type Take = {
  version:3; n:number; seed:number; changes:[number,number,Order][];
  start?:Voyage; initial?:Order[]; end:number; expected:Sale[];
} | {version:2; frames:DiveView[]};

type Print = { w:Voyage; orders:Order[]; next:number };

/** A stored input tick is the tick AFTER its step. Rewinding restores a
 * physical checkpoint, including the stock and personal release timers. */
function commands(take:Extract<Take,{version:3}>) {
  const {changes,start,initial,n,seed,end}=take;
  const seats=Array.from({length:n},(_,i)=>({bot:true,name:'Bot '+(i+1)}));
  const baseline=start??voyage(seats,seed);
  const first=baseline.tick,prior=baseline.sales.length;
  if(!Number.isInteger(end)||first>=end||end>35*60*HZ)throw Error('Unknown duration');
  let head:Print={w:baseline,orders:initial??[],next:0};
  const stamps=[structuredClone(head)];
  function at(t:number) {
    const target=Math.floor(clamp(t,first,end));
    if(head.w.tick>target||target-head.w.tick>10*HZ){
      const index=Math.min(stamps.length-1,Math.floor((target-first)/(10*HZ)));
      if(head.w.tick>target||stamps[index].w.tick>head.w.tick)head=structuredClone(stamps[index]);
    }
    const {w,orders}=head;
    while(w.tick<target&&w.phase!=='result'){
      while(changes[head.next]?.[0]===w.tick+1){
        const [,seat,order]=changes[head.next++];
        orders[seat]=order;
      }
      const before=w.sales.length;
      step(w,orders);
      for(let i=before;i<w.sales.length;i++){
        const receipt=take.expected[i-prior];
        if(receipt?.id!==w.sales[i].id||receipt.tick!==w.sales[i].tick)
          throw Error('Replay mismatch at tick '+w.tick);
      }
      if(w.tick===end&&w.sales.length!==prior+take.expected.length)
        throw Error('Incomplete replay');
      if(w.tick-first===stamps.length*10*HZ)stamps.push(structuredClone(head));
    }
    return w;
  }
  return {first,end,at};
}

/** These are real received frames. Blend geometry between two neighbouring
 * observations only. Receipts, hook ownership and all state changes appear
 * at the timestamp of the actual observation, never earlier. */
function received(take:Extract<Take,{version:2}>) {
  const frames:World[]=[];
  for(const view of take.frames) {
    const prev=frames.at(-1);
    const w=unpack(view,prev?.sales);
    if(!w||prev&&(w.tick<prev.tick||w.seed!==prev.seed))throw Error('Interrupted record');
    frames.push(w);
  }
  const first=frames[0].tick,end=frames.at(-1)!.tick;
  function at(t:number):World {
    let lo=0,hi=frames.length;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(frames[mid].tick>t)hi=mid;
      else lo=mid;
    }
    const w=frames[lo],b=frames[lo+1];
    if(!b||t<=w.tick||b.leg!==w.leg||b.phase!==w.phase||b.tick-w.tick>16)return w;
    const f=(t-w.tick)/(b.tick-w.tick);
    return {...w,tick:t,elapsed:w.elapsed+t-w.tick,crew:w.crew.map((p,i)=>{
      const q=b.crew[i];
      return {...p,x:lerp(p.x,q.x,f),y:lerp(p.y,q.y,f)};
    }),cargo:w.cargo.map(p=>{
      const q=b.cargo.find(c=>c.id===p.id);
      if(!q||q.born!==p.born||Math.abs(q.a-p.a)>.7)return p;
      return {...p,x:lerp(p.x,q.x,f),y:lerp(p.y,q.y,f),a:lerp(p.a,q.a,f)};
    })};
  }
  return {first,end,at};
}

export const source = (take:Take) => take.version===3 ? commands(take) : received(take);
