import {describe,expect,it} from 'vitest';
import {applyCommand,batteryHandlePositions,connectParticipant,createMission,distance,stepMission,viewForParticipant} from '../src';

function approachingCarrier(){
 const s=createMission({seed:31,settings:{route:'archive',difficulty:'calm'},participants:[{participantId:'human',displayName:'Human',kind:'human'},{participantId:'bot',displayName:'Bot',kind:'bot'}]});
 connectParticipant(s,'human');s.phase='active';s.preparationRemaining=0;
 const [human,bot]=s.actors,b=s.batteries[0];
 b.position={x:18,y:0,z:36};b.zoneId='H';b.yaw=0;b.lastStable={...b.position};
 bot.position=batteryHandlePositions(b,true)[1];bot.zoneId='H';bot.botNextAt=s.time;
 expect(applyCommand(s,bot.id,{actionId:'bot-take',controllerEpoch:bot.controllerEpoch,payload:{type:'takeHandle',batteryId:b.id,handle:1}}).ok).toBe(true);
 human.position={...batteryHandlePositions(b,true)[0]};human.position.x-=.5;human.zoneId='H';
 s.listener.position={x:36,y:0,z:0};s.listener.zoneId='B';
 return {s,human,bot,b};
}

describe('a bot offers the free grip to an approaching player',()=>{
 it('keeps the real take-handle prompt usable during a normal reaction delay, including an old save without offer memory',()=>{
  const {s,human,bot,b}=approachingCarrier(),before={...b.position};
  expect(viewForParticipant(s,human.id).prompt.type).toBe('takeHandle');
  for(let i=0;i<30;i++)stepMission(s);
  expect(distance(b.position,before)).toBeLessThan(.001);
  expect(viewForParticipant(s,human.id).prompt.type).toBe('takeHandle');
  expect(applyCommand(s,human.id,{actionId:'join',controllerEpoch:human.controllerEpoch,payload:{type:'takeHandle',batteryId:b.id,handle:0}}).ok).toBe(true);
  expect(b.holders).toEqual([human.id,bot.id]);
 });
 it('resumes delivery after the short offer rather than waiting indefinitely for an idle player',()=>{
  const {s,b}=approachingCarrier(),before={...b.position};
  for(let i=0;i<75;i++)stepMission(s);
  expect(distance(b.position,before)).toBeGreaterThan(.35);
 });
 it('does not offer a grip to a downed player and keeps immediate danger ahead of the offer',()=>{
  const down=approachingCarrier();down.human.status='downed';down.human.downedRemaining=30;
  stepMission(down.s);expect(down.bot.botIntent).toBe('deliver');
  const danger=approachingCarrier();danger.s.listener.position={x:20.4,y:0,z:36};danger.s.listener.zoneId='H';
  stepMission(danger.s);expect(danger.bot.botIntent).toBe('avoid');expect(danger.bot.carrying).toBeNull();
 });
});
