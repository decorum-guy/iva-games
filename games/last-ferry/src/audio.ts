import worklet from './processor?worker&url'
import {signal} from './sound'
import type {State} from './race'
export function audio(){
 let ctx:AudioContext|undefined,node:AudioWorkletNode|undefined,gain:GainNode|undefined
 let live=false
 return {
 enable(on:boolean){
 live=on
 if(on&&!ctx&&window.AudioContext){
 const c=ctx=new AudioContext()
 void c.audioWorklet?.addModule(worklet).then(()=>{
 if(ctx!==c)return
 node=new AudioWorkletNode(c,'ferry-four',{outputChannelCount:[2]})
 gain=c.createGain()
 gain.gain.value=0
 gain.gain.setTargetAtTime(live?.69:0,c.currentTime,.025)
 node.connect(gain).connect(c.destination)
 }).catch(()=>{})
 }
 if(on&&ctx?.state==='suspended')void ctx.resume()
 if(ctx&&gain)gain.gain.setTargetAtTime(on?.69:0,ctx.currentTime,.022)
 },
 reset(){node?.port.postMessage(null)},
 send(q:State,exit:number){if(live)node?.port.postMessage(signal(q,exit))},
 close(){node?.disconnect();gain?.disconnect();void ctx?.close();ctx=undefined}
 }
}
