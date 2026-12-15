import { CONTENT, GAME, HZ, RULES, WIRE, stop, type Control } from './model';
import { RELIEF, type Hand, type Snapshot } from './wire';

export type Link = 'waiting' | 'playing' | 'signal' | 'elsewhere' | 'blocked' | 'final';
export type Room = {
  roomId:string;
  matchId:string;
  request:<T>(path:string)=>Promise<T>;
  finished:boolean;
};
type SocketFrame = {
  protocol:string; wireVersion:string; roomId:string; matchId:string;
  gameId:string; rulesVersion:string; contentVersion:string; epoch:string;
  type:string; view:Snapshot; lastAcceptedSeq:number; tick:number;
};
const protocol='iva-live@1';
const driverDeadline=RELIEF*1000/HZ;
const beat=94;
const gap=40;
// The portal accepts 30 inputs in a sliding second per seat. Keep headroom
// for an immediate stop, turn or pause when a finger drags continuously.
const steeringBudget=24;
const burstBudget=28;

/** Only the server can assign a seat. A new epoch starts neutral, even on a
 * restored page. A supplanted tab stays quiet until explicitly reclaimed. */
export class Live {
  private socket?:WebSocket;
  private room:Room;
  private epoch='';
  private seq=0;
  private turn=0;
  private firstTurnSeq=0;
  private turnTick=-1;
  private turnReceipt=-1;
  private chargeBefore=0;
  private preview=false;
  private seatReady=false;
  private away=false;
  private intent:Control=stop;
  private sent=-Infinity;
  private pending=false;
  private urgent=false;
  private steeringAt=-Infinity;
  private recent:number[]=[];
  private dead=false;
  private attempts=0;
  private alarm?:number;
  private interval?:number;
  private path:string;
  private notify:()=>void;
  private last=0;
  private requestInFlight=false;
  private generation=0;
  private closed=false;
  link:Link='waiting';
  latest?:Snapshot;
  received=0;

  constructor(room:Room,notify:()=>void) {
    this.room=room;
    this.path='/rooms/'+encodeURIComponent(room.roomId);
    this.notify=notify;
    this.interval=window.setInterval(()=>this.pulse(),25);
    if(room.finished)void this.outcome();
    else this.connect();
  }
  get predictingTurn(){return this.preview && this.turnTick!==-1 && this.link==='playing' && !this.away;}

  private state(link:Link) {
    if(this.closed||this.link===link)return;
    this.link=link;
    this.notify();
  }
  private connect() {
    if(this.closed||this.link==='final'||this.socket)return;
    clearTimeout(this.alarm);
    this.generation++;
    const url=new URL('/api/platform/v1'+this.path+'/live',location.href);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const socket=new WebSocket(url);
    this.socket=socket;
    this.last=performance.now();
    this.epoch='';
    this.dead=false;
    socket.onmessage=event=>{
      if(this.socket!==socket||this.closed||this.dead)return;
      let frame:SocketFrame;
      try{frame=JSON.parse(event.data);}catch{return;}
      if(frame.type!=='snapshot')return;
      if(frame.protocol!==protocol||frame.gameId!==GAME||frame.wireVersion!==WIRE||
        frame.roomId!==this.room.roomId||frame.matchId!==this.room.matchId||
        frame.rulesVersion!==RULES||frame.contentVersion!==CONTENT||
        !frame.epoch||this.epoch&&frame.epoch!==this.epoch) {
        this.drop('blocked');return;
      }
      const initial=!this.epoch;
      const view=frame.view, w=view.valley;
      const old=this.latest?.valley;
      if(!initial&&old&&frame.tick<old.tick)return;
      if(initial) {
        this.seq=this.turn=this.firstTurnSeq=0;
        this.turnTick=-1;
        this.intent=stop;
        this.epoch=frame.epoch;
      }
      if(initial || old?.round!==w.round||old.phase!==w.phase){
        this.seatReady=false;
        this.turnTick=-1;
        this.intent=stop;
      }
      if(this.turnTick>=0&&frame.lastAcceptedSeq>=this.firstTurnSeq){
        // Delivery can be acknowledged between ticks. Only the next step
        // changes the king. If it refuses the request, use its actual row.
        const applied=w.streets[view.me].turnAt>this.chargeBefore;
        if(applied||(this.turnReceipt>=0&&frame.tick>this.turnReceipt))this.turnTick=-1;
        else this.turnReceipt=frame.tick;
      }
      const received=performance.now();
      const takeover=!this.away&&view.visitors[view.me].relief&&!this.latest?.visitors[view.me].relief;
      if(!initial&&w.phase!=='result'&&(takeover||received-this.last>=driverDeadline)){
        this.neutral();
        if(socket!==this.socket)return;
      }
      const resuming=this.link==='signal';
      this.latest=view;
      this.received=this.last=received;
      this.attempts=0;
      if(w.phase==='result'){this.drop('final');return;}
      if(resuming&&!this.away&&view.visitors[view.me].relief){
        // Incoming snapshots can outlive our uplink. Ask for the seat with
        // neutral frames only. Until the server hands it back, a fresh key
        // must not be queued to take effect at some later point.
        this.send(false,false,true);
        return;
      }
      this.state('playing');
      if(initial||resuming)this.send(true,true);
    };
    socket.onclose=event=>{
      if(this.closed||this.socket!==socket)return;
      this.socket=undefined;
      if(event.code===4001) {this.drop('elsewhere');return;}
      if(this.room.finished){void this.outcome();return;}
      if(event.code===4003||!this.epoch&&this.attempts>=2)void this.checkRoom();
      else this.lost();
    };
  }
  // A 4003 may mean a changed match, a revoked seat, an owner closing
  // the room, or a temporarily unavailable runtime. Only a finished game
  // has a receipt. Do not reconnect to a different match under an old UI.
  private async checkRoom(){
    this.drop('signal');
    const ticket=this.generation;
    try{
      const {room}=await this.room.request<{room:{gameId:string;matchId?:string;state:string}}>(this.path);
      if(this.closed||ticket!==this.generation)return;
      if(room?.gameId!==GAME||room.matchId!==this.room.matchId)this.drop('blocked');
      else if(room.state==='finished')this.finished();
      else if(room.state==='playing')this.lost();
      else this.drop('blocked');
    }catch(error){
      if(this.closed||ticket!==this.generation)return;
      if([401,403,404].includes((error as {status:number})?.status))this.drop('blocked');
      else this.lost();
    }
  }
  private drop(link:Link) {
    this.generation++;
    const s=this.socket;
    this.socket=undefined;
    this.dead=true;
    clearTimeout(this.alarm);
    this.turnTick=-1;
    this.intent=stop;
    this.state(link);
    if(s&&s.readyState<2)s.close();
  }
  private lost() {
    if(this.closed||this.link==='final'||this.link==='elsewhere'||this.link==='blocked')return;
    this.drop('signal');
    const delay=Math.min(5200,300*2**Math.min(5,this.attempts++));
    this.alarm=window.setTimeout(()=>this.room.finished?void this.outcome():this.connect(),delay);
  }
  private async outcome() {
    if(this.requestInFlight||this.closed||this.link==='final')return;
    this.requestInFlight=true;
    try {
      const result=await this.room.request<{view:Snapshot;matchId?:string}>(this.path+'/match');
      if(this.closed)return;
      if(result.matchId&&result.matchId!==this.room.matchId){this.drop('blocked');return;}
      if(result.view?.valley?.phase==='result'){
        this.latest=result.view;
        this.received=performance.now();
        this.drop('final');
      }else if(this.room.finished)this.lost();
    }catch(error) {
      const status=(error as {status:number})?.status;
      if([401,403,404].includes(status))this.drop('blocked');
      else if(this.room.finished)this.lost();
    }finally{this.requestInFlight=false;}
  }
  finished() {
    this.generation++;
    this.room.finished=true;
    void this.outcome();
  }
  reclaim() {
    if(this.closed||this.link==='final')return;
    this.drop('waiting');
    if(this.room.finished)void this.outcome();
    else this.connect();
  }
  set(input:Control) {
    if(this.link!=='playing'||this.away)return;
    const w=this.latest!.valley;
    const edge=input.flip&&w.phase==='run';
    if(edge) {
      this.turn++;
      this.turnTick=w.tick;
      this.turnReceipt=-1;
      const street=w.streets[this.latest!.me];
      this.chargeBefore=street.turnAt;
      this.preview=w.tick+1>=street.turnAt&&street.row.length>=2;
      this.firstTurnSeq=this.seq+1;
    }
    const was=this.intent;
    const change=input.x!==was.x||input.z!==was.z;
    const sharp=change&&input.x*was.x+input.z*was.z<.60;
    this.intent={x:input.x,z:input.z};
    if(input.ready)this.seatReady=true;
    if(change||edge||input.ready)this.send(true,!!edge||!!input.ready||sharp);
  }
  suspend(value:boolean) {
    if(this.away===value)return;
    this.away=value;
    this.intent=stop;
    this.turnTick=-1;
    this.seatReady=false;
    this.send(true,true);
  }
  private send(changed=false,urgent=false,probing=false) {
    this.pending||=changed;
    this.urgent||=urgent;
    const w=this.latest?.valley,s=this.socket,now=performance.now();
    const allowed=this.link==='playing'||(probing&&this.link==='signal');
    if(!w||!this.epoch||!allowed||s?.readyState!==1||s.bufferedAmount>4096)return;
    while(this.recent.length&&now-this.recent[0]>=1000)this.recent.shift();
    if(this.recent.length>=(this.urgent?burstBudget:steeringBudget))return;
    if(!this.urgent&&(this.pending?now-this.steeringAt<gap:now-this.sent<beat))return;
    const payload:Hand={x:this.intent.x,z:this.intent.z,turn:this.turn,round:w.round,phase:w.phase,
      tick:w.tick,ready:this.seatReady,away:this.away};
    s.send(JSON.stringify({protocol,wireVersion:WIRE,roomId:this.room.roomId,matchId:this.room.matchId,
      epoch:this.epoch,type:'input',seq:++this.seq,payload}));
    this.recent.push(now);
    if(this.pending)this.steeringAt=now;
    this.sent=now;
    this.pending=this.urgent=false;
  }
  // The driver can change even on an open connection. Release held keys
  // at the server's takeover deadline. A brief stall can recover in the same
  // epoch unless a turn is still unacknowledged and might be replayed late.
  private neutral() {
    if(this.link!=='playing')return;
    if(this.turnTick!==-1){this.lost();return;}
    this.intent=stop;
    this.seatReady=false;
    this.pending=this.urgent=true;
    this.state('signal');
  }
  private pulse() {
    if(this.closed||!this.socket)return;
    const age=performance.now()-this.last;
    if(age>(this.epoch?5000:10000)){this.lost();return;}
    if(this.epoch&&age>=driverDeadline){this.neutral();return;}
    this.send();
  }
  close() {
    this.closed=true;
    clearInterval(this.interval);
    this.drop('signal');
  }
}
