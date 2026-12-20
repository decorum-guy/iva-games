let context,gain
export function unlock(volume,resume){
 if(!window.AudioContext)return
 context??=new AudioContext()
 if(!gain){gain=context.createGain();gain.connect(context.destination)}
 gain.gain.value=volume*.32
 if(volume>0){if(resume)resume(context).catch(()=>{});else if(context.state!=='running')context.resume().catch(()=>{})}
}
export function closeAudio(){
 const c=context
 context=gain=undefined
 if(c&&c.state!=='closed')void c.close().catch(()=>{})
}
function note(a,b,time,level,type='sine',delay=0){
 if(!gain)return
 const now=context.currentTime+delay,osc=context.createOscillator(),amp=context.createGain()
 osc.type=type;osc.frequency.setValueAtTime(a,now)
 osc.frequency.exponentialRampToValueAtTime(b,now+time)
 amp.gain.setValueAtTime(.0001,now);amp.gain.exponentialRampToValueAtTime(level,now+.009)
 amp.gain.exponentialRampToValueAtTime(.0001,now+time)
 osc.connect(amp);amp.connect(gain);osc.start(now);osc.stop(now+time+.01)
}
export function sound(event,v=1){
 if(event==='start'){note(105,320,.66,.54,'triangle');note(77,135,.57,.45)}
 if(event==='rail'){note(520,305,.27,v*.45);note(1520,1480,.21,v*.2)}
 if(event==='car'){note(210,53,.28,v*.9,'triangle');note(112,48,.15,v*.6)}
 if(event==='tap')note(660,500,.09,.19)
 if(event==='coin'||event==='win'){
  for(const [i,hz] of (event==='win'?[523,659,784,1047,1319]:[1319,1760,2093]).entries()){
   note(hz,hz,.48,.29,'sine',i*.102);note(hz*2.15,hz*2.14,.24,.055,'sine',i*.102)
  }
 }
}
