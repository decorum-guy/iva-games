import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { StartMatchRequest } from '@iva-games/session-kit';
import { BubbleRuntime, SimulationClock } from './runtime';
import { CONTENT, RULES, unpack, type Controls, type Edge, type Rematch } from './wire';

function start(n=2, bots=0): StartMatchRequest {
  return {
    roomId:'resort',startCommandId:'first',settings:{},rulesVersion:RULES,contentVersion:CONTENT,
    participants:Array.from({length:n},(_,i)=>{
      const playerId='id-'+i;
      const data={participantId:'frozen'+i,seatIndex:i,displayName:'Diver '+(i+1)};
      return i<n-bots ? {...data,playerId,controller:{kind:'human',playerId}}:
        {...data,playerId:null,controller:{kind:'bot',difficulty:'normal',botVersion:'1',botProfileId:'private'}};
    }),
  };
}
const fish = (no=1):Edge=>({no,x:0,y:0,fish:true,aim:{id:31,hand:0}});
function input(seq:number, tick=0, settings:Partial<Controls>={}, epoch='cove'){
  const payload:Controls={x:0,y:0,paid:0,edges:[],rest:false,leg:0,phase:'dive',tick,...settings};
  return {seq,epoch,payload};
}

describe('Portal authority',()=>{
  it('pins a frozen roster, issues a public projection and cancels only the requested round',async()=>{
    const runtime=new BubbleRuntime(':memory:',false);
    try{
      const data=start(4,2);
      for(const request of [start(1),start(5),start(4,4),{...start(),settings:{bank:200}},
        {...start(),rulesVersion:'other'}, {...start(),participants:[data.participants[0],data.participants[0]]}])
        await expect(runtime.createMatch(request)).rejects.toThrow();
      const {matchId:id}=await runtime.createMatch(data);
      expect(await runtime.createMatch(data)).toEqual({matchId:id});
      await expect(runtime.createMatch({...data,startCommandId:'late'})).rejects.toThrow();
      await expect(runtime.liveConnect(id,'fake','cove')).rejects.toThrow();
      await expect(runtime.viewForPlayer(id,'private')).rejects.toThrow();
      const view=await runtime.viewForPlayer(id,'id-1');
      expect(view.crew.map(d=>d.bot)).toEqual([false,false,true,true]);
      expect(view.me).toBe(1);
      expect(view.goal).toBe(336);
      expect(view.gold).toBe(376);
      expect(JSON.stringify(view)).not.toMatch(/id-\d|frozen|private|brain|players|stock|effort|startCommand|host|epoch/);
      const publicWorld=unpack(view)!;
      expect(publicWorld.cargo.length).toBeGreaterThanOrEqual(5);
      publicWorld.crew[0].y=2000;
      expect((await runtime.viewForPlayer(id,'id-1')).crew[0].y).toBeLessThan(3);
      await runtime.stopRoom('other',data.startCommandId,id);
      expect((await runtime.status(id)).finished).toBe(false);
      await runtime.stopRoom(data.roomId,data.startCommandId,id);
      await expect(runtime.viewForPlayer(id,'id-0')).rejects.toThrow();
      await expect(runtime.createMatch(data)).rejects.toThrow();
      const next=await runtime.createMatch({...data,startCommandId:'again'});
      await runtime.stopRoom(data.roomId,data.startCommandId,id);
      expect((await runtime.status(next.matchId)).finished).toBe(false);
    }finally{runtime.close();}
  });

  it('consumes each edge once even if the portal coalesces frames and ignores old scopes', async()=>{
    const runtime=new BubbleRuntime(':memory:',false);
    try{
      const {matchId:id}=await runtime.createMatch(start());
      const actor='id-0';
      await runtime.liveConnect(id,actor,'cove');
      for(const patch of [{x:Infinity},{y:-1.1},{fish:true},{leg:6},{tick:2},{paid:1},{rest:'yes'},{phase:'setup'},
        {edges:[{...fish(),stroke:true}]},{edges:[{...fish(),aim:{id:31,hand:2}}]},
        {edges:[{...fish(),bank:2}]},{edges:[fish(),fish()]},{edges:[fish(0)]},{edges:Array(16).fill(fish())}])
        expect(()=>runtime.liveInput(id,actor,{...input(1),payload:{...input(1).payload,...patch}})).toThrow();
      runtime.liveInput(id,actor,input(2,0,{edges:[fish()]}));
      runtime.advanceTicks(1);
      const first=await runtime.liveSnapshot(id,actor,'cove');
      expect(first.view.ack).toBe(1);
      expect(first.view.crew[0].hook).toEqual({id:31,hand:0});
      runtime.liveInput(id,actor,input(1,0,{edges:[fish(2)]}));
      runtime.liveInput(id,actor,input(3,0,{edges:[fish(1)]}));
      runtime.advanceTicks(3);
      expect((await runtime.liveSnapshot(id,actor,'cove')).view.crew[0].hook).toEqual({id:31,hand:0});
      const packet:Partial<Controls>={edges:[fish(1),fish(2),{no:3,x:1,y:0,stroke:true},{no:4,x:0,y:0,ping:true}]};
      for(let j=0;j<4;j++) {
        runtime.liveInput(id,actor,input(7+j,4,packet));
        runtime.advanceTicks(1);
      }
      const accepted=await runtime.liveSnapshot(id,actor,'cove');
      expect(accepted.view.ack).toBe(4);
      expect(accepted.view.crew[0].hook).toBeNull();
      for(const action of ['hook','release','stroke','ping'])
        expect(accepted.view.cues.filter(c=>c.type===action)).toHaveLength(1);
      await runtime.liveConnect(id,actor,'new');
      runtime.liveDisconnect(id,actor,'cove');
      expect(()=>runtime.liveInput(id,actor,input(16,8))).toThrow();
      runtime.liveInput(id,actor,input(0,8,{x:-1},'new'));
      runtime.advanceTicks(40);
      expect((await runtime.liveSnapshot(id,actor,'new')).view.crew[0].dx).toBe(0);
    }finally{runtime.close();}
  });

  it('covers an absent diver in place, freezes an empty room and restores the current water', async()=>{
    const directory=mkdtempSync(join(tmpdir(),'bubble-restart-'));
    const path=join(directory,'bubbles.sqlite');
    let runtime=new BubbleRuntime(path,false);
    try{
      const data=start(3,1), {matchId:id}=await runtime.createMatch(data);
      for(const player of ['id-0','id-1'])await runtime.liveConnect(id,player,'cove');
      runtime.liveInput(id,'id-0',input(0,0,{edges:[fish()]}));
      runtime.advanceTicks(10);
      runtime.liveDisconnect(id,'id-0','cove');
      runtime.liveInput(id,'id-1',input(0,10));
      runtime.advanceTicks(139);
      const before=await runtime.viewForPlayer(id,'id-1');
      expect(before.crew[0].substitute).toBe(false);
      expect(before.crew[0].hook?.id).toBe(31);
      runtime.liveInput(id,'id-1',input(1,149));
      runtime.advanceTicks(8);
      const covered=await runtime.viewForPlayer(id,'id-1');
      expect(covered.crew[0].substitute).toBe(true);
      expect(covered.crew[0].hook?.id).toBe(31);
      runtime.liveInput(id,'id-1',input(2,157,{rest:true}));
      runtime.advanceTicks(4200);
      const idle=await runtime.viewForPlayer(id,'id-1');
      expect(idle.tick).toBe(299);
      runtime.close();
      runtime=new BubbleRuntime(path,false);
      expect((await runtime.createMatch(data)).matchId).toBe(id);
      expect(await runtime.viewForPlayer(id,'id-0')).toEqual({...idle,me:0});
      await runtime.liveConnect(id,'id-0','fresh');
      runtime.liveInput(id,'id-0',input(1,idle.tick,{},'fresh'));
      runtime.advanceTicks(2);
      const back=await runtime.liveSnapshot(id,'id-0','fresh');
      expect(back.tick).toBe(301);
      expect(back.view.crew[0].substitute).toBe(false);
      expect(back.view.crew[0].hook).toEqual(idle.crew[0].hook);
      expect(back.view.crew).toHaveLength(3);
      expect(new Set(back.view.cargo.map(b=>b[0])).size).toBe(back.view.cargo.length);
    }finally{
      runtime.close();
      unlinkSync(path);
      rmdirSync(directory);
    }
  });

  it('keeps an immutable result, records one map choice per player and defers the new start to the room',async()=>{
    const runtime=new BubbleRuntime(':memory:',false);
    try{
      const data=start();
      let previous=0;
      for(const map of ['same','new'] as const) {
        const {matchId:id}=await runtime.createMatch({...data,startCommandId:'play-'+map});
        const players=['id-0','id-1'];
        for(const p of players)await runtime.liveConnect(id,p,'cove');
        const snap=()=>runtime.liveSnapshot(id,'id-0','cove');
        let frame=await snap(), n=0;
        if(map==='new')expect(frame.view.seed).toBe(previous);
        previous=frame.view.seed;
        while(frame.view.phase!=='result'&&n++<1000){
          const {leg,phase}=frame.view;
          for(const p of players)runtime.liveInput(id,p,input(n,frame.tick,{leg,phase}));
          runtime.advanceTicks(120);
          frame=await snap();
        }
        expect(frame.view.phase).toBe('result');
        expect(frame.tick).toBe(1590*60);
        expect(frame.view.routeLog).toHaveLength(6);
        expect((await runtime.status(id)).finished).toBe(true);
        const ballot=(map:Rematch, seat=0)=>runtime.applyAction(id,players[seat],{
          expectedRevision:frame.tick,actionId:'ballot-'+seat,payload:{matchId:id,map}});
        await ballot(map);
        expect(await ballot(map)).toEqual({map});
        const other=map==='same'?'new':'same';
        await expect(ballot(other)).rejects.toThrow();
        await ballot(other,1);
        runtime.liveDisconnect(id,'id-0','cove');
        runtime.liveDisconnect(id,'id-1','cove');
        expect((await runtime.viewForPlayer(id,'id-0')).votes).toEqual([map,other]);
      }
      const {matchId:id}=await runtime.createMatch({...data,startCommandId:'next'});
      expect((await runtime.viewForPlayer(id,'id-0')).seed).not.toBe(previous);
    }finally{runtime.close();}
  },45000);
});

describe('Authoritative simulation clock',()=>{
  it('keeps every ordinary fixed step despite uneven callbacks and a short stall',()=>{
    for(const period of [10,1000/64,1000/120]){
      const clock=new SimulationClock(0);
      let steps=0;
      for(let i=1;i<=Math.round(60000/period);i++){
        const ms=i*period;
        if(ms>=1000&&ms<1540)continue;
        steps+=clock.count(ms,true);
      }
      expect(steps).toBe(3600);
    }
  });

  it('bounds time debt and catch-up rate across a long server suspension',()=>{
    for(const period of [10,1000/64,1000/120]){
      const clock=new SimulationClock(0);
      let n=clock.count(9400,true);
      expect(n).toBe(12);
      for(let i=1;i<=Math.round(5000/period);i++){
        const ms=i*period;
        n+=clock.count(9400+ms,true);
        expect(n).toBeLessThanOrEqual(12+Math.floor(ms*.096+1e-8));
      }
      expect(n).toBe(150+300);
      expect(clock.count(30000,false)).toBe(0);
      expect(clock.count(30010,true)).toBe(0);
      expect(clock.count(30020,true)).toBe(1);
    }
  });
});
