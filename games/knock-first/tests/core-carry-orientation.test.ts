import {describe,expect,it} from 'vitest';
import {applyCommand,batteryHandlePositions,connectParticipant,createMission,floorAt,getLevel,setInput,stepMission} from '../src';
import {floorHeight} from '../src/core/level';

function carry(handle:0|1,paired:boolean,ramp:boolean){
 const s=createMission({seed:31,settings:{route:'pump',difficulty:'calm'},participants:[{participantId:'human',displayName:'Human',kind:'human'},{participantId:'bot',displayName:'Bot',kind:'bot'}]});
 connectParticipant(s,'human');s.phase='active';s.preparationRemaining=0;
 const level=getLevel('pump'),b=s.batteries[0];b.position={x:0,y:0,z:ramp?28:36};b.position.y=floorHeight(floorAt(level,b.position.x,b.position.z)!,b.position.x,b.position.z);b.yaw=handle===0?Math.PI/2:-Math.PI/2;b.lastStable={...b.position};
 const feet=batteryHandlePositions(b,true);
 for(const [a,index] of [[s.actors[0],handle],[s.actors[1],1-handle]] as const){
  if(a.kind==='bot'&&!paired)continue;
  a.position={...feet[index]};a.position.y=floorHeight(floorAt(level,a.position.x,a.position.z)!,a.position.x,a.position.z);a.zoneId=ramp?'D':'D';
  expect(applyCommand(s,a.id,{actionId:`take-${a.id}`,controllerEpoch:a.controllerEpoch,payload:{type:'takeHandle',batteryId:b.id,handle:index}}).ok).toBe(true);
 }
 s.listener.position={x:36,y:0,z:0};s.listener.zoneId='B';return {s,b,level};
}

describe('carry translation and axial turning',()=>{
 for(const handle of [0,1] as const)for(const paired of [false,true])for(const ramp of [false,true]){
  it(`keeps the held side in front when reversing: handle ${handle}, pair ${paired}, ramp ${ramp}`,()=>{
   const {s,b,level}=carry(handle,paired,ramp),a=s.actors[0],initialYaw=b.yaw;
   for(const direction of [-1,1,-1])for(let i=0;i<24;i++){
    setInput(s,a.id,{...a.input,seq:a.input.seq+1,moveX:0,moveZ:direction,yaw:0,pitch:-.66});stepMission(s);
    expect(Math.abs(Math.atan2(Math.sin(b.yaw-initialYaw),Math.cos(b.yaw-initialYaw)))).toBeLessThan(.00001);
    const feet=batteryHandlePositions(b,true)[handle];expect(Math.hypot(a.position.x-feet.x,a.position.z-feet.z)).toBeLessThan(.00001);
    expect(a.position.y).toBeCloseTo(floorHeight(floorAt(level,a.position.x,a.position.z)!,a.position.x,a.position.z),6);
    expect(b.position.z).toBeLessThan(a.position.z);
   }
  });
 }
 it('keeps free look separate and retains the existing maximum angular speed for lateral effort',()=>{
  const {s,b}=carry(0,true,false),a=s.actors[0],initial=b.yaw;
  setInput(s,a.id,{...a.input,seq:a.input.seq+1,moveX:0,moveZ:0,yaw:Math.PI,pitch:-1.34});stepMission(s);expect(b.yaw).toBe(initial);
  for(let i=0;i<10;i++){
   const previous=b.yaw;setInput(s,a.id,{...a.input,seq:a.input.seq+1,moveX:1,moveZ:0,yaw:0,pitch:0});stepMission(s);
   expect(Math.abs(Math.atan2(Math.sin(b.yaw-previous),Math.cos(b.yaw-previous)))).toBeLessThanOrEqual(85*Math.PI/180/30+1e-8);
  }
  expect(b.yaw).not.toBe(initial);
 });
 it('does not translate or rotate while the two carriers apply opposed effort',()=>{
  const {s,b}=carry(0,true,true),a=s.actors[0],other=s.actors[1];other.kind='human';other.connected=true;
  const position={...b.position},yaw=b.yaw;
  for(let i=0;i<30;i++){
   setInput(s,a.id,{...a.input,seq:a.input.seq+1,moveX:0,moveZ:-1,yaw:0,pitch:0});
   setInput(s,other.id,{...other.input,seq:other.input.seq+1,moveX:0,moveZ:1,yaw:Math.PI,pitch:0});stepMission(s);
   expect(b.obstruction).toBe('opposed');expect(b.position).toEqual(position);expect(b.yaw).toBe(yaw);
  }
 });

});
