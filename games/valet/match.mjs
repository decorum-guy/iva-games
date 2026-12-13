import {DatabaseSync} from 'node:sqlite'
import {randomUUID,createHash} from 'node:crypto'
import {start,actor,legal,play,winners,over,bot} from './rules.mjs'
export const version='valet@2'
const norm=value=>Array.isArray(value)?value.map(norm):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,norm(value[k])])):value
const hash=v=>createHash('sha256').update(JSON.stringify(norm(v))).digest('hex')
export function check(ok,code='REVISION_CONFLICT'){
 if(!ok)throw Object.assign(Error(code),{code,statusCode:code==='FORBIDDEN'?403:409})
}
export function store(path){
 const db=new DatabaseSync(path)
 db.exec(`PRAGMA busy_timeout=4000;
 PRAGMA journal_mode=WAL;
 PRAGMA synchronous=NORMAL;
 CREATE TABLE IF NOT EXISTS valet_matches(id TEXT PRIMARY KEY, key TEXT UNIQUE, fingerprint TEXT, data TEXT);
 CREATE TABLE IF NOT EXISTS valet_receipts(match TEXT, seat INTEGER, command TEXT, fingerprint TEXT, reply TEXT, PRIMARY KEY(match,seat,command));`)
 const get=db.prepare('SELECT data FROM valet_matches WHERE id=?')
 const put=db.prepare('UPDATE valet_matches SET data=? WHERE id=?')
 const receipt=db.prepare('SELECT fingerprint,reply FROM valet_receipts WHERE match=? AND seat=? AND command=?')
 const memo=db.prepare('INSERT INTO valet_receipts VALUES(?,?,?,?,?)')
 const previews=new Map()
 function atomic(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const res=fn();db.exec('COMMIT');return res}
  catch(e){db.exec('ROLLBACK');throw e}
 }
 function create(input,first=0){
  const {startCommandId:key,participants:roster}=input
  check(key&&input.roomId&&input.rulesVersion===version&&input.contentVersion===version,'INCOMPATIBLE_VERSION')
  const seats=[...roster].sort((a,b)=>a.seatIndex-b.seatIndex)
  const users=seats.filter(v=>v.controller.kind==='human')
  check(users.length&&users.every(u=>u.playerId&&u.controller.playerId===u.playerId)&&
   new Set(users.map(u=>u.playerId)).size===users.length&&new Set(seats.map(u=>u.seatIndex)).size===seats.length&&
   new Set(seats.map(u=>u.participantId)).size===seats.length&&seats.every(v=>v.controller.kind==='human'||(v.controller.kind==='bot'&&v.playerId===null)),'INVALID_ROSTER')
  const fingerprint=hash(input)
  return atomic(()=>{
   const prior=db.prepare('SELECT id,fingerprint FROM valet_matches WHERE key=?').get(key)
   if(prior){check(prior.fingerprint===fingerprint);return {matchId:prior.id}}
   const matchId=randomUUID(),state=start(seats.length,first)
   const data={matchId,seats,state,moves:[],due:Date.now()+1800}
   db.prepare('INSERT INTO valet_matches VALUES(?,?,?,?)').run(matchId,key,fingerprint,JSON.stringify(data))
   return {matchId}
  })
 }
 function read(id){
  const row=get.get(id);check(row,'NOT_FOUND');return JSON.parse(row.data)
 }
 function identify(data,player){
  const i=data.seats.findIndex(s=>s.playerId===player)
  check(player&&i>=0,'FORBIDDEN')
  return i
 }
 function move(data,m){
  const {next,motion,paid}=play(data.state,m)
  data.state=next;data.moves.push(m)
  data.due=Date.now()+motion.ticks*1000/120+1500+(paid?1000:0)
  previews.delete(data.matchId)
  put.run(JSON.stringify(data),data.matchId)
 }
 function result(data){
  return over(data.state)?{reason:'completed',scores:Object.fromEntries(data.seats.map((seat,i)=>[seat.participantId,data.state.cash[i]])),winnerParticipantIds:winners(data.state).map(i=>data.seats[i].participantId)}:null
 }
 function project(data,you){
  const {matchId,seats,state,moves}=data
  return {matchId,you,state,moves,revision:state.turn,names:seats.map(s=>s.displayName),bots:seats.map(s=>s.playerId===null),
   aim:previews.get(matchId)??null,outcome:result(data)}
 }
 function view(id,player){
  let data=read(id)
  const i=identify(data,player)
  if(!over(data.state)&&!data.seats[actor(data.state)].playerId&&Date.now()>=data.due-950){
   const m=previews.get(id)??bot(data.state,'smart',Math.random)
   previews.set(id,m)
   if(Date.now()>=data.due)atomic(()=>{
    const fresh=read(id)
    if(data.state.turn===fresh.state.turn)move(fresh,m)
    data=fresh
   })
  }
  return project(data,i)
 }
 function action(id,player,envelope){
  const {actionId:key,expectedRevision,payload}=envelope
  check(typeof key==='string'&&key.length>0&&key.length<=128&&payload&&typeof payload==='object','INVALID_INPUT')
  const data=read(id),i=identify(data,player)
  function validate(s){
   check(expectedRevision===s.turn&&actor(s)===i)
   check(legal(s,payload)&&Object.keys(payload).sort().join(',')===(payload.pass?'pass':'a,d,id')||
    (payload.preview===true&&!payload.pass&&legal(s,payload)&&Object.keys(payload).sort().join(',')==='a,d,id,preview'),'INVALID_INPUT')
  }
  if(payload.preview===true){
   validate(data.state)
   previews.set(id,{id:payload.id,a:payload.a,d:payload.d})
   return project(data,i)
  }
  return atomic(()=>{
   const fingerprint=hash(envelope),prior=receipt.get(id,i,key)
   if(prior){check(prior.fingerprint===fingerprint);return JSON.parse(prior.reply)}
   const fresh=read(id);validate(fresh.state)
   move(fresh,payload)
   const reply=project(fresh,i)
   memo.run(id,i,key,fingerprint,JSON.stringify(reply))
   return reply
  })
 }
 function status(id){
  const outcome=result(read(id))
  return outcome?{finished:true,outcome}:{finished:false}
 }
 return {db,create,action,view,status,close:()=>db.close()}
}
