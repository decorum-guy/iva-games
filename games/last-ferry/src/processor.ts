import {Motor,type Signal} from './sound'
declare const sampleRate:number
declare class AudioWorkletProcessor {port:MessagePort}
declare function registerProcessor(name:string,ctor:unknown):void
class Four extends AudioWorkletProcessor{
 core=new Motor()
 state?:Signal
 constructor(){super();this.port.onmessage=e=>{
   if(e.data===null)this.core=new Motor()
   this.state=e.data
 }}
 process(_:unknown,out:Float32Array[][]){
 if(this.state)this.core.render(out[0][0],out[0][1],sampleRate,this.state)
 return true
 }
}
registerProcessor('ferry-four',Four)
