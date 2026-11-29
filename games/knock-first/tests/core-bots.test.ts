import { describe, expect, it } from 'vitest';
import { applyCommand, batteryHandlePositions, connectParticipant, createMission, distance, emitNoise, floorAt, getLevel, setInput, STEP_SECONDS, stepMission, viewForParticipant } from '../src';
import type { MissionState } from '../src';
function mixed(route:'archive'|'pump'|'relay'='archive',count=2):MissionState {const s=createMission({seed:31,settings:{route,difficulty:'calm'},participants:Array.from({length:count},(_,i)=>({participantId:`p${i}`,displayName:i===0?'Human':`BOT ${i}`,kind:i===0?'human' as const:'bot' as const}))});connectParticipant(s,'p0');applyCommand(s,'p0',{actionId:'ready',controllerEpoch:s.actors[0].controllerEpoch,payload:{type:'ready'}});stepMission(s);return s;}

describe('bots use the same controller, handles and geometry',()=>{
 it('finishes the first exploration waypoint instead of oscillating across it between calm decisions',()=>{
  const s=mixed();for(let i=0;i<900;i++)stepMission(s);
  expect(s.actors[1].seenZones.length).toBeGreaterThan(2);
 });
 it('joins a visible human-held battery through the actual free handle',()=>{const s=mixed(),l=getLevel('archive'),b=s.batteries[0],a=s.actors[0];b.position={...l.zones.find(z=>z.id==='L')!.center};b.zoneId='L';b.lastStable={...b.position};a.position=batteryHandlePositions(b,true)[0];a.zoneId='L';expect(applyCommand(s,a.id,{actionId:'take',controllerEpoch:a.controllerEpoch,payload:{type:'takeHandle',batteryId:b.id,handle:0}}).ok).toBe(true);for(let i=0;i<180;i++)stepMission(s);expect(b.holders).toContain('p1');expect(b.leader).toBe('p0');expect(viewForParticipant(s,'p0').team.find(t=>t.id==='p1')!.kind).toBe('bot');});
 it('revives a visible downed teammate through a sustained two-second hold',()=>{const s=mixed(),human=s.actors[0],bot=s.actors[1];human.position={...bot.position,x:bot.position.x+0.7};human.status='downed';human.downedRemaining=32;for(let i=0;i<100;i++)stepMission(s);expect(human.status).toBe('active');expect(bot.saves).toBe(1);expect(s.events.filter(e=>e.type==='revived')).toHaveLength(1);});
 it('does not receive an unseen battery coordinate in its comparable view',()=>{const s=mixed();const v=viewForParticipant(s,'p1');expect(v.batteries).toEqual([]);expect(v.listener).toBeNull();expect(s.actors[1].knownBatteries).toEqual([]);});
 it('a downed bot calls for help through its own legal mark without exposing other hidden actors',()=>{
  const s=mixed(),bot=s.actors[1];bot.position={x:0,y:0,z:18};bot.zoneId='C';bot.status='downed';bot.downedRemaining=32;
  expect(viewForParticipant(s,'p0').actors).toEqual([]);
  for(let i=0;i<60;i++)stepMission(s);
  const view=viewForParticipant(s,'p0');
  expect(view.marks).toHaveLength(1);
  expect(view.marks[0]).toMatchObject({actorId:bot.id,kind:'help',position:bot.position,zoneId:'C'});
  expect(view.actors).toEqual([]);
  expect(view.listener).toBeNull();
  for(let i=0;i<540;i++)stepMission(s);
  expect(s.events.filter(e=>e.type==='mark'&&e.actorId===bot.id)).toHaveLength(3);
  expect(viewForParticipant(s,'p0').marks.some(m=>m.actorId===bot.id)).toBe(true);
 });
 it('follows a legal hidden help mark around the corner and completes the real two-second rescue',()=>{
  const s=mixed(),human=s.actors[0],bot=s.actors[1],level=getLevel('archive');
  human.position={x:3,y:0,z:38};human.zoneId='T';human.status='downed';human.downedRemaining=32;
  bot.position={x:14,y:0,z:36};bot.zoneId='H';bot.botNextAt=s.time;
  s.listener.position={x:36,y:0,z:0};s.listener.zoneId='B';
  expect(viewForParticipant(s,bot.id).actors).toEqual([]);
  stepMission(s);expect(bot.botRescue).toBeNull();
  expect(applyCommand(s,human.id,{actionId:'hidden-help',controllerEpoch:human.controllerEpoch,payload:{type:'mark',kind:'help'}}).ok).toBe(true);
  const mark=s.marks.at(-1)!;bot.botNextAt=s.time;stepMission(s);
  expect(bot.botRescue).toEqual({id:human.id,position:mark.position,until:mark.expiresAt});
  expect(bot.botIntent).toBe('help');
  let holdTicks=0;
  for(let i=0;i<290&&human.status==='downed';i++){
   if(bot.hold?.type==='revive')holdTicks++;
   stepMission(s);expect(floorAt(level,bot.position.x,bot.position.z)).not.toBeNull();
  }
  expect(human.status).toBe('active');expect(bot.saves).toBe(1);
  expect(holdTicks).toBeGreaterThanOrEqual(58);
  bot.botNextAt=s.time;stepMission(s);expect(bot.botRescue).toBeNull();
 });
 it('uses the newest reported help point, not a hidden crawl position, and forgets expired or returned targets',()=>{
  const s=mixed(),human=s.actors[0],bot=s.actors[1];
  human.position={x:3,y:0,z:38};human.zoneId='T';human.status='downed';human.downedRemaining=32;
  bot.position={x:14,y:0,z:36};bot.zoneId='H';bot.botNextAt=s.time;
  s.listener.position={x:36,y:0,z:0};s.listener.zoneId='B';
  for(const [i,x]of [3,2].entries()){
   human.position.x=x;
   expect(applyCommand(s,human.id,{actionId:`help-${i}`,controllerEpoch:human.controllerEpoch,payload:{type:'mark',kind:'help'}}).ok).toBe(true);
  }
  const reported={...s.marks.at(-1)!.position},expiry=s.marks.at(-1)!.expiresAt;
  human.position={x:1,y:0,z:39};expect(viewForParticipant(s,bot.id).actors).toEqual([]);
  stepMission(s);expect(bot.botRescue).toEqual({id:human.id,position:reported,until:expiry});
  const returned=structuredClone(s);returned.actors[0].status='returning';returned.actors[0].returnAt=returned.time+4;
  returned.actors[1].botNextAt=returned.time;stepMission(returned);expect(returned.actors[1].botRescue).toBeNull();
  s.time=expiry+.01;bot.botNextAt=s.time;stepMission(s);expect(bot.botRescue).toBeNull();
 });
 it('keeps visible downed observations and immediate danger ahead of a public help mark',()=>{
  const s=mixed(),human=s.actors[0],bot=s.actors[1];
  human.position={x:3,y:0,z:38};human.zoneId='T';human.status='downed';human.downedRemaining=32;
  bot.position={x:14,y:0,z:36};bot.zoneId='H';bot.botNextAt=s.time;
  expect(applyCommand(s,human.id,{actionId:'help-priority',controllerEpoch:human.controllerEpoch,payload:{type:'mark',kind:'help'}}).ok).toBe(true);
  s.listener.position={x:16,y:0,z:36};s.listener.zoneId='H';
  stepMission(s);expect(bot.botRescue?.position).toEqual(s.marks[0].position);expect(bot.botIntent).toBe('avoid');expect(bot.hold).toBeNull();
  s.listener.position={x:36,y:0,z:0};s.listener.zoneId='B';bot.botThreat=null;
  human.position={x:bot.position.x,y:0,z:bot.position.z+1.5};human.zoneId='H';
  bot.botNextAt=s.time;stepMission(s);
  expect(bot.botRescue?.position).toEqual(human.position);
  expect(bot.botRescue?.until).toBeGreaterThan(s.marks[0].expiresAt);
 });
 it('free bots explore a physical neighboring room while an idle human stays in the lift',()=>{const s=mixed();for(let i=0;i<900;i++)stepMission(s);const bot=s.actors[1];expect(bot.seenZones.length).toBeGreaterThan(1);expect(bot.zoneId).not.toBe('L');expect(floorAt(getLevel('archive'),bot.position.x,bot.position.z)).not.toBeNull();});
 it('interrupts a held rescue when the visible Listener approaches instead of repeatedly sacrificing the helper',()=>{const s=mixed(),human=s.actors[0],bot=s.actors[1];human.position={x:18,y:0,z:36};human.zoneId='H';human.status='downed';human.downedRemaining=25;bot.position={x:18.7,y:0,z:36};bot.zoneId='H';bot.hold={type:'revive',targetId:human.id,progress:0.9,duration:2,origin:{...bot.position}};bot.input.hand=true;bot.botNextAt=s.time;s.listener.position={x:20.4,y:0,z:36};s.listener.zoneId='H';s.listener.yaw=Math.PI/2;stepMission(s);expect(bot.hold).toBeNull();expect(bot.input.hand).toBe(false);expect(['avoid','blocked']).toContain(bot.botIntent);expect(bot.saves).toBe(0);expect(human.status).toBe('downed');});
 it('bases danger memory behind a closed door on the received portal cue',()=>{const s=mixed(),human=s.actors[0],bot=s.actors[1];human.position={x:11.7,y:0,z:18};human.zoneId='X';human.status='downed';human.downedRemaining=25;bot.position={x:11,y:0,z:18};bot.zoneId='X';bot.botNextAt=s.time;s.listener.position={x:18,y:0,z:0};s.listener.zoneId='I';emitNoise(s,'chase',{x:7,y:1.4,z:18},54,2);stepMission(s);expect(bot.botThreat?.observed).toBe(false);expect(bot.botThreat?.position.x).toBe(9);expect(bot.hold).toBeNull();expect(bot.saves).toBe(0);});
 it('does not change bot steering when an unobserved enemy moves to another remote room',()=>{const a=mixed(),b=JSON.parse(JSON.stringify(a)) as MissionState;a.listener.position={x:18,y:0,z:0};a.listener.zoneId='I';b.listener.position={x:36,y:0,z:0};b.listener.zoneId='B';a.actors[1].botNextAt=a.time;b.actors[1].botNextAt=b.time;stepMission(a);stepMission(b);expect(a.actors[1].input).toEqual(b.actors[1].input);expect(a.actors[1].botThreat).toBeNull();expect(b.actors[1].botThreat).toBeNull();});
 it('six concurrent five-seat cores stay on physical floors without Listener teleporting',()=>{const rooms=Array.from({length:6},(_,i)=>mixed((['archive','pump','relay'] as const)[i%3],5));const timing:number[]=[];for(let tick=0;tick<900;tick++){for(const s of rooms){const level=getLevel(s.settings.route),before={...s.listener.position},a=s.actors[0];setInput(s,a.id,{...a.input,seq:tick+1,controllerEpoch:a.controllerEpoch,moveX:0,moveZ:0});const start=performance.now();stepMission(s);timing.push(performance.now()-start);expect(distance(before,s.listener.position)).toBeLessThan(3.96*STEP_SECONDS+0.03);for(const player of s.actors)expect(floorAt(level,player.position.x,player.position.z)).not.toBeNull();expect(new Set(s.batteries.map(b=>b.id)).size).toBe(2);}}
 timing.sort((a,b)=>a-b);console.log(JSON.stringify({measurement:'six mixed five-seat cores, 30 simulated seconds each',ticks:timing.length,p95TickMs:Number(timing[Math.floor(timing.length*.95)].toFixed(3)),maxTickMs:Number(timing.at(-1)!.toFixed(3)),rooms:rooms.map(s=>({route:s.settings.route,discovered:s.discoveredZones.length,phase:s.phase}))}));
 },30_000);
});
