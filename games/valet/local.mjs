// Isolated loopback lobby for QA. No production account or portal cookies.
import {randomBytes,createHash} from 'node:crypto'
import {store,check,version} from './match.mjs'
const token=()=>randomBytes(18).toString('base64url')
export function lobby(path){
 const matches=store(path),db=matches.db
 db.exec('CREATE TABLE IF NOT EXISTS valet_lobby(code TEXT PRIMARY KEY,data TEXT)')
 const save=(code,r)=>db.prepare('INSERT OR REPLACE INTO valet_lobby VALUES(?,?)').run(code,JSON.stringify(r))
 const get=code=>JSON.parse(db.prepare('SELECT data FROM valet_lobby WHERE code=?').get(code)?.data??'null')
 function begin(code,r){
  const participants=Array.from({length:r.n},(_,i)=>{
   const playerId=r.players[i]??null
   return {participantId:'v'+i,playerId,displayName:String(i+1),seatIndex:i,
    controller:playerId?{kind:'human',playerId}:{kind:'bot',botProfileId:'valet',botVersion:version,difficulty:'normal'}}
  })
  r.match=matches.create({participants,startCommandId:code+'-'+r.game,roomId:code,settings:{},rulesVersion:version,contentVersion:version},r.game%r.n).matchId
 }
 return ({op,code,secret,n,humans,match,command})=>{
  check(typeof secret==='string'&&/^[a-z0-9-]{36}$/.test(secret),'FORBIDDEN')
  const player=createHash('sha256').update(secret).digest('hex')
  if(op==='new'){
   check([2,3,4].includes(n)&&Number.isInteger(humans)&&humans>=2&&humans<=n)
   code=token()
   save(code,{n,humans,players:[player],game:0,votes:[]})
  }
  check(typeof code==='string'&&code.length===24,'NOT_FOUND')
  const room=get(code);check(room,'NOT_FOUND')
  if(op==='join'&&!room.players.includes(player)){
   check(!room.match&&room.players.length<room.humans,'FULL')
   room.players.push(player)
   if(room.players.length===room.humans)begin(code,room)
   save(code,room)
  }
  const i=room.players.indexOf(player)
  check(i>=0,'FORBIDDEN')
  if(!room.match)return {code,joined:room.players.length,humans:room.humans}
  if(op==='again'&&match===room.match){
   check(matches.status(match).finished)
   if(!room.votes.includes(i))room.votes.push(i)
   if(room.votes.length===room.humans){room.game++;room.votes=[];begin(code,room)}
   save(code,room)
  }
  if(op==='move')check(match===room.match)
  const view=op==='move'?matches.action(room.match,player,command):matches.view(room.match,player)
  return {code,view,voted:room.votes.includes(i),votes:room.votes.length,humans:room.humans}
 }
}
