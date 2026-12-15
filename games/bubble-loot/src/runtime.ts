import Database from 'better-sqlite3';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  canonicalJson, SessionError, type ActionEnvelope, type GameRegistration, type RealtimeGameRuntime,
  type RealtimeInput, type StartMatchContext, type StartMatchRequest,
} from '@iva-games/session-kit';
import { HZ } from './contact';
import { tick } from './crew';
import { admit, controls, invalid, settings } from './admission';
import { still, voyage, type Order, type Voyage } from './voyage';
import { GAME, WIRE, RULES, CONTENT, project, type Controls, type Rematch } from './wire';

const DROP = 21, COVER = HZ * 2.5;
type RecordData = {
  players: (string|null)[]; host: string; periods: number[]; w: Voyage;
};
type Socket = { epoch:string; seq:number; ack:number; input?:Controls; last:number };
type Match = RecordData & {
  sockets:Map<number,Socket>; seen:number[]; active:boolean; failed?:boolean; votes:(Rematch|null)[];
};
type Ballot = { seat:number; choice:Rematch; action:string };
const missing = () => new SessionError('MATCH_NOT_FOUND','Погружение не найдено',404);
const conflict = () => new SessionError('START_CONFLICT','Команда уже отплыла',409);
const denied = () => new SessionError('FORBIDDEN','Нет доступа к погружению',403);

function seat(m: Match, player: string) {
  const i=m.players.indexOf(player);
  if(!player||i<0||m.w.crew[i].bot)throw denied();
  return i;
}
function socket(m: Match, i: number, epoch: string) {
  const c=m.sockets.get(i);
  if(!c||!epoch||epoch!==c.epoch)throw new SessionError('STALE_EPOCH','Погружение открыто в другой вкладке',409);
  return c;
}
function board(data:RecordData, votes:Ballot[]=[]):Match {
  return {...data,active:false,sockets:new Map(),seen:data.players.map(()=>data.w.tick),
    votes:data.players.map((_,i)=>votes.find(b=>b.seat===i)?.choice??null)};
}
function nextOrder(m: Match, i: number): Order|undefined {
  const d=m.w.crew[i], c=m.sockets.get(i), input=c?.input;
  d.substitute=!d.bot&&m.w.tick-m.seen[i]>=COVER;
  if (d.bot||d.substitute) {
    m.w.brain[i].period=m.periods[i];
    return;
  }
  if(!c||!input||input.rest||m.w.tick-c.last>=DROP||m.w.phase!==input.phase||m.w.leg!==input.leg)return still();
  const event=input.edges.shift();
  if (event) {
    c.ack=event.no;
    return event;
  }
  return {x:input.x,y:input.y};
}

/** All registered people must agree to play again through the portal. This
 * determines only the new map, never who can start a room or take a seat. */
function repeat(previous:RecordData, votes:Ballot[], roster:(string|null)[]) {
  if(previous.players.length!==roster.length||!roster.every((p,i)=>previous.players[i]===p))return false;
  const humans=roster.filter(Boolean).length;
  if(votes.length!==humans)return false;
  const same=votes.filter(p=>p.choice==='same').length;
  if(same*2!==humans)return same*2>humans;
  return votes.some(p=>previous.players[p.seat]===previous.host&&p.choice==='same');
}

/** A suspended server should behave like an absent crew, even if the old
 * socket messages and both reconnects arrive in one burst. Keep at most the
 * normal absence grace period. A 12-step cap per callback alone used to allow
 * 600+ steps per second after wake. Budget recovery over real server time. */
export class SimulationClock {
  private due=0;
  private budget=0;
  private last:number;
  constructor(now=performance.now()) {this.last=now;}
  count(now:number,running:boolean) {
    const elapsed=Math.max(0,now-this.last)*HZ/1000;
    this.last=now;
    if(!running){this.budget=this.due=0;return 0;}
    this.due=Math.min(COVER,this.due+elapsed);
    this.budget=Math.min(12,this.budget+1.6*elapsed);
    const n=Math.floor(Math.min(this.due,this.budget)+1e-8);
    this.due-=n;
    this.budget-=n;
    return n;
  }
}

export class BubbleRuntime implements RealtimeGameRuntime {
  readonly wireVersion = WIRE;
  private readonly db:Database.Database;
  private readonly active=new Map<string,Match>();
  private timer?: ReturnType<typeof setInterval>;
  private closed=false;
  constructor(path:string, auto=true) {
    this.db=new Database(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS bubble_matches(
        id TEXT PRIMARY KEY, room TEXT NOT NULL, command TEXT UNIQUE, fingerprint TEXT NOT NULL,
        body TEXT NOT NULL, closed INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS bubble_current ON bubble_matches(room) WHERE closed=0;
      CREATE INDEX IF NOT EXISTS bubble_rounds ON bubble_matches(room,closed);
      CREATE TABLE IF NOT EXISTS bubble_stops(command TEXT, room TEXT, PRIMARY KEY(command,room));
      CREATE TABLE IF NOT EXISTS bubble_map_choices(
        match TEXT, seat INTEGER, action TEXT, choice TEXT, PRIMARY KEY(match,seat)
      );
    `);
    if(auto){
      const clock=new SimulationClock();
      this.timer=setInterval(()=>{
        let running=false;
        for(const m of this.active.values()){
          if(m.active&&!m.failed){running=true;break;}
        }
        const n=clock.count(performance.now(),running);
        if(n)this.advanceTicks(n);
      },10);
      this.timer.unref();
    }
  }

  registration():GameRegistration {
    return {gameId:GAME,title:'Всплывёт — продадим!',collectionId:'other',minPlayers:2,maxPlayers:4,
      supportsBots:true,supportsRoomRematch:true,rulesVersion:RULES,contentVersion:CONTENT,
      status:'available',runtime:this,normalizeSettings:settings};
  }

  private ballots(id:string) {
    return this.db.prepare('SELECT seat,action,choice FROM bubble_map_choices WHERE match=? ORDER BY seat').all(id) as Ballot[];
  }
  private newSeed(room:string, players:(string|null)[]) {
    const row=this.db.prepare('SELECT id,body FROM bubble_matches WHERE room=? AND closed=1 ORDER BY rowid DESC LIMIT 1')
      .get(room) as {id:string;body:string}|undefined;
    const random=randomBytes(4).readUInt32LE();
    if(!row)return random;
    const old=JSON.parse(row.body) as RecordData;
    if(repeat(old,this.ballots(row.id),players))return old.w.seed;
    return random===old.w.seed?(random+1)>>>0:random;
  }
  async createMatch(input:StartMatchRequest, context?:StartMatchContext) {
    const {crew,players,host,levels}=admit(input,context);
    const hash=createHash('sha256').update(canonicalJson([input,host])).digest('hex');
    const start=input.startCommandId, room=input.roomId;
    if(this.db.prepare('SELECT 1 FROM bubble_stops WHERE command=? AND room=?').get(start,room))throw missing();
    const old=this.db.prepare(`SELECT id,fingerprint FROM bubble_matches WHERE command=? OR (room=? AND closed=0)
      ORDER BY command=? DESC LIMIT 1`).get(start,room,start) as {id:string;fingerprint:string}|undefined;
    if(old){
      if(old.fingerprint!==hash)throw conflict();
      return {matchId:old.id};
    }
    const matchId=randomUUID();
    const data:RecordData={players,host,periods:levels.map(l=>l==='easy'?13:l==='hard'?5:7),
      w:voyage(crew,this.newSeed(room,players))};
    this.db.prepare('INSERT INTO bubble_matches VALUES(?,?,?,?,?,0)').run(matchId,room,start,hash,JSON.stringify(data));
    this.active.set(matchId,board(data));
    return {matchId};
  }

  private match(id:string):Match {
    const m=this.active.get(id);
    if(m?.failed)throw new SessionError('LIVE_UNAVAILABLE','Не удалось сохранить погружение',503);
    if(m)return m;
    const row=this.db.prepare('SELECT body,closed FROM bubble_matches WHERE id=? AND closed<>2')
      .get(id) as {body:string;closed:number}|undefined;
    if(!row)throw missing();
    const data=JSON.parse(row.body) as RecordData;
    const result=board(data,row.closed===1?this.ballots(id):[]);
    // After a restart a voyage resumes on the first fresh input, not on the
    // existence of a save file. The portal owns the empty-room deadline.
    if(!row.closed)this.active.set(id,result);
    return result;
  }

  private save(id:string,m:Match) {
    const data:RecordData={w:m.w,players:m.players,host:m.host,periods:m.periods};
    this.db.prepare('UPDATE bubble_matches SET body=?,closed=? WHERE id=? AND closed=0')
      .run(JSON.stringify(data),Number(m.w.phase==='result'),id);
  }

  advanceTicks(n:number) {
    for(const [id,m] of this.active) {
      const w=m.w;
      if(m.failed||!m.active||w.phase==='result')continue;
      try{
        for(let i=0;i<n;i++){
          if(!m.players.some((player,j)=>player&&w.tick-m.seen[j]<COVER)){
            m.active=false;
            this.save(id,m);
            break;
          }
          const leg=w.leg, phase:Voyage['phase']=w.phase, bank=w.bank, open=w.open;
          const actions=w.crew.map((_,j)=>nextOrder(m,j));
          tick(w,actions);
          if(w.phase!==phase||w.leg!==leg||w.bank!==bank||w.open!==open||w.tick%(4*HZ)===0)this.save(id,m);
          if(m.w.phase==='result') {
            m.active=false;
            if(!m.sockets.size)this.active.delete(id);
            break;
          }
        }
      }catch{
        m.failed=true;
        console.error('BUBBLE_LOOT_CHECKPOINT_FAILED');
      }
    }
  }

  async liveConnect(id:string, player:string, epoch:string) {
    const m=this.match(id), i=seat(m,player);
    if(!epoch)invalid();
    if(m.sockets.get(i)?.epoch!==epoch)m.sockets.set(i,{epoch,seq:-1,ack:0,last:-Infinity});
    this.active.set(id,m);
    return this.liveSnapshot(id,player,epoch);
  }
  liveInput(id:string, player:string, frame:RealtimeInput) {
    const m=this.match(id), i=seat(m,player), c=socket(m,i,frame.epoch), w=m.w;
    if(!Number.isSafeInteger(frame.seq)||frame.seq<0)invalid();
    if(frame.seq<=c.seq)return;
    const input=controls(frame.payload);
    if(input.tick>w.tick||input.paid>w.sales.length)invalid();
    c.seq=frame.seq;
    if(w.phase!==input.phase||w.leg!==input.leg||w.tick-input.tick>HZ*2)return;
    c.input=input;
    if(input.rest||w.phase==='result'){
      c.input.edges=[];
      return;
    }
    input.edges=input.edges.filter(e=>e.no>c.ack);
    if(!m.active) {
      // If the whole boat was empty, allow the other players the normal
      // reconnection grace period before moving their existing fish.
      m.seen.fill(w.tick);
    }
    if(w.crew[i].substitute){
      w.crew[i].substitute=false;
      m.w.brain[i].goal=null;
    }
    c.last=w.tick;
    m.seen[i]=w.tick;
    m.active=true;
  }
  async liveSnapshot(id:string, player:string, epoch:string) {
    const m=this.match(id), i=seat(m,player), c=socket(m,i,epoch);
    return {tick:m.w.tick,serverTime:Date.now(),lastAcceptedSeq:c.seq,
      view:project(m.w,i,c.ack,c.input?.paid,m.votes)};
  }
  liveDisconnect(id:string, player:string, epoch:string) {
    const m=this.active.get(id);
    if(!m)return;
    const i=seat(m,player);
    if(m.sockets.get(i)?.epoch===epoch)m.sockets.delete(i);
    if(!m.sockets.size&&!m.active)this.active.delete(id);
  }
  async viewForPlayer(id:string, player:string) {
    const m=this.match(id);
    return project(m.w,seat(m,player),0,0,m.votes);
  }
  async status(id:string) {
    const m=this.match(id), w=m.w;
    if(w.phase!=='result')return {finished:false};
    return {finished:true,outcome:{bank:w.bank,goal:w.goal,paid:w.sales.length,
      won:w.bank>=w.goal,roof:w.bank>=w.gold,seconds:Math.ceil(w.tick/HZ)}};
  }

  async applyAction(id:string, player:string, cmd:ActionEnvelope) {
    const m=this.match(id), i=seat(m,player);
    const p=cmd.payload;
    if(m.w.phase!=='result'||cmd.expectedRevision!==m.w.tick || !p||typeof p!=='object'||
      !('matchId' in p)||p.matchId!==id||!('map' in p)||(p.map!=='same'&&p.map!=='new')||
      Object.keys(p).length!==2||typeof cmd.actionId!=='string'||!/^[a-zA-Z0-9._:-]{8,100}$/.test(cmd.actionId))invalid();
    const previous=this.ballots(id).find(row=>row.seat===i);
    if(previous){
      if(previous.action!==cmd.actionId||previous.choice!==p.map) {
        throw new SessionError('ACTION_CONFLICT','Карта уже выбрана',409);
      }
    }else{
      this.db.prepare('INSERT INTO bubble_map_choices VALUES(?,?,?,?)').run(id,i,cmd.actionId,p.map);
    }
    m.votes[i]=p.map;
    return {map:p.map};
  }

  async stopRoom(room:string, start:string, matchId:string|null=null) {
    const row=this.db.prepare('SELECT id FROM bubble_matches WHERE room=? AND command=?').get(room,start) as
      {id:string}|undefined;
    if(row&&matchId&&row.id!==matchId)throw missing();
    const m=row&&this.active.get(row.id);
    this.db.transaction(()=>{
      this.db.prepare('INSERT OR IGNORE INTO bubble_stops VALUES(?,?)').run(start,room);
      if(!row)return;
      if(m&&!m.failed)this.save(row.id,m);
      this.db.prepare('UPDATE bubble_matches SET closed=2 WHERE id=? AND closed=0').run(row.id);
    }).immediate();
    if(row)this.active.delete(row.id);
  }
  close() {
    if(this.closed)return;
    this.closed=true;
    clearInterval(this.timer);
    for(const [id,m] of this.active)if(!m.failed&&m.w.phase!=='result')this.save(id,m);
    this.active.clear();this.db.close();
  }
}
