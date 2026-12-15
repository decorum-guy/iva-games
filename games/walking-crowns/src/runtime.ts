import { createHash, randomInt, randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import {
  canonicalJson, SessionError, type GameRegistration, type RealtimeGameRuntime,
  type RealtimeInput, type StartMatchRequest,
} from '@iva-games/session-kit';
import { champions, CONTENT, GAME, HZ, RULES, WIRE, stop, type Control, type World } from './model';
import { createWorld, step, valid } from './rules';
import { Recorder } from './film';
import { autopilot, pilot, type Level, type Pilot } from './pilot';
import { isHand, RELIEF, snapshot, STALE, type Hand } from './wire';

type Citizen = { seatIndex:number; id: string | null; name:string; level: Level };
type Checkpoint = { citizens:Citizen[]; world:World; pilots:Pilot[] };
type Socket = {
  epoch:string; seq:number; seen:number; turn:number; intent?:Hand;
  flip:boolean; ready:boolean;
};
type Active = {
  data: Checkpoint;
  film: Recorder;
  sockets: Map<number,Socket>;
  last: number;
  broken?: boolean;
};

function invalid():never {
  throw new SessionError('INVALID_INPUT','Неверные параметры процессии');
}

function settings(value:unknown={}) {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>k!=='changeValley'))invalid();
  const changeValley='changeValley' in value ? value.changeValley : false;
  if(typeof changeValley!=='boolean')invalid();
  return {changeValley};
}

function roster(request:StartMatchRequest):Citizen[] {
  const members=request.participants;
  if(!request.roomId||!request.startCommandId||request.rulesVersion!==RULES||request.contentVersion!==CONTENT||
    !Array.isArray(members)||members.length<2||members.length>4||
    new Set(members.map(p=>p.seatIndex)).size!==members.length||
    new Set(members.map(p=>p.participantId)).size!==members.length)invalid();
  const players=new Set<string>();
  const result:Citizen[]=[];
  for(const p of members) {
    if(!p.participantId||!Number.isInteger(p.seatIndex)||p.seatIndex<0||p.seatIndex>=4||typeof p.displayName!=='string')invalid();
    const c=p.controller;
    if(c.kind==='bot') {
      if(p.playerId!==null||!['easy','normal','hard'].includes(c.difficulty))invalid();
      result.push({seatIndex:p.seatIndex,id:null,name:p.displayName,level:c.difficulty});
    }else if(c.kind==='human') {
      if(!p.playerId||p.playerId!==c.playerId||players.has(p.playerId))invalid();
      players.add(p.playerId);
      result.push({seatIndex:p.seatIndex,id:p.playerId,name:p.displayName,level:'normal'});
    }else invalid();
  }
  if(!players.size)invalid();
  return result;
}

function track(data:Checkpoint):Active {
  return {data,film:new Recorder(),sockets:new Map(),last:performance.now()};
}
function seat(m:Active,id:string) {
  const i=m.data.citizens.findIndex(p=>p.id!==null&&p.id===id);
  if(i<0)throw new SessionError('FORBIDDEN','Нет места в этой партии',403);
  return i;
}
function current(m:Active,i:number,epoch:string) {
  const socket=m.sockets.get(i);
  if(!socket||socket.epoch!==epoch)throw new SessionError('STALE_EPOCH','Другая вкладка управляет короной',409);
  return socket;
}
function fillingIn(m:Active,i:number){
  const c=m.sockets.get(i);
  return !c || c.intent?.away===true || m.data.world.tick-c.seen>=RELIEF;
}
function project(m:Active,i:number) {
  const {world,citizens}=m.data;
  return snapshot(world,i,citizens.map((p,j)=>({
    name:p.name,bot:p.id===null,
    relief:world.phase!=='result'&&p.id!==null&&fillingIn(m,j),
    connected:p.id!==null&&m.sockets.has(j)&&!fillingIn(m,j),
  })));
}
function control(m:Active,i:number):Control {
  const {world:w,pilots}=m.data;
  const c=m.sockets.get(i);
  if(!c||fillingIn(m,i)){
    // A substitute may drive, but cannot vote away a player's intermission.
    // Permanent bot slots are still ready on the first tick of a break.
    if(w.phase==='rest'&&m.data.citizens[i].id!==null)return stop;
    return autopilot(w,i,pilots[i]);
  }
  if(!c.intent||w.tick-c.seen>=STALE||c.intent.round!==w.round||c.intent.phase!==w.phase)return stop;
  const input={x:c.intent.x,z:c.intent.z,flip:c.flip,ready:c.ready};
  c.flip=false;
  c.ready=false;
  return input;
}

export class CrownsRuntime implements RealtimeGameRuntime {
  readonly wireVersion = WIRE;
  private active=new Map<string,Active>();
  private store:Database.Database;
  private timer?: ReturnType<typeof setInterval>;

  constructor(file:string, live=true) {
    this.store=new Database(file);
    this.store.exec(`
      CREATE TABLE IF NOT EXISTS walking_crowns_matches(
        id TEXT PRIMARY KEY, room TEXT NOT NULL, command TEXT UNIQUE NOT NULL,
        fingerprint TEXT NOT NULL, data TEXT NOT NULL, state INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS walking_crowns_room ON walking_crowns_matches(room) WHERE state=0;
      CREATE TABLE IF NOT EXISTS walking_crowns_closed(room TEXT NOT NULL,command TEXT NOT NULL,PRIMARY KEY(room,command));
    `);
    for(const row of this.store.prepare('SELECT id FROM walking_crowns_matches WHERE state=0').all() as {id:string}[]) {
      this.match(row.id);
    }
    if(live) {
      this.timer=setInterval(()=>{
        const now=performance.now();
        // Share the timer between matches even after a long server pause.
        for(const [id,m] of this.active)this.catchUp(id,m,now,HZ*2);
      }, 1000/(HZ*2));
      this.timer.unref();
    }
  }

  registration():GameRegistration {
    return {gameId:GAME,title:'Королевство на вынос',collectionId:'other',minPlayers:2,maxPlayers:4,
      rulesVersion:RULES,contentVersion:CONTENT,supportsBots:true,supportsRoomRematch:true,status:'available',
      normalizeSettings:settings,runtime:this};
  }

  async createMatch(request:StartMatchRequest) {
    const citizens=roster(request), options=settings(request.settings);
    const {roomId,startCommandId}=request;
    const hash=createHash('sha256').update(canonicalJson(request)).digest('hex');
    const start=this.store.transaction(()=>{
      if(this.store.prepare('SELECT 1 FROM walking_crowns_closed WHERE room=? AND command=?').get(roomId,startCommandId))
        throw new SessionError('START_CONFLICT','Комната закрыта',409);
      const old=this.store.prepare(`
        SELECT id, fingerprint FROM walking_crowns_matches
        WHERE command=? OR (room=? AND state=0) ORDER BY command=? DESC LIMIT 1
      `).get(startCommandId,roomId,startCommandId) as {id:string;fingerprint:string}|undefined;
      if(old) {
        if(old.fingerprint!==hash)throw new SessionError('START_CONFLICT','Партия уже началась',409);
        return {matchId:old.id};
      }
      const last=this.store.prepare('SELECT data FROM walking_crowns_matches WHERE room=? AND state=1 ORDER BY rowid DESC LIMIT 1')
        .get(roomId) as {data:string}|undefined;
      const previous=last?(JSON.parse(last.data) as Checkpoint).world:undefined;
      const seed=previous&&!options.changeValley ? previous.seed : randomInt(0,0x100000000);
      const layout=previous&&options.changeValley ? (previous.layout+1)%3 : previous?.layout;
      const data:Checkpoint={citizens,world:createWorld(citizens.length,seed,layout),pilots:citizens.map((c,i)=>pilot(i,c.level))};
      const matchId=randomUUID();
      this.store.prepare('INSERT INTO walking_crowns_matches VALUES(?,?,?,?,?,0)').run(
        matchId,roomId,startCommandId,hash,JSON.stringify(data));
      return {matchId,data};
    });
    const creation=start.immediate();
    if(creation.data)this.active.set(creation.matchId,track(creation.data));
    return {matchId:creation.matchId};
  }

  private match(id:string):Active {
    const current=this.active.get(id);
    if(current?.broken)throw new SessionError('LIVE_UNAVAILABLE','Не удалось сохранить партию',503);
    if(current)return current;
    const row=this.store.prepare('SELECT data FROM walking_crowns_matches WHERE id=? AND state IN (0,1)').get(id) as
      {data:string}|undefined;
    if(!row)throw new SessionError('MATCH_NOT_FOUND','Партия недоступна',404);
    const data=JSON.parse(row.data) as Checkpoint;
    const m=track(data);
    if(data.world.phase!=='result')this.active.set(id,m);
    return m;
  }
  private save(id:string,m:Active) {
    if(!valid(m.data.world))throw new Error('Invalid walking-crowns checkpoint');
    const result=this.store.prepare('UPDATE walking_crowns_matches SET data=?,state=? WHERE id=? AND state=0')
      .run(JSON.stringify(m.data),Number(m.data.world.phase==='result'),id);
    if(result.changes!==1)throw new Error('Unknown walking-crowns match');
  }
  // A socket callback can run before an overdue timer. Finish the elapsed
  // ticks with the controls in force at that time, including stale steering
  // expiry. Never insert a new direction or a turn back into that gap.
  // A socket transition is different from background polling. Resolve the
  // complete interval up to its arrival before switching drivers. Otherwise
  // a late rejoin can replace a bot seconds before the new socket existed.
  // advance stops at the result even after an entire machine sleep.
  private catchUp(id:string,m:Active,now=performance.now(),budget=Infinity) {
    if(!this.timer||m.broken||m.data.world.phase==='result')return;
    const due=Math.floor((now-m.last)*HZ/1000+1e-8);
    if(due<=0)return;
    const n=Math.min(budget,due);
    m.last+=n*1000/HZ;
    this.advance(id,m,n);
  }
  private advance(id:string,m:Active,n:number) {
    if(m.broken)return;
    const w=m.data.world;
    try {
      let checkpoint=false;
      for(let t=0;t<n&&w.phase!=='result';t++){
        const last=w.phase,serial=w.serial;
        const cover=m.data.citizens.map((c,i)=>c.id!==null&&fillingIn(m,i));
        step(w,w.streets.map((_,i)=>control(m,i)));
        m.film.frame(w,i=>cover[i]);
        checkpoint ||= w.serial!==serial||last!==w.phase||w.tick%HZ===0;
      }
      // No client can observe the middle of this synchronous batch. Persist
      // all ownership changes and receipts once, before the next broadcast.
      if(checkpoint)this.save(id,m);
      if(w.phase==='result'&&!m.sockets.size)this.active.delete(id);
    }catch{
      m.broken=true;
      console.error('walking-crowns checkpoint unavailable');
    }
  }
  advanceTicks(n:number){
    if(!Number.isSafeInteger(n)||n<0)throw new RangeError();
    for(const [id,m] of this.active) {
      // Manual simulation uses normal single-tick writes, including the
      // checkpoint for each change of ownership and every receipt.
      for(let i=0;i<n&&!m.broken&&m.data.world.phase!=='result';i++)this.advance(id,m,1);
    }
  }

  async status(id:string){
    const m=this.match(id),w=m.data.world;
    if(w.phase==='result'){
      // The room can have a hole where a guest left before Start. Preserve
      // the original seat indices for the portal's archived score display.
      const scores:(number|null)[]=[];
      const seats=m.data.citizens.map((p,i)=>p.seatIndex??i);
      for(const [i,index] of seats.entries())scores[index]=w.streets[i].score;
      return {finished:true,outcome:{scores,winners:champions(w).map(i=>seats[i])}};
    }
    return {finished:false,humanConnected:[...m.sockets.keys()].some(i=>!fillingIn(m,i))};
  }
  async viewForPlayer(id:string,player:string) {
    const m=this.match(id);
    return project(m,seat(m,player));
  }
  async applyAction():Promise<never> {
    throw new SessionError('INVALID_ACTION','Используйте управление на поле');
  }

  async liveConnect(id:string,player:string,epoch:string) {
    if(!epoch)invalid();
    const m=this.match(id),i=seat(m,player);
    this.catchUp(id,m);
    if(m.sockets.get(i)?.epoch!==epoch) {
      m.sockets.set(i,{epoch,seq:-1,turn:0,seen:m.data.world.tick,flip:false,ready:false});
      m.data.pilots[i]=pilot(i,m.data.citizens[i].level);
    }
    this.active.set(id,m);
    return this.liveSnapshot(id,player,epoch);
  }

  liveInput(id:string,player:string,frame:RealtimeInput) {
    const m=this.match(id),w=m.data.world,i=seat(m,player);
    const c=current(m,i,frame.epoch);
    if(!Number.isSafeInteger(frame.seq)||frame.seq<0)invalid();
    if(frame.seq<=c.seq||w.phase==='result')return;
    if(!isHand(frame.payload))invalid();
    this.catchUp(id,m);
    if(m.broken||m.data.world.phase==='result')return;
    const h=frame.payload;
    if(h.tick>w.tick||h.tick<w.tick-HZ||h.round!==w.round||h.phase!==w.phase)return;
    const edge=h.turn>c.turn;
    c.turn=Math.max(c.turn,h.turn);
    c.seq=frame.seq;
    c.intent={...h};
    c.seen=w.tick;
    c.flip=!h.away&&w.phase==='run'&&(c.flip||edge);
    c.ready=!h.away&&w.phase==='rest'&&(c.ready||h.ready);
  }

  async liveSnapshot(id:string,player:string,epoch:string) {
    const m=this.match(id),i=seat(m,player),c=current(m,i,epoch);
    this.catchUp(id,m);
    if(m.broken)throw new SessionError('LIVE_UNAVAILABLE','Не удалось сохранить партию',503);
    return {tick:m.data.world.tick,serverTime:Date.now(),lastAcceptedSeq:c.seq,view:project(m,i)};
  }

  liveDisconnect(id:string,player:string,epoch:string) {
    const m=this.active.get(id);
    if(!m)return;
    const i=seat(m,player);
    if(m.sockets.get(i)?.epoch===epoch){
      this.catchUp(id,m);
      m.sockets.delete(i);
    }
    if(!m.sockets.size&&m.data.world.phase==='result')this.active.delete(id);
  }

  async stopRoom(room:string,command:string,id:string|null=null) {
    const close=this.store.transaction(()=>{
      const row=this.store.prepare('SELECT id FROM walking_crowns_matches WHERE room=? AND command=?')
        .get(room,command) as {id:string}|undefined;
      if(row&&id&&row.id!==id)throw new SessionError('START_CONFLICT','Другая партия',409);
      this.store.prepare('INSERT OR IGNORE INTO walking_crowns_closed VALUES(?,?)').run(room,command);
      if(!row)return;
      this.store.prepare('UPDATE walking_crowns_matches SET state=2 WHERE id=? AND state=0').run(row.id);
      return row.id;
    });
    const old=close.immediate();
    if(old)this.active.delete(old);
  }

  close() {
    clearInterval(this.timer);
    for(const [id,m] of this.active)if(!m.broken&&m.data.world.phase!=='result')this.save(id,m);
    this.active.clear();
    this.store.close();
  }
}
