// Preloaded in the disposable platform child only. Observe accepted peers and
// the server's own close events without changing any client or socket timers.
import { WebSocketServer } from 'ws'
const original=WebSocketServer.prototype.handleUpgrade
let serial=0
WebSocketServer.prototype.handleUpgrade=function(request,socket,head,accept){
  return original.call(this,request,socket,head,(peer,...rest)=>{
    const id=++serial
    process.send({id,type:'open'})
    peer.once('close',code=>process.send({id,type:'close',code}))
    accept(peer,...rest)
  })
}
