function attachMixRecorder() {
 const nativeConnect = AudioNode.prototype.connect
 const nativeDisconnect = AudioNode.prototype.disconnect
 const destinations = new WeakMap()
 const recordings = []
 const deviceGains = []
 window.ivaQADeviceGains=()=>deviceGains.map(g=>g.gain.value)
 let stopped = false
 function tap(destination) {
  if (!(destination instanceof AudioDestinationNode) || !(destination.context instanceof AudioContext) || stopped) return destination
  if(destinations.has(destination)) return destinations.get(destination)
  const context = destination.context
  const master = context.createGain()
  const silentDevice = context.createGain(); silentDevice.gain.value = 0; deviceGains.push(silentDevice); nativeConnect.call(master,silentDevice); nativeConnect.call(silentDevice,destination)
  const output = context.createMediaStreamDestination()
  nativeConnect.call(master,output)
  const recorder = new MediaRecorder(output.stream,{mimeType:'audio/webm;codecs=opus', audioBitsPerSecond:192000})
  const chunks = []
  const finished = new Promise((resolve,reject)=>{
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data)}
    recorder.onerror=event=>reject(new Error(event.error?.message||'Recording error'))
    recorder.onstop=()=>resolve(new Blob(chunks))
  })
  recorder.start(250)
  recordings.push({recorder,finished,output,started:performance.now()})
  destinations.set(destination,master)
  return master
 }
 AudioNode.prototype.connect=function(destination,...rest) {
   const replacement=tap(destination)
   const result=nativeConnect.call(this,replacement,...rest)
   return destination instanceof AudioNode ? destination : result
 }
 AudioNode.prototype.disconnect=function(...args) {
   if(args[0] instanceof AudioDestinationNode) args[0]=destinations.get(args[0])||args[0]
   return nativeDisconnect.call(this,...args)
 }
 window.ivaEndMixRecording=async()=>{
  stopped=true
  return Promise.all(recordings.map(async ({recorder,finished,output,started})=>{
    if(recorder.state!=='inactive') recorder.stop()
    const blob=await finished; output.stream.getTracks().forEach(x=>x.stop())
    const binary=new Uint8Array(await blob.arrayBuffer()); let str=''
    for(let i=0;i<binary.length;i+=0x4000)str+=String.fromCharCode(...binary.subarray(i,i+0x4000))
    return {startMs:started,base64:btoa(str)}
  }))
 }
}
module.exports={attachMixRecorder}
