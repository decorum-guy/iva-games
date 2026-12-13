import {store,version,check} from './match.mjs'

// The platform owns identity, invitations, room revisions and rematch voting.
// The room adapter pins each action to the original match, even across a rematch.
export function valet(path){
 const sessions=store(path)
 const registration={
  gameId:'valet',collectionId:'other',title:'Я на минуточку!',listed:true,
  minPlayers:2,maxPlayers:4,status:'available',supportsBots:true,separateRoundStorage:true,
  rulesVersion:version,contentVersion:version,
  runtime:{
   async createMatch(command){return sessions.create(command)},
   async viewForPlayer(id,player){return sessions.view(id,player)},
   async applyAction(id,player,command){
    check(command.payload?.match===id)
    return sessions.action(id,player,{...command,payload:command.payload.move})
   },
   async status(id){return sessions.status(id)}
  }
 }
 return {registration,close:sessions.close}
}
