// Original score and press foley. The short envelopes leave space between impressions.
export type Cue='page'|'step'|'leap'|'lift'|'hit'|'collect'|'print'|'lost'|'ending';
class PressAudio {
  private ctx?:AudioContext;
  private master?:GainNode;
  private bed?:AudioBufferSourceNode;
  private swell?:GainNode;
  private volume=.7;
  private mode='quiet';
  private notes=0;
  private timer?:ReturnType<typeof setTimeout>;
  private noise?:AudioBuffer;
  unlock(){
    try{
      this.ctx??=new AudioContext();
      if(!this.master){
        const compressor=this.ctx.createDynamicsCompressor();
        compressor.threshold.value=-14;compressor.ratio.value=5;
        this.master=this.ctx.createGain();this.master.gain.value=this.volume*.66;
        this.master.connect(compressor).connect(this.ctx.destination);
        const len=this.ctx.sampleRate*3;
        this.noise=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
        const d=this.noise.getChannelData(0);let seed=173;
        for(let i=0;i<len;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;d[i]=seed/2147483648;}
      }
      if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{});
      this.ambience();
    }catch{ /* Silent play is fully supported. */ }
  }
  setVolume(v:number){this.volume=v;if(this.ctx && this.master)this.master.gain.setTargetAtTime(v*.66,this.ctx.currentTime,.045);}
  scene(mode:string){if(this.mode===mode)return;this.mode=mode;this.notes=0;this.ambience();}
  private ambience(){
    if(!this.ctx || !this.master || !this.noise)return;
    const c=this.ctx;
    if(!this.bed){
      const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=870;
      this.swell=c.createGain();this.bed=c.createBufferSource();this.bed.buffer=this.noise;this.bed.loop=true;
      this.bed.connect(filter).connect(this.swell).connect(this.master);this.bed.start();
    }
    this.swell!.gain.setTargetAtTime(this.mode==='quiet'?0:this.mode==='ending'?.022:.046,c.currentTime,.55);
    if(!this.timer && this.mode!=='quiet')this.music();
  }
  private music(){
    this.timer=undefined;if(this.mode==='quiet' || !this.ctx)return;
    const i=this.notes++, final=this.mode==='ending', tension=this.mode==='board2';
    const bass=final?130.81:tension?98:110;
    const ratio=[1,1.5,1.2,1.125,1.5,1.333,1.125,1][i%8];
    if(!document.hidden){this.tone(bass*ratio,1.9,.105,'sine',0,.15);
      this.tone(bass*ratio*2,1.35,.032,'triangle',.11,.22);
      if(i%4===0)this.tone(bass*.5,2.4,.09,'sine',0,.32);}
    this.timer=setTimeout(()=>this.music(),tension?1240:final?1980:2340);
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
    if(k==='step'||k==='leap'||k==='lift'){this.rub(900,.11,.21);this.tone(k==='leap'?380:215,.12,.22,'sine',.10,.005,105);this.rub(k==='lift'?2600:1900,.09,.16,.12);}
    if(k==='hit'||k==='lost'){this.rub(420,.24,.49);this.tone(115,.38,.35,'triangle',0,.009,47);}
    if(k==='collect'){[330,495,660].forEach((v,i)=>this.tone(v,.45,.16,'sine',i*.09));}
    if(k==='print'){this.rub(1080,.33,.32);this.tone(100,.27,.54,'sine',.17,.009,45);this.rub(480,.18,.55,.18);this.rub(2400,.43,.28,.52);}
    if(k==='ending'){[261.6,329.6,392,523.25].forEach((v,i)=>this.tone(v,2.1,.16,'sine',i*.21,.18));}
  }
  pause(){this.scene('quiet');if(this.ctx)void this.ctx.suspend().catch(()=>{});}
}
export const sound=new PressAudio();
