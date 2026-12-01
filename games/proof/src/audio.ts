import slip from './sound/slip.mp3';
import forme from './sound/forme.mp3';
import roller from './sound/roller.mp3';
import crossing from './sound/crossing.mp3';
import metal from './sound/type.mp3';
import lever from './sound/lever.mp3';
import wood from './sound/wood.mp3';
// Original score and press foley. The short envelopes leave space between impressions.
export type Cue='page'|'step'|'leap'|'lift'|'hit'|'collect'|'print'|'lost'|'ending';
class PressAudio {
  private ctx?:AudioContext;
  private master?:GainNode;
  private bed?:AudioBufferSourceNode;
  private swell?:GainNode;
  private volume=.7;
  private mode='quiet';
  private track?:{source:AudioBufferSourceNode; gain:GainNode};
  private buffers=new Map<string,Promise<AudioBuffer>>();
  private serial=0;
  private timer?:ReturnType<typeof setTimeout>;
  private noise?:AudioBuffer;
  unlock(){
    try{
      this.ctx??=new AudioContext();
      if(!this.master){
        const compressor=this.ctx.createDynamicsCompressor();
        compressor.threshold.value=-14;compressor.ratio.value=5;
        this.master=this.ctx.createGain();this.master.gain.value=this.volume*.85;
        this.master.connect(compressor).connect(this.ctx.destination);
        const len=this.ctx.sampleRate*3;
        this.noise=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
        const d=this.noise.getChannelData(0);let seed=173;
        for(let i=0;i<len;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;d[i]=seed/2147483648;}
      }
      if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{});
      for(const path of [metal,lever,wood])if(!this.buffers.has(path))void this.buffer(path).catch(()=>{});
      this.ambience();
    }catch{ /* Silent play is fully supported. */ }
  }
  setVolume(v:number){this.volume=v;if(this.ctx && this.master)this.master.gain.setTargetAtTime(v*.85,this.ctx.currentTime,.045);}
  private buffer(url:string){
    let cached=this.buffers.get(url);
    if(!cached){
      cached=fetch(url).then(r=>{if(!r.ok)throw Error('audio load');return r.arrayBuffer();}).then(data=>this.ctx!.decodeAudioData(data));
      this.buffers.set(url,cached);
    }
    return cached;
  }
  scene(mode:string){
    if(this.mode===mode)return;
    const c=this.ctx;this.mode=mode;const sequence=++this.serial;
    clearTimeout(this.timer);this.timer=undefined;
    if(c && this.track){
      const {gain,source}=this.track;
      gain.gain.cancelScheduledValues(c.currentTime);
      gain.gain.setTargetAtTime(.0001,c.currentTime,.11);
      try{source.stop(c.currentTime+.55);}catch{/* Already ended. */}
      this.track=undefined;
    }
    this.ambience();
    if(!c||!this.master||mode==='quiet'||mode==='proof'||mode==='lost')return;
    const path=mode==='ending'?crossing:mode==='scene'?slip:mode==='board2'?roller:forme;
    const play=async()=>{
      try{
        const buf=await this.buffer(path);if(sequence!==this.serial || document.hidden)return;
        const source=c.createBufferSource(), gain=c.createGain();source.buffer=buf;
        gain.gain.value=mode==='scene'?.78:mode==='ending'?1.0:.82;
        source.connect(gain).connect(this.master!);this.track={source,gain};
        source.onended=()=>{
          source.disconnect();gain.disconnect();
          if(this.track?.source===source)this.track=undefined;
          if(sequence===this.serial && mode.startsWith('board'))this.timer=setTimeout(()=>void play(),mode==='board2'?1250:3200);
        };
        source.start(c.currentTime+(mode==='ending'?.60:.16));
      }catch{/* Interaction and the rest of the mix survive an unavailable asset. */}
    };
    void play();
  }
  private ambience(){
    if(!this.ctx || !this.master || !this.noise)return;
    const c=this.ctx;
    if(!this.bed){
      const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=870;
      this.swell=c.createGain();this.bed=c.createBufferSource();this.bed.buffer=this.noise;this.bed.loop=true;
      this.bed.connect(filter).connect(this.swell).connect(this.master);this.bed.start();
    }
    this.swell!.gain.setTargetAtTime(this.mode.startsWith('board')?.021:0,c.currentTime,.55);

  }
  private sample(url:string,gain:number,rate:number,delay=0){
    const c=this.ctx;if(!c || !this.master)return;
    const start=c.currentTime+delay;
    void this.buffer(url).then(buffer=>{
      if(c.currentTime-start>.18 || document.hidden)return;
      const src=c.createBufferSource(),g=c.createGain();src.buffer=buffer;src.playbackRate.value=rate;
      g.gain.value=gain;src.connect(g).connect(this.master!);src.start(Math.max(start,c.currentTime));
      src.onended=()=>{src.disconnect();g.disconnect();};
    }).catch(()=>{});
  }
  private tone(hz:number,duration:number,level:number,type:OscillatorType,delay=0,attack=.005,endHz=hz){
    if(!this.ctx || !this.master)return;
    const c=this.ctx, t=c.currentTime+delay, osc=c.createOscillator(),gain=c.createGain();
    osc.type=type;osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(endHz,t+duration);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(level,t+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(gain).connect(this.master);osc.start(t);osc.stop(t+duration+.01);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  private rub(freq:number,dur:number,level:number,delay=0){
    if(!this.ctx || !this.master || !this.noise)return;
    const c=this.ctx,t=c.currentTime+delay,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    src.buffer=this.noise;f.type='bandpass';f.frequency.value=freq;f.Q.value=.75;
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(level,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    src.connect(f).connect(g).connect(this.master);src.start(t,Math.random());src.stop(t+dur+.01);
    src.onended=()=>{src.disconnect();f.disconnect();g.disconnect();};
  }
  cue(k:Cue){
    if(k==='page'){this.rub(1800,.30,.23);this.rub(3400,.14,.12,.17);}
    if(k==='step'||k==='leap'||k==='lift'){this.sample(k==='leap'?wood:metal,k==='lift'?.55:.38,k==='leap'?1.12:.9,.22);this.rub(900,.11,.16);this.tone(k==='leap'?380:215,.12,.22,'sine',.10,.005,105);this.rub(k==='lift'?2600:1900,.09,.16,.12);}
    if(k==='hit'||k==='lost'){this.rub(420,.24,.49);this.tone(115,.38,.35,'triangle',0,.009,47);}
    if(k==='collect'){[330,495,660].forEach((v,i)=>this.tone(v,.45,.16,'sine',i*.09));}
    if(k==='print'){this.sample(lever,.68,.78,.08);this.sample(wood,.48,.68,.17);this.rub(1080,.33,.32);this.tone(100,.27,.54,'sine',.17,.009,45);this.rub(480,.18,.55,.18);this.rub(2400,.43,.28,.52);}
    if(k==='ending'){this.rub(850,.25,.13);}
  }
  suspend(){if(this.ctx)void this.ctx.suspend().catch(()=>{});}
  pause(){this.scene('quiet');if(this.ctx)void this.ctx.suspend().catch(()=>{});}
}
export const sound=new PressAudio();
