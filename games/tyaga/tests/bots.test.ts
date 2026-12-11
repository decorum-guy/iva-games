import { expect, it } from 'vitest';
import { TyagaWorld } from '../src/server-world/world';
import { NEUTRAL_INPUT } from '../src/core/config';
import { V, add, distance } from '../src/core/math';
import { evidence } from './evidence';
it('waits inside the parked camp with six crew members and reports the three-second readiness delay',async()=>{
 const participants=Array.from({length:6},(_,seatIndex)=>({
  participantId:`crew-${seatIndex}`,displayName:`Crew ${seatIndex}`,seatIndex,bot:seatIndex>0&&seatIndex<5,
 }));
 const w=await TyagaWorld.create({matchId:'six-in-camp',mapId:'valley',participants});
 try{
  for(const id of ['truck','cargo-1','cargo-2','cargo-3','equipment-crate']){
   const body=w.body(id);
   body.setTranslation(add(body.translation(),V(63.44,0,.15)),true);
   body.setLinvel(V(),true);
   body.setAngvel(V(),true);
  }
  const places=[[78.2,33.41],[72.95,34.75],[71.7,30.9],[72.36,34.85],[71.63,30.3],[70.23,33.87]];
  for(const [seat,[x,z]] of places.entries()){
   const body=w.body(`person:crew-${seat}`);
   body.setTranslation(V(x,.88,z),true);
   body.setLinvel(V(),true);
  }
  let firstReady=0,waitingShown=false;
  for(let n=0;n<360;n++){
   w.step();
   const status=w.view('crew-0').checkpoint;
   if(!status.ready&&status.reason.en==='Stay still for three seconds')waitingShown=true;
   if(status.ready&&!firstReady)firstReady=w.state.tick;
   if(firstReady)expect(status.ready).toBe(true);
  }
  expect(waitingShown).toBe(true);
  expect(firstReady).toBeGreaterThanOrEqual(180);
  expect(w.state.events.some(e=>e.type==='jump')).toBe(false);
  expect(w.action('crew-0',{type:'checkpoint',checkpointId:'valley-cp1'}).result.ok).toBe(true);
  expect(w.action('crew-5',{type:'vote',yes:true}).result.ok).toBe(true);
  expect(w.state.checkpointId).toBe('valley-cp1');
  evidence('six-person-parked-camp',{firstReady,grounded:Object.values(w.state.characters).map(c=>c.grounded),checkpointId:w.state.checkpointId});
 }finally{w.dispose();}
});
it('lands on successive river stones on the way from the start to the waiting crew',async()=>{
 const w=await TyagaWorld.create({matchId:'helper-stone-crossing',mapId:'valley',participants:[
  {participantId:'host',displayName:'Host',seatIndex:0,bot:false},
  {participantId:'helper',displayName:'Helper',seatIndex:1,bot:true},
 ]});
 try{
  for(const id of ['truck','cargo-1','cargo-2','cargo-3','equipment-crate']){
   const body=w.body(id);
   body.setTranslation(add(body.translation(),V(63.4,0,.17)),true);
  }
  w.body('person:host').setTranslation(V(78.18,.875,33.42),true);
  w.body('person:helper').setTranslation(V(19.99,.875,30.65),true);
  const landings=new Set<string>();
  for(let n=0;n<1600&&!w.view('host').checkpoint.ready;n++){
   w.step();
   const support=w.state.characters.helper.groundBodyId;
   if(support?.startsWith('surface:river-step-'))landings.add(support);
  }
  expect(landings.size).toBe(5);
  expect(w.view('host').checkpoint.ready).toBe(true);
  expect(w.state.events.some(e=>e.type==='rescue-start')).toBe(false);
 }finally{w.dispose();}
});

it('steps onto the bypass from its physical lip and brings all six seats to the finish',async()=>{
 const participants=Array.from({ length:6 },(_,seatIndex)=>({
  participantId:`crew-${seatIndex}`,displayName:`Crew ${seatIndex}`,seatIndex,bot:seatIndex>0&&seatIndex<5,
 }));
 const w=await TyagaWorld.create({matchId:'six-at-valley-finish',mapId:'valley',participants});
 try{
  for(const id of ['truck','cargo-1','cargo-2','cargo-3','equipment-crate']){
   const body=w.body(id);
   body.setTranslation(add(body.translation(),V(155.39,6,.15)),true);
   body.setLinvel(V(),true);
   body.setAngvel(V(),true);
  }
  // The fourth helper's capsule still touches the horizontal road, while a
  // vertical centre ray and the first diagonal step towards the goal miss it.
  const places=[[170.15,33.46],[164.95,34.65],[163.7,31.15],[166.49,34.59],[153.5484,39.89265],[161.4,33.34]];
  for(const [seat,[x,z]] of places.entries()){
   const body=w.body(`person:crew-${seat}`);
   body.setTranslation(V(x,seat===4?6.858324:6.875,z),true);
   body.setLinvel(V(),true);
  }
  let readyAt=0;
  for(let n=0;n<800&&!readyAt;n++){
   w.step();
   if(w.view('crew-0').finishReady)readyAt=w.state.tick;
  }
  expect(readyAt).toBeGreaterThan(180);
  expect(w.body('person:crew-4').translation().x).toBeGreaterThan(160);
  expect(w.state.events.some(e=>e.type==='rescue')).toBe(false);
  expect(w.action('crew-0',{type:'finish'}).result.ok).toBe(true);
  expect(w.action('crew-5',{type:'vote',yes:true}).result.ok).toBe(true);
  expect(w.view('crew-0').outcome?.success).toBe(true);
 }finally{w.dispose();}
});

it('a helper reaches the real free deck handle and cooperates through normal commands',async()=>{
 const w=await TyagaWorld.create({matchId:'bot-carry',mapId:'tutorial',participants:[{participantId:'human',displayName:'Human',seatIndex:0,bot:false},{participantId:'helper',displayName:'Helper',seatIndex:1,bot:true}]});
 try{
  w.body('person:human').setTranslation(V(17,.9,22),true);for(let i=0;i<10;i++)w.step();
  expect(w.action('human',{type:'grab',itemId:'training-heavy',handleId:'handle-0'}).result.ok).toBe(true);
  expect(w.action('human',{type:'bot-order',participantId:'helper',task:'carry',targetId:'training-heavy'}).result.ok).toBe(true);
  let arrived=-1;for(let i=0;i<1200;i++){w.step();if(w.state.characters.helper.holding?.itemId==='training-heavy'){arrived=i/60;break;}}
  evidence('bot-approach',{arrived,actor:w.view('helper').entities.find(e=>e.id==='person:helper'),task:w.state.characters.helper.task,memory:w.state.characters.helper.botMemory,events:w.state.events,interactions:w.view('helper').interactions.filter(i=>i.targetId==='training-heavy')});expect(w.state.characters.helper.holding?.itemId).toBe('training-heavy');const before={...w.body('training-heavy').translation()};
  const trace:unknown[]=[];for(let i=0;i<90;i++){w.step({human:{...NEUTRAL_INPUT,moveX:1}});if(i%6===0)trace.push({i,deck:{...w.body('training-heavy').translation()},actors:Object.fromEntries(Object.entries(w.state.characters).map(([id,c])=>[id,{p:{...w.body(c.bodyId).translation()},velocity:{...w.body(c.bodyId).linvel()},holding:c.holding,handle:c.holding?w.socket(c.holding.itemId,c.holding.handleId)?.world:null,input:w.inputs[id]}]))});}const after={...w.body('training-heavy').translation()};
  evidence('bot-carry',{arrivedSeconds:arrived,before,after,displacement:distance(before,after),holders:Object.values(w.state.characters).filter(c=>c.holding?.itemId==='training-heavy').length,helperTask:w.state.characters.helper.task,trace,events:w.state.events});
  expect(distance(before,after)).toBeGreaterThan(.7);expect(w.state.characters.helper.holding?.itemId).toBe('training-heavy');
 }finally{w.dispose();}
});

it('an ordered driver enters, releases parking brake, drives to a nearby marker and stops',async()=>{
 const w=await TyagaWorld.create({matchId:'bot-drive',mapId:'tutorial',participants:[{participantId:'human',displayName:'Human',seatIndex:0,bot:false},{participantId:'helper',displayName:'Driver',seatIndex:1,bot:true,botProfile:'driver'}]});
 try{
  const start={...w.body('truck').translation()};
  expect(w.action('human',{type:'bot-order',participantId:'helper',task:'drive',point:V(22,0,18)}).result.ok).toBe(true);
  let completed=-1;for(let i=0;i<1800;i++){w.step();if(w.state.characters.helper.task?.status==='completed'){completed=i/60;break;}}
  evidence('bot-drive',{completedSeconds:completed,start,end:{...w.body('truck').translation()},task:w.state.characters.helper.task,truck:w.view('human').truck,events:w.state.events});
  expect(completed).toBeGreaterThan(0);expect(w.body('truck').translation().x-start.x).toBeGreaterThan(7.5);expect(w.state.truck.brake).toBe(true);expect(w.state.truck.driver).toBeNull();
 }finally{w.dispose();}
});

it('R03 stationary opposite-side grips do not create a self-propelled orbit or release loop',async()=>{
 const w=await TyagaWorld.create({matchId:'bot-stationary-R03',mapId:'tutorial',participants:[{participantId:'human',displayName:'Human',seatIndex:0,bot:false},{participantId:'helper',displayName:'Helper',seatIndex:1,bot:true}]});
 try{
  w.body('person:human').setTranslation(V(16.884,.875,26.595),true);for(let i=0;i<600;i++)w.step();
  expect(w.action('human',{type:'grab',itemId:'training-heavy',handleId:'handle-1'}).result.ok).toBe(true);
  expect(w.action('human',{type:'bot-order',participantId:'helper',task:'carry',targetId:'training-heavy'}).result.ok).toBe(true);
  let arrived=-1;for(let i=0;i<1200;i++){w.step();if(w.state.characters.helper.holding?.itemId==='training-heavy'){arrived=i/60;break;}}
  expect(arrived).toBeGreaterThan(0);for(let i=0;i<120;i++)w.step();const before={...w.body('training-heavy').translation()};
  let maximumDrift=0,losses=0;for(let i=0;i<1800;i++){w.step();const p=w.body('training-heavy').translation();maximumDrift=Math.max(maximumDrift,Math.hypot(p.x-before.x,p.z-before.z));if(!w.state.characters.human.holding||!w.state.characters.helper.holding)losses++;}
  evidence('bot-stationary-R03',{arrivedSeconds:arrived,stationarySeconds:30,maximumDrift,losses,before,after:{...w.body('training-heavy').translation()},humans:Object.fromEntries(Object.entries(w.state.characters).map(([id,c])=>[id,{holding:c.holding,position:{...w.body(c.bodyId).translation()}}])),events:w.state.events});
  expect(losses).toBe(0);expect(maximumDrift).toBeLessThan(.2);
  const moveStart={...w.body('training-heavy').translation()};for(let i=0;i<90;i++)w.step({human:{...NEUTRAL_INPUT,moveX:1}});expect(distance(moveStart,w.body('training-heavy').translation())).toBeGreaterThan(.6);expect(w.state.characters.helper.holding?.itemId).toBe('training-heavy');
 }finally{w.dispose();}
});
