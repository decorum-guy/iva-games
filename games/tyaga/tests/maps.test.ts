import { expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { TyagaWorld } from '../src/server-world/world';
import { observedGround } from '../src/bots';
import { footWaypoint, type NavigationMemory } from '../src/bots/navigation';
import { clamp, V } from '../src/core/math';
import { evidence } from './evidence';

it('Quarry junctions share the real main-road grade and bots query the actual triangle surface',async()=>{
 const w=await TyagaWorld.create({matchId:'junction-geometry-fixture',mapId:'quarry',mode:'practice',participants:[{participantId:'human',displayName:'Human',seatIndex:0,bot:false},{participantId:'other',displayName:'Other',seatIndex:1,bot:false}]});
 try{
  const view=w.view('human');
  for(const x of [83,84,85,86,87,88,89,90,91])for(const z of [46.8,48,49.2]){
   const expected=-4+4*clamp((x-72)/18,0,1),physical=w.ground(V(x,4,z),10)?.point.y,observed=observedGround(view,V(x,2,z));
   expect(physical).toBeCloseTo(expected,3);expect(observed).toBeCloseTo(physical!,3);
  }
  // Outside the junction's actual triangles, the first solid surface is the basin floor.
  const basinProbe=V(80.5,2,60);
  expect(w.ground(basinProbe,6)).toBeNull();
  expect(w.ground(basinProbe,10)?.point.y).toBeCloseTo(-6,3);
  expect(observedGround(view,basinProbe)).toBeCloseTo(-6,3);
 }finally{w.dispose();}
});

it('Quarry shelf is physically higher at the Z46 side and lower at Z50',async()=>{
 const w=await TyagaWorld.create({matchId:'shelf-crossfall-fixture',mapId:'quarry',mode:'practice',participants:[{participantId:'human',displayName:'Human',seatIndex:0,bot:false},{participantId:'other',displayName:'Other',seatIndex:1,bot:false}]});
 try{
  const view=w.view('human');
  // Sample 25 cm inside each authored edge on the constant-bank section.
  const samples=[125.5,130.5,139.5].map(x=>({x,high:w.ground(V(x,10,46.25),20)?.point.y,low:w.ground(V(x,10,49.75),20)?.point.y,observedHigh:observedGround(view,V(x,8,46.25)),observedLow:observedGround(view,V(x,8,49.75))}));
  evidence('R05-quarry-shelf-crossfall',{highSideZ:46,lowSideZ:50,probeZ:[46.25,49.75],samples});
  const expectedDrop=3.5*Math.tan(18*Math.PI/180)/Math.cos(Math.atan2(4,26));
  for(const s of samples){
   expect(s.high).toBeDefined();expect(s.low).toBeDefined();expect(s.high!-s.low!).toBeCloseTo(expectedDrop,3);
   expect(s.observedHigh).toBeCloseTo(s.high!,3);expect(s.observedLow).toBeCloseTo(s.low!,3);
  }
  const shelfHeight=(x:number,z:number)=>{
   const bank=18*Math.PI/180*clamp(Math.min((x-120)/4,(146-x)/6),0,1);
   return 4*clamp((x-120)/26,0,1)+(48-z)*Math.tan(bank)/Math.cos(Math.atan2(4,26));
  };
  for(const z of [46.35,49.65])for(let x=120;x<=146;x++){
   for(const probeX of [x-.075,x+.075]){
    const probe=V(probeX,8,z),physical=w.ground(probe,15)?.point.y;
    expect(physical).toBeCloseTo(shelfHeight(probeX,z),2);
    expect(observedGround(view,probe)).toBeCloseTo(physical!,3);
   }
  }
 }finally{w.dispose();}
});

it('supports the turning truck on the same continuous visible surface up the ridge switchback',async()=>{
 const w=await TyagaWorld.create({matchId:'ridge-turning-apron',mapId:'ridge',mode:'practice',participants:[{participantId:'human',displayName:'Human',seatIndex:0,bot:false},{participantId:'mate',displayName:'Mate',seatIndex:1,bot:false}]});
 try{
  const view=w.view('human');
  for(const [x,z,height] of [[27,50,0],[29,34,2.2*12/14],[30,27,2.2],[32,24,2.2],[54,26,2.2+3.8*18/24],[56,26,2.2+3.8*20/24],[71,33,8]]){
   const probe=V(x,16,z),physical=w.ground(probe,25)?.point.y;
   expect(physical).toBeCloseTo(height,2);
   expect(observedGround(view,probe)).toBeCloseTo(physical!,3);
  }
 }finally{w.dispose();}
});

it('finds a continuous route to camp from the supported edge of the Valley ford', async () => {
  const w = await TyagaWorld.create({ matchId: 'mixed-crew-ford', mapId: 'valley', participants: [
    { participantId: 'driver', displayName: 'Driver', seatIndex: 0, bot: false },
    { participantId: 'helper', displayName: 'Helper', seatIndex: 1, bot: true },
  ] });
  try {
    const view = w.view('helper');
    const start = V(36.6706, .7639, 41.4313), camp = V(75.6602, 1.0318, 30.2911);
    const memory: NavigationMemory = {};
    expect(observedGround(view, start)).toBeNull();
    const next = footWaypoint(view, start, camp, memory, 10, observedGround);
    expect(next).not.toEqual(start);
    expect(memory.path?.at(-1)).toEqual(camp);
    expect(memory.path?.some(point => point.x > 40 && point.x < 60 && point.z >= 49)).toBe(true);
    for (const point of memory.path ?? []) expect(observedGround(view, V(point.x, point.y + 1, point.z))).not.toBeNull();
  } finally { w.dispose(); }
});

it('preserves the physical opening through a Quarry rock eye at the published attachment point', async () => {
  const w = await TyagaWorld.create({ matchId: 'quarry-rock-eye', mapId: 'quarry', participants: [
    { participantId: 'driver', displayName: 'Driver', seatIndex: 0, bot: false },
    { participantId: 'crew', displayName: 'Crew', seatIndex: 1, bot: false },
  ] });
  try {
    const id = 'shelf-ring-2', eye = w.socket(id, 'ring')!.world;
    expect(eye).toEqual({ x: 140, y: 4.5, z: 44 });
    const through = (x: number, y: number) => w.physics.castRay(
      new RAPIER.Ray(V(eye.x + x, eye.y + y, eye.z + .45), V(0, 0, -1)), .9, true,
      undefined, undefined, undefined, undefined, collider => w.state.colliderBodies[collider.handle] === id,
    );
    expect(through(0, 0)).toBeNull();
    expect(through(.12, 0)).not.toBeNull();
    expect(through(0, -.16 * 80 / 93)).not.toBeNull();
  } finally { w.dispose(); }
});
