import { describe, expect, it } from 'vitest';
import { cosine, sine } from './contact';
import { source } from '../scripts/take';
import { step } from './dive';
import { embark, still, voyage, type Order } from './voyage';
import { project } from './wire';

describe('portable playback',()=>{
  it('resolves both small deviations from plumb and a full leg of accumulated turns',()=>{
    let worst=0;
    for(let i=-640;i<=640;i++)for(const r of [-.786,-.71,-.07,-1e-8,0,1e-8,.46,.78]){
      const a=i*Math.PI*.5+r;
      worst=Math.max(worst,Math.abs(sine(a)-Math.sin(a)),Math.abs(cosine(a)-Math.cos(a)));
    }
    expect(worst).toBeLessThan(3e-15);
  });

  it('can rewind over the aperture without replaying the sale twice',()=>{
    const w=voyage([0,1].map(i=>({bot:false,name:'Diver '+i})),223);
    embark(w,2,1,false);
    for(const d of w.crew) Object.assign(d,{x:d.seat?1.37:-1.37,y:1.06});
    const initial=w.crew.map(still);
    step(w,initial);
    const start=structuredClone(w);
    const changes:[number,number,Order][]=[];
    for(let i=0;i<720&&!w.bank;i++){
      const commands=initial.map((c,j)=>{
        const time=j*180;
        if(i!==time&&i!==time+1)return c;
        const order:Order={...c,fish:i===time};
        changes.push([w.tick+1,j,order]);
        return order;
      });
      step(w,commands);
    }
    expect(w.bank).toBe(7);
    const end=w.tick;
    const tape=source({version:3,n:2,seed:w.seed,start,initial,end,changes,expected:w.sales});
    for(const time of [end,182,2,1,end-1,258,end,end,1,end]){
      const frame=tape.at(time);
      expect(frame.bank).toBe(time===end?7:0);
      if(time===end)expect(frame.sales).toEqual(w.sales);
    }
    expect(tape.at(end).cargo.some(b=>b.id===201)).toBe(false);
  });

  it('waits for the observed snapshot before showing a sale or a hook',()=>{
    const w=voyage([0,1].map(i=>({bot:false,name:'Diver '+i})),223);
    const atStart=project(w,0);
    step(w,[{...still(),fish:true},still()]);
    const attached=project(w,0);
    const lamp=w.cargo.find(b=>b.id===31)!;
    Object.assign(lamp,{x:0,y:8.499,vy:1});
    for(let i=0;i<5;i++)step(w,[still(),still()]);
    expect(w.bank).toBe(2);
    const paid=project(w,0);
    const tape=source({version:2,frames:[atStart,attached,paid]});
    expect(tape.at(0).crew[0].hook).toBeNull();
    expect(tape.at(5).crew[0].hook).toEqual({id:31,hand:0});
    expect(tape.at(5).bank).toBe(0);
    expect(tape.at(6).bank).toBe(2);
    expect(tape.at(6).crew[0].hook).toBeNull();
    expect(tape.at(1).sales).toEqual([]);
  });
});
