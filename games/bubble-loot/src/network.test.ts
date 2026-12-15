import { describe, expect, it, vi } from 'vitest';
import { BubbleRuntime } from './runtime';
import { CONTENT, GAME, RULES, WIRE, project, unpack, type DiveView } from './wire';
import { InputBudget, Link, Outbox } from './network';
import { Smoothing } from './motion';
import { still, voyage, type World } from './voyage';
import { step } from './dive';
import { length } from './contact';
import { target } from './swimmer';
import { scene } from './resort';

const model=()=>voyage([{name:'One',bot:false},{name:'Two',bot:false}],223);

/** 240 Hz test clock. 60 physics, 15 snapshots, 20 control updates.
 * Drops and jitter are applied to whole packets on each leg of the trip. */
async function measure(fps:number, late:boolean){
  const runtime=new BubbleRuntime(':memory:',false);
  try{
    const players=['one','two'];
    const {matchId:id}=await runtime.createMatch({startCommandId:'run',roomId:'boat',rulesVersion:RULES,
      contentVersion:CONTENT,participants:players.map((playerId,seatIndex)=>({
        playerId,participantId:'frozen'+seatIndex,displayName:playerId,seatIndex,controller:{kind:'human',playerId},
      })),settings:{}});
    for(const p of players)await runtime.liveConnect(id,p,'home');
    const inbox=new Outbox(), smoother=new Smoothing();
    const queue=new Map<number,(()=>void)[]>();
    const enqueue=(at:number,fn:()=>void)=>queue.set(at,[...(queue.get(at)??[]),fn]);
    const frame=240/fps;
    const trip=late?36:4;
    let last=0,maxStep=0,maxError=0,start=-1,hook=-1,seen=-1;
    const latest=await runtime.viewForPlayer(id,players[0]);
    let view:World=unpack(latest)!;
    let shown=view;
    function receive(t:number,data:DiveView) {
      if(data.tick<view.tick)return;
      const next=unpack(data,view.sales);
      if(!next)return;
      view=next;
      inbox.accept(data.ack);last=t;
      if(data.crew[0].hook&&seen===-1)seen=t;
    }
    const presses:number[]=[], active:number[]=[];
    const head:string[]=[];
    let maxPacket=0;
    for(let i=0;i<2400;i++){
      const n=i;
      queue.get(n)?.forEach(f=>f());
      if(n===48)inbox.update({x:0,y:0,fish:true,aim:target(view,scene(view),view.crew[0],still())},false);
      if(n===240||n===960||n===1488)inbox.update({x:n===960?-1:1,y:0},false);
      if(n===536||n===1232||n===1792)inbox.update(still(),false);
      if(n===600)inbox.update({...still(),fish:true},false);
      if(n===1552)inbox.update({x:1,y:0,stroke:true},false);
      if(n%12===0){
        const payload=structuredClone(inbox.frame(view));
        const wait=trip/2+(late?(n/12%3)*3:0);
        if(!late||n%60!==48)enqueue(n+wait,()=>{
          runtime.liveInput(id,players[0],{epoch:'home',seq:n,payload});
        });
        runtime.liveInput(id,players[1],{epoch:'home',seq:n,payload:{...payload,x:0,y:0,edges:[]}});
      }
      if(n%4===0){
        runtime.advanceTicks(1);
        const snapshot=await runtime.liveSnapshot(id,players[0],'home'), data=snapshot.view;
        if(data.crew[0].hook&&hook<0)hook=n;
        if(data.crew[0].hook)active.push(n);
        if(n%16===0&&(!late||n%80!==0)){
          const t=n+trip/2+(late?1+n/16%4:0);
          const packet=JSON.stringify(snapshot);
          maxPacket=Math.max(maxPacket,Buffer.byteLength(packet));
          enqueue(t,()=>receive(t,JSON.parse(packet).view));
        }
      }
      if(n%frame===0){
        const next=smoother.sample(view,0,1/fps,(n-last)/240,trip/240,inbox.axis,inbox.edges);
        if(n>=240&&next.crew[0].x>shown.crew[0].x+.00005&&start===-1)start=n;
        maxStep=Math.max(maxStep,length(next.crew[0],shown.crew[0]));
        const current=(await runtime.viewForPlayer(id,players[0])).crew[0];
        maxError=Math.max(maxError,length(next.crew[0],current));
        const event=next.crew[0].hook?.id??0;
        if(event!==(shown.crew[0].hook?.id??0))presses.push(n);
        if(n%240===0)head.push(next.crew[0].x.toFixed(2));
        shown=next;
      }
    }
    const ms=(f:number)=>Math.round(f*10000/240)/10;
    return {fps,late,localMs:ms(start-240),hookMs:ms(hook-48),
      seenMs:ms(seen-48),maxStep,maxError,presses,head,maxPacket,held:active.length};
  }finally{runtime.close();}
}

describe('Snapshots',()=>{
  it('sends a fresh press after a heartbeat without exceeding the portal window',()=>{
    const budget=new InputBudget();
    expect(budget.take(10)).toBe(true);
    expect(budget.take(11,true)).toBe(true);
    const sent=[10,11];
    let peak=2;
    for(let ms=12;ms<8500;ms++) {
      if(budget.take(ms,ms%7!==0))sent.push(ms);
      while(sent[0]<=ms-1000)sent.shift();
      peak=Math.max(peak,sent.length);
    }
    expect(peak).toBeLessThan(28);
    expect(peak).toBeGreaterThan(20);
    expect(budget.take(18000,true)).toBe(true);
    expect(budget.take(18000,true)).toBe(true);
    expect(budget.take(18000,true)).toBe(true);
    expect(budget.take(18000,true)).toBe(false);
  });
  it('holds a lead during early snapshots without rewinding a receipt or predicting a sale',()=>{
    const w=model(), b=w.cargo[1], smoother=new Smoothing();
    b.x=0;b.y=8.494;b.vy=1.2;b.lastLift=1;
    const show=(age:number,rtt:number)=>smoother.sample(unpack(project(w,0))!,0,1/60,age,rtt,still(),[]);
    const lead=show(.104,.09);
    expect(lead.tick).toBe(6);
    expect(lead.bank).toBe(0);
    step(w,[still(),still()]);
    expect(w.bank).toBe(2);
    const paid=show(.002,.003);
    expect(paid.tick).toBe(lead.tick);
    expect(paid.elapsed).toBe(lead.elapsed);
    expect(paid.bank).toBe(2);
    expect(paid.sales).toHaveLength(1);
    expect(paid.cues.filter(e=>e.type==='catch')).toHaveLength(1);
    expect(w.tick).toBe(1);
    for(let n=0;n<6;n++)step(w,[still(),still()]);
    const next=show(.002,.003);
    expect(next.tick).toBeGreaterThan(paid.tick);
    expect(next.sales).toEqual(paid.sales);
    expect(next.serial).toBe(paid.serial);
    smoother.reset();
    expect(show(0,0).tick).toBe(w.tick);
  });
  it('can recover the journal after a skipped or duplicate receipt packet',()=>{
    const w=model();
    const b=w.cargo[1];
    b.x=0;b.y=8.494;b.vy=1.2;b.lastLift=1;
    step(w,[still(),still()]);
    expect(w.bank).toBe(2);
    const all=project(w,0), paid=project(w,0,1,1);
    expect(unpack(paid)).toBeUndefined();
    const state=unpack(all)!;
    for(const packet of [all,paid,paid,all])expect(unpack(packet,state.sales)?.sales).toEqual(state.sales);
    expect(unpack(paid,state.sales)?.bank).toBe(2);
    expect(paid.sales).toHaveLength(0);
  });
  for(const late of [false,true])it('preserves discrete actions at 30, 60 and 120 fps '+(late?'with packet loss':'on a short link'),async()=>{
    const results=[];
    for(const fps of [30,60,120])results.push(await measure(fps,late));
    console.log(JSON.stringify({profile:'link',results}));
    for(const r of results) {
      expect(r.localMs).toBeGreaterThanOrEqual(0);
      expect(r.localMs).toBeLessThan(42);
      expect(r.presses).toHaveLength(2);
      expect(r.maxPacket).toBeLessThan(7000);
      expect(r.held).toBe(results[0].held);
      expect(r.maxStep).toBeLessThan(.45);
      expect(r.maxError).toBeLessThan(1.13);
      expect(r.seenMs).toBeGreaterThanOrEqual(r.hookMs);
    }
  },30000);
});

describe('Reconnect',()=>{
  it('lets a missing close event expire but never retakes a moved seat',()=>{
    let now=10,pulse=()=>{};
    class Broken {
      static sockets:Broken[]=[];
      readyState=1;
      bufferedAmount=0;
      onclose?:(e:{code:number})=>void;
      onmessage?:(e:{data:string})=>void;
      sent:string[]=[];
      constructor(){Broken.sockets.push(this);}
      send(data:string){this.sent.push(data);}
      close(){this.readyState=2;} // path failed, close event never arrives
      see(tick:number){
        this.onmessage?.({data:JSON.stringify({type:'snapshot',tick,gameId:GAME,protocol:'iva-live@1',wireVersion:WIRE,
          rulesVersion:RULES,contentVersion:CONTENT,roomId:'boat',matchId:'map',epoch:'epoch-'+Broken.sockets.indexOf(this),
          view:project({...model(),tick},0),lastAcceptedSeq:-1})});
      }
    }
    vi.stubGlobal('WebSocket',Broken);
    vi.stubGlobal('window',{setInterval:(fn:()=>void)=>{pulse=fn}});
    vi.stubGlobal('performance',{now:()=>now});
    vi.stubGlobal('location',{href:'https://example.test/games'});
    vi.stubGlobal('document',{hidden:false});
    try{
      const events:string[]=[];
      const link=new Link({roomId:'boat',matchId:'map'},s=>events.push(s));
      const first=Broken.sockets[0];
      first.see(60);
      link.order({x:1,y:0,fish:true});
      expect(first.sent.at(-1)).toContain('"fish":true');
      now=5650;pulse();
      expect(first.readyState).toBe(2);
      expect(events.at(-1)).toBe('waiting');
      first.see(65);
      expect(link.current?.tick).toBe(60);
      now+=900;pulse();
      now+=900;pulse();
      expect(Broken.sockets.length).toBe(2);
      const next=Broken.sockets[1];
      next.see(385);
      expect(next.sent[0]).toContain('"edges":[]');
      first.onclose?.({code:4001});
      first.see(140);
      expect(link.current?.tick).toBe(385);
      expect(events.at(-1)).toBe('live');
      next.onclose?.({code:4001});
      now+=30000;pulse();
      expect(events.at(-1)).toBe('moved');
      expect(Broken.sockets.length).toBe(2);
      link.close();
    }finally{vi.unstubAllGlobals();}
  });
});
