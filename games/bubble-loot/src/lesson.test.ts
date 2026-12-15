import { describe, expect, it } from 'vitest';
import { Lens } from './camera';
import { HZ } from './contact';
import { tick } from './crew';
import { scene } from './resort';
import { cleat, voyage } from './voyage';
import { tip } from './words';

function practice() {
  const w = voyage([{ name: 'I', bot: false }, { name: 'II', bot: true }], 223, true);
  function go(n: number, x=0, y=0, action: 'fish' | 'ping' | 'stroke' | '' = '') {
    for (let i=0; i<n; i++) tick(w,[{ x, y, fish: !i && action === 'fish',
      ping: !i && action === 'ping' ? true : undefined, stroke: !i && action === 'stroke' }]);
  }
  function missLamp() {
    go(290,0,0,'fish');
    expect(w.bank).toBe(0);
    expect(w.training).toBe(1);
    // When squeezed under the beam the diver slips sideways, never through it.
    expect(w.crew[0].y).toBeLessThan(3.1);
    go(1,0,0,'fish'); go(19);
    expect(w.crew[0].hook).toBeNull();
    go(1,0,0,'fish'); go(10,1,0,'stroke'); go(700);
    expect(w.training).toBe(3);
    expect(w.bank).toBe(2);
    expect(w.leg).toBe(2);
    expect(scene(w).tide).toBe(-0.12);
  }
  return { w, go, missLamp };
}

describe('the lesson plays the same opera door', () => {
  it('retires the lamp stroke hint as soon as the real impulse sends it clear',()=>{
    const {w,go}=practice();
    go(290,0,0,'fish');go(1,0,0,'fish');go(19);go(1,0,0,'fish');
    expect(tip('ru',w,false)).toMatch(/Гребок вправо/);
    go(1,1,0,'stroke');
    expect(w.crew[0].strokeHit).toBe(31);
    expect(w.cargo[0].vy).toBeLessThan(0);
    for(let i=0;i<700&&w.bank===0;i++){
      if(!tip('ru',w,false).includes('Курс на сетку')||!tip('en',w,true).includes('On target'))
        throw Error('Repeating a successful stroke at '+w.tick);
      go(1,i<9?1:0);
    }
    expect(w.bank).toBe(2);
  });

  it('lets a novice take the low end through a broad window, with the original 180-tick lift inside', () => {
    const {w, missLamp} = practice();
    missLamp();
    for (let wait = 130; wait <= 310; wait += 10) {
      const trial = structuredClone(w);
      for (let i=0; i<wait + 800; i++) tick(trial, [{x:0,y:0,fish:i===0,ping:i===wait ? true : undefined}]);
      expect(trial.bank, String(wait)).toBe(9);
    }
  });

  it('lets the leg roll past the beam without recommending release, including E at 3.2 seconds', () => {
    const {w,missLamp}=practice();
    missLamp();
    for(const wait of [130,188,189,190,191,192,193,194,195,209,220,226]){
      const trial=structuredClone(w);
      const bad:number[]=[];
      for(let i=0;i<1000&&trial.phase==='dive';i++){
        tick(trial,[{x:0,y:0,fish:i===0,ping:i===wait?true:undefined}]);
        if(tip('ru',trial,false).startsWith('Заклинило')||tip('en',trial,true).startsWith('Wedged'))
          bad.push(i);
      }
      expect(bad,'delay '+wait).toEqual([]);
      expect(trial.sales.map(s=>s.id)).toEqual([31,201]);
      expect(trial.bank).toBe(9);
    }
  });

  it('keeps the release hint for a sustained two-grip jam and clears it when the diver releases',()=>{
    const {w,go,missLamp}=practice();
    missLamp();
    go(1,0,0,'ping');go(1,0,0,'fish');go(300);
    expect(tip('ru',w,false)).toMatch(/Заклинило/);
    go(3*HZ);
    expect(tip('en',w,true)).toMatch(/Wedged/);
    expect(w.bank).toBe(2);
    go(1,0,0,'fish');
    expect(tip('ru',w,true)).toMatch(/нижней ручке/);
    expect(w.doorPause).toBeUndefined();
  });

  it.each(['together','opposite'])('rescues a %s miss in place with a release, approach and second grip', choice => {
    const {w, go, missLamp} = practice();
    missLamp();
    go(choice==='together'?1:180,0,0,'ping'); go(1,0,0,'fish'); go(513);
    expect(w.training).toBe(5);
    expect(w.bank).toBe(2);
    expect(w.open).toBe(true);
    expect(w.crew.every(p => p.hook)).toBe(true);
    go(1,0,0,'fish');
    expect(w.crew[1].hook).toEqual({id:201,hand:1});
    if(choice==='together') {go(36,0,-1);go(21,1);go(80);}
    else {go(14,1);go(95);}
    go(1,0,0,'fish');
    for(let i=0;i<420;i++){
      go(1);
      if(tip('ru',w,false).includes('Заклинило'))throw Error('Release hint during recovery at '+w.tick);
    }
    expect(w.phase).toBe('result');
    expect(w.bank).toBe(9);
    expect(w.sales.map(p => p.id)).toEqual([31,201]);
    expect(w.tick).toBeLessThan(80*HZ);
  });

  it.each([
    { lead: 0, right: 81, up: 43 },
    { lead: 180, right: 24, up: 66 },
  ])('keeps the free grip in sight even ten seconds after releasing (lead $lead)', ({lead,right,up}) => {
    const {w, go, missLamp} = practice();
    missLamp();
    tick(w,[{x:0,y:0,ping:true,fish:lead===0}]);
    if (lead) {
      go(lead-1);
      go(1,0,0,'fish');
    }
    go(19*HZ);
    expect(w.training).toBe(5);
    expect(tip('ru',w,false)).toMatch(/Заклинило/);
    const views = [
      [1366,768,67,108], [568,320,49,86], [844,390,59,61], [320,568,99,160], [390,844,99,157],
    ].map(([width,height,top,bottom])=>{
      const lens=new Lens();
      lens.resize(width,height);
      lens.aim('follow',w,scene(w),0,1);
      return {lens,top,bottom};
    });
    let clearance=Infinity;
    for(let i=0;i<=10*HZ;i++){
      go(1,0,0,i===0?'fish':'');
      const s=scene(w), free=cleat(w.cargo[0],0);
      for(const {lens,top,bottom} of views){
        lens.aim('follow',w,s,0,1/HZ);
        const p=lens.project(free,.67), diver=lens.project(w.crew[0],.72);
        const edge=(x:number,y:number)=>Math.min(x,lens.width-x,y-top,lens.height-y-bottom);
        clearance=Math.min(clearance,edge(p.x,p.y)-15,edge(diver.x,diver.y)-.38*lens.scale);
      }
    }
    expect(clearance).toBeGreaterThan(0);
    expect(w.bank).toBe(2);
    expect(tip('ru',w,true)).toContain('ручка выше');
    expect(tip('en',w,false)).toContain('above you');
    go(right,1);go(up,0,1);go(1,0,0,'fish');
    expect(w.crew[0].hook).toEqual({id:201,hand:0});
    for(let i=0;i<600&&w.phase==='dive';i++)go(1);
    expect(w.bank).toBe(9);
    expect(w.sales.map(p=>p.id)).toEqual([31,201]);
  });

  it('does not pass on blind repeats or make a seventh district', () => {
    const {w,go} = practice();
    for(let i=0;i<80;i++)go(HZ,0,0,'fish');
    expect(w.bank).toBe(0);
    expect(w.phase).toBe('result');
    expect(w.tick).toBe(80*HZ);
  });
});
