import { describe, expect, it } from 'vitest';
import { pose, front } from './album';
import { step } from './dive';
import { embark, load, voyage } from './voyage';
import { project, unpack } from './wire';
import { balance, notice, receipt, signature } from './words';

function exchange(pause:number,cover=false) {
  const w=voyage([{name:'I',bot:false},{name:'II',bot:false}],1);
  embark(w,2,1,false);
  const lamp=load({id:231,kind:'flamingo'},0,.6);
  w.cargo=[lamp];w.stock=[];w.remaining=1;
  Object.assign(w.crew[0],{x:-.64,y:1.415});
  Object.assign(w.crew[1],{x:.81,y:3.74,substitute:cover});
  let turn=false,exposed=false;
  for(let i=0;i<1150&&w.phase==='dive';i++){
    step(w,[{x:0,y:0,fish:i===0||i===240},{x:0,y:0,fish:i===240+pause}]);
    if(lamp.vy<-.24)turn=true;
    if(lamp.rescued>=0&&!exposed){
      expect(turn).toBe(true);
      exposed=true;
      const shot=lamp.photo!;
      expect(shot.event).toBe('rescue');
      expect(shot.objects[0][3]).toBeCloseTo(lamp.y,3);
      expect(shot.objects[0][5]).toBeGreaterThan(.13);
      expect(shot.tick).toBe(w.tick);
      expect(shot.divers[1][10]).toBe(lamp.id);
      expect(w.bank).toBe(0);
      expect(w.album).toBeUndefined();
      expect(project(w,1)).not.toHaveProperty('album');
      w.crew[1].substitute=false;
    }
  }
  expect(w.bank).toBe(2);
  expect(w.sales).toHaveLength(1);
  expect(w.sales[0].team).toBe(3);
  expect(project(w,0)).not.toHaveProperty('album');
  w.phase='result';
  return w;
}

describe('Ship’s log',()=>{
  it('distinguishes changing hands before a fall from saving a sinking lamp',()=>{
    for(const pause of [35,60]) {
      const w=exchange(pause);
      expect(w.sales[0].rescued).toBe(-1);
      expect(front(w)?.event).toBe('lift');
    }
    for(const pause of [79,80,95,115,130,145]){
      const w=exchange(pause);
      expect(w.sales[0].rescued).toBe(1);
      const view=project(w,0);
      const photo=front(unpack(view)!)!;
      expect(photo.hero).toBe(1);
      expect(photo.tick).toBeLessThan(w.sales[0].tick);
      const stage=pose(w,photo);
      expect(stage.crew[1].hook?.id).toBe(231);
      expect(stage.cargo[0].id).toBe(231);
      expect(stage.bank).toBe(0);
      expect(w.bank).toBe(2);
      expect(view.album).toEqual(w.album);
      photo.divers[1][0]=200;
      expect(front(w)?.divers[1][0]).toBeLessThan(3);
    }
  });
  it('retains the actual substitute and one shared price',()=>{
    const w=exchange(95,true);
    const shot=front(w)!;
    expect(shot.divers[1][13]).toBe(1);
    expect(w.sales[0].sub).toBe(1);
    const event=w.cues.find(c=>c.type==='rescue')!;
    expect(notice('ru',w,1,event)).toContain('Бот');
    expect(signature(w,'en',1,true)).toContain('Bot');
    expect(receipt('ru','piano',7)).toBe('Рояль · +7 в общую кассу');
    expect(balance('ru',w)).toBe('До выкупа ещё 166');
  });
});
