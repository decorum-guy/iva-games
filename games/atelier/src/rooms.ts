import Database from 'better-sqlite3'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {canonicalJson,SessionError,type GameRegistration,type GameRuntime,type ActionEnvelope} from '@iva-games/session-kit'
import * as moon from './moon-heist/index'
import * as dragon from './dragon-by-the-yard/index'
import * as cats from './catapult-cats/index'

type Board = {kind:'moon'; state:moon.State; inputs:(moon.Input|null)[]} |
  {kind:'dragon';state:dragon.State} | {kind:'cats';state:cats.State}
type Match = {board:Board; players:(string|null)[]; due:number; events:unknown[]}
type Row = {id:string;body:string;hash:string;closed:number}
const presets = [
  ['moon-heist','Кто крутил луну?',4],['dragon-by-the-yard','Дракон на метраж',2],['catapult-cats','Котопульта',2]
] as const
function conflict():never {throw new SessionError('ACTION_CONFLICT','Обновите позицию',409)}
function requireValid(ok:unknown):asserts ok {if(!ok)throw new SessionError('INVALID_ACTION','Недопустимый ход',400)}
function digest(input:unknown){return createHash('sha256').update(canonicalJson(input)).digest('hex')}
function view(b:Board){
  if(b.kind==='moon')return moon.publicView(b.state)
  if(b.kind==='cats')return cats.publicView(b.state)
  return dragon.publicView(b.state)
}
function nextDue(m:Match,now:number){
  const b=m.board
  if(b.state.phase==='finished'||b.state.phase==='pause')return 0
  if(b.kind==='moon')return now+moon.BEAT_MS
  if(b.kind==='cats')return now+cats.TIMEOUT_MS
  const actor=dragon.publicView(b.state).actor!
  return now+(m.players[actor-1]?dragon.TIMEOUT_MS:1550)
}
function commit<S>(m:Match,target:{state:S},result:{state:S;events:unknown[];status:string},now:number){
  requireValid(result.status==='applied')
  target.state=result.state
  m.events=result.events
  if(!result.events.length||!result.events.every(e=>(e as {type:string}).type==='setup'))m.due=nextDue(m,now)
}
function advance(m:Match,now:number){
  const b=m.board
  for(let i=0;m.due && m.due<=now && i<450;i++){
    const at=m.due, revision=b.state.revision
    if(b.kind==='moon'){
      const v=moon.publicView(b.state)
      const inputs=m.players.map((p,j)=>p?b.inputs[j]:moon.bot(v,j+1))
      commit(m,b,moon.step(b.state,{type:'beat',revision,inputs}),at)
      b.inputs.fill(null)
    }else if(b.kind==='cats'){
      commit(m,b,cats.step(b.state,{type:'timeout',revision,window:b.state.window}),at)
    }else{
      const v=dragon.publicView(b.state),player=v.actor!
      commit(m,b,dragon.step(b.state,m.players[player-1]?{type:'timeout',revision}:dragon.bot(v,player)),at)
    }
  }
}
function act(m:Match,seat:number,cmd:ActionEnvelope,now:number){
  const b=m.board,revision=b.state.revision
  const raw=(cmd.payload as {command:Record<string,unknown>}).command
  requireValid(raw && typeof raw==='object')
  if(b.state.phase==='finished'||cmd.expectedRevision!==revision && b.kind==='dragon')conflict()
  if(b.kind==='moon'){
    // A press arriving just after the tick applies to the next open tick only.
    if(cmd.expectedRevision>revision || revision-cmd.expectedRevision>1 || raw.wave!==b.state.wave || b.inputs[seat])conflict()
    requireValid(raw.type==='move')
    const parsed=moon.cleanInput({type:'beat',revision,inputs:m.players.map((_,j)=>j===seat?raw.input:null)},m.players.length)
    requireValid(parsed?.type==='beat' && parsed.inputs?.[seat])
    b.inputs[seat]=parsed.inputs[seat]
  }else if(b.kind==='dragon'){
    requireValid(raw.type==='continue'||((raw.type==='cut'||raw.type==='choose')&&raw.player===seat+1))
    commit(m,b,dragon.step(b.state,{...raw,revision}),now)
  }else{
    if(raw.window!==b.state.window || cmd.expectedRevision>revision)conflict()
    const parsed=cats.cleanInput(raw)
    requireValid(parsed?.type==='input' && parsed.inputs[seat] && !parsed.inputs[1-seat])
    // Two players may confirm concurrently, but never confirm a different trajectory.
    if(cmd.expectedRevision!==revision){
      const edge=parsed.inputs[seat]!
      if(edge.height===undefined ? raw.pair!==b.state.pending.join(',') : raw.previous!==b.state.pending[seat])conflict()
    }
    commit(m,b,cats.step(b.state,{...parsed,revision}),now)
    const bot=m.players.indexOf(null)
    if(bot>=0 && b.state.ready[seat]){
      const v=cats.publicView(b.state)
      const reply=cats.bot(v,bot===0?'left':'right')
      if(reply)commit(m,b,cats.step(b.state,reply),now)
    }
  }
}
export function atelierRooms(path:string,clock=Date.now){
  const db=new Database(path)
  db.exec(`CREATE TABLE IF NOT EXISTS atelier_matches(id TEXT PRIMARY KEY,game TEXT,room TEXT,start TEXT UNIQUE,hash TEXT,body TEXT,closed INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS atelier_stops(room TEXT,start TEXT,PRIMARY KEY(room,start));
    CREATE TABLE IF NOT EXISTS atelier_actions(id TEXT,seat INTEGER,action TEXT,hash TEXT,PRIMARY KEY(id,seat,action));`)
  const games:GameRegistration[]=presets.map(([gameId,title,maxPlayers])=>{
    const rulesVersion=gameId+'@1',contentVersion=gameId+'-content@1'
    function read(id:string,player?:string,command?:ActionEnvelope){
      const row=db.prepare('SELECT * FROM atelier_matches WHERE id=? AND game=? AND closed=0').get(id,gameId) as Row|undefined
      if(!row)throw new SessionError('MATCH_NOT_FOUND','Матч не найден',404)
      const m=JSON.parse(row.body) as Match
      const seat=player?m.players.indexOf(player):-1
      if(player!==undefined && seat<0)throw new SessionError('FORBIDDEN','Нет места в этой игре',403)
      const now=clock()
      advance(m,now)
      if(command){
        if((command.payload as {match?:string})?.match!==id)conflict()
        const hash=digest(command)
        const old=db.prepare('SELECT hash FROM atelier_actions WHERE id=? AND seat=? AND action=?').get(id,seat,command.actionId) as {hash:string}|undefined
        if(old && old.hash!==hash)conflict()
        if(!old){
          act(m,seat,command,now)
          db.prepare('INSERT INTO atelier_actions VALUES(?,?,?,?)').run(id,seat,command.actionId,hash)
        }
      }
      const body=JSON.stringify(m)
      if(row.body!==body)db.prepare('UPDATE atelier_matches SET body=? WHERE id=?').run(body,id)
      return {match:id,seat:seat+1,board:view(m.board),events:m.events,remaining:m.due?Math.max(0,m.due-now):null}
    }
    const runtime:GameRuntime={
      async createMatch(input){
        const {roomId,startCommandId,participants}=input
        requireValid(input.rulesVersion===rulesVersion&&input.contentVersion===contentVersion)
        const roster=[...participants].sort((a,b)=>a.seatIndex-b.seatIndex)
        const players=roster.map(p=>p.playerId)
        requireValid(players.length>=2&&players.length<=maxPlayers&&players.some(Boolean)&&
          new Set(players.filter(Boolean)).size===players.filter(Boolean).length&&new Set(roster.map(p=>p.seatIndex)).size===players.length&&
          roster.every(p=>p.controller.kind==='human'?!!p.playerId&&p.playerId===p.controller.playerId:p.playerId===null))
        if(db.prepare('SELECT 1 FROM atelier_stops WHERE room=? AND start=?').get(roomId,startCommandId))conflict()
        const hash=digest(input)
        const old=db.prepare('SELECT * FROM atelier_matches WHERE start=?').get(startCommandId) as Row|undefined
        if(old){if(old.hash!==hash||old.closed)conflict();return {matchId:old.id}}
        const seed=randomBytes(4).readUInt32LE()
        const board:Board=gameId==='moon-heist'?{kind:'moon',state:moon.init(seed,players.length,1),inputs:players.map(()=>null)}
          :gameId==='catapult-cats'?{kind:'cats',state:cats.init(seed)}:{kind:'dragon',state:dragon.init(seed)}
        const m:Match={board,players,due:0,events:[]}
        m.due=nextDue(m,clock()+2200)
        const matchId=randomUUID()
        db.prepare('INSERT INTO atelier_matches(id,game,room,start,hash,body) VALUES(?,?,?,?,?,?)').run(matchId,gameId,roomId,startCommandId,hash,JSON.stringify(m))
        return {matchId}
      },
      async viewForPlayer(id,p){return read(id,p)},
      async applyAction(id,p,cmd){return db.transaction(read)(id,p,cmd)},
      async status(id){
        const {board}=read(id)
        return board.phase==='finished'?{finished:true,outcome:'winners' in board?{winners:board.winners}:{score:board.score,won:board.won}}:{finished:false}
      },
      async stopRoom(room,start,id){
        db.prepare('INSERT OR IGNORE INTO atelier_stops VALUES(?,?)').run(room,start)
        db.prepare('UPDATE atelier_matches SET closed=1 WHERE game=? AND room=? AND (start=? OR id=?)').run(gameId,room,start,id)
      }
    }
    return {gameId,title,collectionId:'other',minPlayers:2,maxPlayers,rulesVersion,contentVersion,status:'available',runtime,supportsBots:true,separateRoundStorage:true}
  })
  return {games,close:()=>db.close()}
}
