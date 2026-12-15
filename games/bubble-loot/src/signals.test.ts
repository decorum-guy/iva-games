import { describe, expect, it } from 'vitest';
import { tick } from './crew';
import { step } from './dive';
import { channel } from './pilot';
import { LARGE, scene } from './resort';
import { target } from './swimmer';
import { embark, holder, load, still, voyage } from './voyage';
import { project } from './wire';

function start(n=4) {
  const w=voyage(Array.from({length:n},(_,i)=>({name:'Suit '+i,bot:i!==0})),1);
  Object.assign(w.crew[0],{x:-1.64,y:1.04});
  return w;
}

describe('An invitation to a grip',()=>{
  it('rounds a vertical load to answer E at the grip next to the seabed',()=>{
    for(const kind of LARGE)for(const sign of [-1,1])for(const side of [-1,1] as const){
      const w=start(2);
      embark(w,2,side,true);
      w.open=true;w.elapsed=w.tick=8000;
      const {floor}=scene(w),x=6.77*side;
      const b=load({id:202,kind},x,floor);
      b.y+=b.hx;b.a=sign*Math.PI/2;b.home.y+=b.hy;b.rest.y+=b.hy;
      w.cargo=[b];w.stock=[];
      const [caller,helper]=w.crew;
      Object.assign(caller,{x:x-side*1.04,y:b.y+b.hx-.13});
      Object.assign(helper,{x,y:b.y+b.hx+.34});
      tick(w,[{...still(),fish:true}]);
      tick(w,[{...still(),ping:true}]);
      expect(caller.hook?.id).toBe(b.id);
      expect(caller.ping?.hand).toBe(sign===1?0:1);
      const startY=b.y;
      for(let i=0;i<120&&!helper.hook;i++)tick(w,[still()]);
      expect(helper.hook).toEqual({id:b.id,hand:caller.ping?.hand});
      expect(Math.abs(helper.x-x)).toBeGreaterThan(b.hy);
      for(let i=0;i<190;i++)tick(w,[still()]);
      expect(b.y).toBeGreaterThan(startY+1);
    }
  });

  it('closes on the real face of an inclined load drifting away under the surface',()=>{
    for(const kind of LARGE)for(const side of [-1,1] as const){
      const w=voyage([{name:'I',bot:true},{name:'II',bot:true}],18569);
      embark(w,3,side,false); w.open=true;w.elapsed=w.tick=4000;
      const b=load({id:302,kind},-2.8*side,8.49);
      b.a=-.95*side;b.vx=-side*.26;b.lastLift=w.tick;
      w.cargo=[b];w.stock=[];w.remaining=1;
      const [lead,helper]=w.crew;
      Object.assign(lead,{x:-.75*side,y:8.6,since:3000,hook:{id:b.id,hand:side<0?0:1}});
      Object.assign(helper,{x:-4.41*side,y:8.5,since:2200,hook:{id:b.id,hand:side<0?1:0}});
      for(let i=0;i<60;i++)tick(w);
      expect(helper.cooldown).toBeGreaterThan(0);
      expect(Math.sign(b.vx)).toBe(side);
      for(let i=0;i<180&&!w.sales.length;i++)tick(w);
      expect(w.bank).toBe(7);
      expect(w.sales.map(s=>s.id)).toEqual([302]);
    }
  });

  it('guides a small find around the occupied opera door, returning to the short route when clear',()=>{
    const w=start(2);
    embark(w,2,1,false);w.open=true;
    const piano=load({id:201,kind:'piano'},0,3.1);
    const lamp=load({id:231,kind:'lamp'},-.7,1);
    w.cargo=[piano,lamp];
    const s=scene(w);
    expect(channel(w,s,lamp)).toBeLessThan(-5);
    lamp.x=.7;
    expect(channel(w,s,lamp)).toBeGreaterThan(5);
    expect(channel(w,s,piano)).toBe(0);
    piano.y=6;
    expect(channel(w,s,lamp)).toBe(0);
  });

  it('starts the wide detour below the shelf for a called safe, but respects a turn in progress',()=>{
    for(const side of [-1,1] as const)for(const x of [-3.8,0,3.8]){
      const w=voyage([{name:'I',bot:false},{name:'II',bot:true}],223);
      embark(w,2,side,true);
      w.open=true;w.elapsed=w.tick=4200;
      const s=scene(w);
      const b=load({id:202,kind:'safe'},x,s.floor+.75);
      w.cargo=[b];w.stock=[];w.remaining=1;
      const [caller,helper]=w.crew;
      Object.assign(caller,{x:x-1.55,y:b.y+.1});
      Object.assign(helper,{x:x+1.55,y:b.y+.1});
      tick(w,[{...still(),fish:true}]);
      tick(w,[{...still(),ping:true}]);
      expect(caller.hook?.id).toBe(b.id);
      let wing=false;
      for(let i=0;i<2700&&w.phase==='dive';i++){
        if(b.y>3.64&&b.y<4.1&&Math.abs(b.x)>4.8)wing=true;
        tick(w,[still()]);
      }
      expect(wing).toBe(true);
      expect(w.bank).toBe(7);
      expect(w.sales.map(e=>e.id)).toEqual([202]);

      // A diver who already put the nose through the middle can finish it.
      const entered=load({id:203,kind:'safe'},0,3.25);
      entered.a=Math.PI/2;
      expect(Math.abs(channel(w,s,entered))).toBe(0);
    }
  });

  it('keeps the raised handle through a real descent and a second inflation, but frees it if nobody comes',()=>{
    for(const returns of [false,true]){
      const w=voyage([{name:'I',bot:false},{name:'II',bot:true}],223);
      embark(w,2,1,true);
      w.open=true;w.elapsed=w.tick=4200;
      const x=6.82, b=load({id:202,kind:'safe'},x,scene(w).floor+.75);
      w.cargo=[b];w.stock=[];w.remaining=1;
      const [diver,helper]=w.crew;
      Object.assign(diver,{x:x+1.55,y:b.y+.1});
      Object.assign(helper,{x:x-1.55,y:b.y+.1});
      // Swim up into the gallery. The other end stands on the floor.
      for(let i=0;i<570;i++)tick(w,[{x:0,y:i<180?1:0}]);
      expect(helper.hook).toEqual({id:b.id,hand:0});
      const since=helper.since;
      if(!returns){
        for(let i=0;i<180;i++)tick(w,[still()]);
        expect(helper.hook).toBeNull();
        continue;
      }
      for(let i=0;i<240&&!diver.hook;i++){
        const fish=!!target(w,scene(w),diver,still());
        const x=diver.y < -9.1 ? -1 : diver.y < -5.2 && diver.x < 8.08 ? 1 : 0;
        tick(w,[fish?{...still(),fish:true}:{x,y:-1}]);
      }
      expect(diver.hook).toEqual({id:b.id,hand:1});
      const y=b.y;
      for(let i=0;i<90;i++)tick(w,[still()]);
      expect(helper.since).toBe(since);
      expect(helper.hook).toEqual({id:b.id,hand:0});
      expect(b.y).toBeGreaterThan(y+.2);
      for(let i=0;i<1800&&w.phase==='dive';i++)tick(w,[still()]);
      expect(w.bank).toBe(7);
      expect(w.sales.map(e=>e.id)).toEqual([202]);
    }
  });

  it('E points at the other end of the safe and calls a single bot',()=>{
    const w=start();
    tick(w,[{x:0,y:0,fish:true}]);
    expect(w.crew[0].hook).toEqual({id:1,hand:0});
    tick(w,[{x:0,y:0,ping:true}]);
    expect(w.crew[0].ping).toMatchObject({id:1,hand:1});
    for(let i=0;i<118;i++)tick(w,[still()]);
    const replies=w.cues.filter(c=>c.type==='reply');
    expect(replies).toHaveLength(1);
    expect(holder(w,1,1)?.seat).toBe(replies[0].seat);
    expect(holder(w,1,0)?.seat).toBe(0);
    expect(w.crew.filter(d=>d.hook&&d.hook.id!==1)).toHaveLength(2);
    expect(project(w,0).crew[0].ping).not.toHaveProperty('helper');
  });
  it.each([0,1])('keeps hand %i for the responder while the caller is still swimming',hand=>{
    const w=start();
    step(w,[{x:0,y:0,ping:{id:1,hand}},still(),still(),still()]);
    for(let i=0;i<100;i++)tick(w,[still()]);
    expect(w.cues.filter(c=>c.type==='reply')).toHaveLength(1);
    expect(holder(w,1,hand)?.bot).toBe(true);
    expect(holder(w,1,1-hand)).toBeUndefined();
  });
  it('clears a sold signal instead of pointing back to an empty hook',()=>{
    const w=start(2);
    const lamp=w.cargo[1];
    Object.assign(lamp,{x:.43,y:8.496,vy:1,lastLift:1});
    step(w,[{x:0,y:0,ping:{id:lamp.id,hand:0}},still()]);
    expect(w.bank).toBe(2);
    expect(w.crew[0].ping).toBeNull();
  });
});

describe('The first decision belongs to the diver',()=>{
  it.each([2,3,4])('leaves the first lamp in reach with %i seats',n=>{
    const w=voyage(Array.from({length:n},(_,i)=>({name:'Suit '+i,bot:i!==0})),13947);
    for(let i=0;i<148;i++)tick(w,[still()]);
    expect(holder(w,31,0)).toBeUndefined();
    tick(w,[{...still(),fish:true}]);
    expect(holder(w,31,0)?.seat).toBe(0);
    expect(w.crew.some(d=>d.bot&&d.hook)).toBe(true);
  });
  it.each([0,1,2,3,4,5])('holds the far end, keeping the approaching seat’s grip open in district %i',leg=>{
    for(const dir of [1,-1] as const) {
      const w=voyage(Array.from({length:4},(_,i)=>({name:'Suit '+i,bot:i>=2})),13947);
      embark(w,leg,dir,false);
      for(let i=0;i<60;i++)tick(w,[still(),still()]);
      const hand=dir===1?1:0;
      expect(holder(w,w.gateId,1-hand)?.bot).toBe(true);
      expect(holder(w,w.gateId,hand)).toBeUndefined();
      expect(w.crew.some(d=>d.bot&&d.hook&&d.hook.id!==w.gateId)).toBe(true);
      // In the kitchen the tablecloth lifts this diver too. Hold Down
      // until the very same ring as in the live HUD appears.
      for(let i=0;i<60&&!target(w,scene(w),w.crew[1],still());i++)
        tick(w,[still(),{x:0,y:-1}]);
      expect(target(w,scene(w),w.crew[1],still())).toEqual({id:w.gateId,hand});
      tick(w,[still(),{...still(),fish:true}]);
      expect(holder(w,w.gateId,hand)?.seat).toBe(1);
    }
  });
});
