import type { LiveScope, LiveServerFrame } from '@iva-games/session-kit';
import { GAME, WIRE, CONTENT, RULES, unpack, type Controls, type DiveView, type Edge, type Rematch } from './wire';
import { Smoothing } from './motion';
import { still, type Order, type World } from './voyage';
import type { Point } from './contact';

export type Connection = {roomId:string; matchId:string};
export type LinkStatus = 'opening'|'live'|'waiting'|'moved'|'closed';
export class Outbox {
  private press=0;
  axis:Point=still();
  edges:Edge[]=[];
  rest=false;
  update(order:Order, rest:boolean) {
    this.rest=rest;
    this.axis=rest?still():{x:order.x,y:order.y};
    if(rest)this.edges=[];
    else if((order.fish||order.ping||order.stroke)&&this.edges.length<12) {
      this.edges.push({...order,no:++this.press});
    }
  }
  accept(ack:number) {
    while(this.edges.length&&this.edges[0].no<=ack)this.edges.shift();
  }
  frame(w: World): Controls {
    return {x:this.axis.x,y:this.axis.y,edges:this.edges,leg:w.leg,phase:w.phase,
      tick:w.tick,paid:w.sales.length,rest:this.rest};
  }
}

/** Allow an isolated press to follow a heartbeat immediately, with enough
 * margin for packet jitter below the portal's per-seat limit of 30 per second. */
export class InputBudget {
  private when=0;
  private credits=3;
  take(now:number,urgent=false) {
    this.credits=Math.min(3,this.credits+Math.max(0,now-this.when)*.023);
    this.when=now;
    if(this.credits<(urgent?1:2))return false;
    this.credits--;
    return true;
  }
}

/** One control scope at a time. Never resurrect an old tab over its successor. */
export class Link {
  readonly smoothing=new Smoothing();
  private ws?:WebSocket;
  private scope?:LiveScope;
  private stopped=false;
  private timer:number;
  private last=0;
  private lastSend=-Infinity;
  private next=0;
  private closingAt=0;
  private dirty=false;
  private urgent=false;
  private budget=new InputBudget();
  private outbox=new Outbox();
  private seq=0;
  private sent=new Map<number,number>();
  private times:number[]=[];
  private roundTrip=.034;
  private connection:Connection;
  private report:(status:LinkStatus)=>void;
  private phase:LinkStatus='opening';
  current?:World;
  me=0;
  votes:(Rematch|null)[]=[];
  constructor(connection:Connection, report:(status:LinkStatus)=>void) {
    this.connection=connection;
    this.report=report;
    this.timer=window.setInterval(()=>this.pulse(),18);
    this.open();
  }
  private status(value:LinkStatus) {
    if(this.phase===value)return;
    this.phase=value;
    this.report(value);
  }
  private stop(status:LinkStatus) {
    this.stopped=true;this.scope=undefined;
    clearInterval(this.timer);
    this.ws?.close();this.ws=undefined;
    this.status(status);
  }
  private open() {
    if(this.stopped||this.ws)return;
    this.last=performance.now();
    const {roomId,matchId}=this.connection;
    const url=new URL('/api/platform/v1/rooms/'+encodeURIComponent(roomId)+'/live',location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const ws=new WebSocket(url);
    this.ws=ws;this.closingAt=0;
    ws.onmessage=e=>{
      if(this.stopped||this.ws!==ws)return;
      const frame=JSON.parse(e.data) as LiveServerFrame;
      if(frame.type==='error') {
        if(frame.code==='STALE_EPOCH')this.stop('moved');
        else if(['LIVE_SCOPE_MISMATCH','FORBIDDEN','MATCH_NOT_FOUND'].includes(frame.code))this.stop('closed');
        return;
      }
      if(frame.type!=='snapshot'||this.closingAt)return;
      const {epoch,protocol,wireVersion}=frame;
      if(protocol!=='iva-live@1'||wireVersion!==WIRE||frame.gameId!==GAME||
         frame.rulesVersion!==RULES||frame.contentVersion!==CONTENT||
         frame.roomId!==roomId||frame.matchId!==matchId||(this.scope&&this.scope.epoch!==epoch)){
        this.stop('closed');return;
      }
      const view=frame.view as DiveView;
      const old=this.current;
      if(this.scope&&old&&frame.tick<old.tick)return;
      const world=unpack(view,old?.sales);
      if(!world){this.redial(ws,performance.now());return;}
      this.last=performance.now();
      if(!this.scope){
        this.scope={epoch,protocol,wireVersion,roomId,matchId};
        this.lastSend=-Infinity;
        this.seq=0;this.sent.clear();this.times.length=0;
        this.smoothing.reset();
      }
      const sent=this.sent.get(frame.lastAcceptedSeq);
      if(sent!==undefined) {
        this.times.push(this.last-sent);
        if(this.times.length>24)this.times.shift();
        this.roundTrip=Math.min(250,Math.min(...this.times))*.001;
        for(const seq of this.sent.keys())if(seq<=frame.lastAcceptedSeq)this.sent.delete(seq);
      }
      if(old&&(old.leg!==world.leg||old.phase!==world.phase)) {
        this.outbox.edges=[];this.dirty=true;
      }
      this.outbox.accept(view.ack);
      this.current=world;
      this.me=view.me;this.votes=view.votes??[];
      this.status('live');
      if(world.phase==='result'){
        // Room state and the rematch vote are owned by the portal.
        this.stop('live');
        return;
      }
      if(!old||!Number.isFinite(this.lastSend))this.send(this.last);
    };
    ws.onclose=e=>this.disconnected(ws,e.code);
  }
  private disconnected(ws:WebSocket,code:number) {
    if(this.ws!==ws||this.stopped)return;
    this.ws=undefined;this.scope=undefined;this.closingAt=0;
    const resting=this.outbox.rest;
    this.outbox=new Outbox();
    this.outbox.rest=resting;
    this.dirty=false;this.urgent=false;
    if(code===4001)this.stop('moved');
    else if(code===4003)this.stop('closed');
    else{
      this.status('waiting');
      this.next=performance.now()+820;
    }
  }
  private redial(ws:WebSocket,now:number) {
    if(!this.closingAt) {
      this.closingAt=now;
      ws.close();
    }else if(now-this.closingAt>800){
      // A broken path can swallow the closing handshake. Retire this socket
      // locally; any delayed frames and the eventual close belong to its epoch.
      this.disconnected(ws,1006);
    }
  }
  private pulse() {
    if(this.stopped)return;
    const now=performance.now();
    if(!this.ws) {
      if(now>=this.next&&!document.hidden)this.open();
      return;
    }
    const age=now-this.last;
    if(age>1450)this.status('waiting');
    if(age>4100||this.closingAt){this.redial(this.ws,now);return;}
    const period=this.outbox.rest?600:this.outbox.edges.length?43:104;
    if(this.dirty||now-this.lastSend>=period)this.send(now);
  }
  private send(now:number) {
    if(!this.ws||!this.scope||!this.current||this.ws.readyState!==1||this.ws.bufferedAmount>4096)return;
    if(!this.urgent&&now-this.lastSend<41)return;
    if(!this.budget.take(now,this.urgent))return;
    this.urgent=false;
    const seq=++this.seq;
    const payload=this.outbox.frame(this.current);
    this.lastSend=now;
    this.sent.set(seq,now);
    this.ws.send(JSON.stringify({...this.scope,type:'input',seq,payload}));
    this.dirty=false;
  }
  order(input:Order, rest=false) {
    if(this.stopped)return;
    if(!this.scope||this.phase!=='live'){
      // Re-arm movement only after a fresh server view.
      this.outbox.update(still(),rest);return;
    }
    const axis=this.outbox.axis;
    const pressed=!!(input.fish||input.ping||input.stroke);
    const changed=this.outbox.rest!==rest;
    if(!pressed&&!changed&&axis.x===input.x&&axis.y===input.y)return;
    this.outbox.update(input,rest);
    this.urgent ||= pressed||changed;
    this.dirty=true;
    this.send(performance.now());
  }
  sample(dt:number) {
    if(!this.current)return;
    if(this.phase!=='live'||this.outbox.rest)return this.current;
    return this.smoothing.sample(this.current,this.me,dt,(performance.now()-this.last)*.001,
      this.roundTrip,this.outbox.axis,this.outbox.edges);
  }
  close() {
    this.stop(this.phase);
  }
}
