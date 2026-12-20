import { resumeGameAudio } from '@iva-games/session-kit/audio';
import type { Signal } from './core/river';
import { random } from './geometry';

// Pentatonic score. Lantern harmonics share a resonant space with the harp,
// while filtered noise follows the turn speed of the hull.
export class RiverSound {
  private ctx?: AudioContext;
  private volume?: GainNode;
  private send?: ConvolverNode;
  private water?: GainNode;
  private ready=false;
  private beat=0;
  private active=false;
  private timer=0;
  private launch() {
    if (this.ctx || !window.AudioContext) return;
    const c=this.ctx=new AudioContext();
    const out=this.volume=c.createGain();
    out.gain.value=0;
    out.connect(c.destination);
    const rand=random(377);
    const wind=c.createBuffer(2,Math.round(c.sampleRate*3),c.sampleRate);
    const room=c.createBuffer(2,Math.round(c.sampleRate*3.3),c.sampleRate);
    for(let i=0;i<2;i++){
      const waves=wind.getChannelData(i),impulse=room.getChannelData(i);
      for(let j=0;j<waves.length;j++) waves[j]=rand()-.5;
      for(let j=0;j<impulse.length;j++) impulse[j]=(rand()*2-1)*Math.pow(1-j/impulse.length,3);
    }
    const reverb=this.send=c.createConvolver();
    reverb.buffer=room;
    const wet=c.createGain();
    wet.gain.value=.46;
    reverb.connect(wet).connect(out);
    const stream=c.createBufferSource();
    stream.buffer=wind;
    stream.loop=true;
    const filter=c.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.value=590;
    filter.Q.value=.49;
    this.water=c.createGain();
    this.water.gain.value=.083;
    stream.connect(filter).connect(this.water).connect(out);
    stream.start();
    this.ready=true;
  }
  private ring(note:number,gain:number,length:number,wait=0,attack=.012){
    const c=this.ctx;
    if(!this.active||!c||!this.volume||!this.send) return;
    const at=c.currentTime+wait;
    const node=c.createOscillator(), envelope=c.createGain();
    node.frequency.value=220*Math.pow(2,note/12);
    envelope.gain.setValueAtTime(0,at);
    envelope.gain.linearRampToValueAtTime(gain,at+attack);
    envelope.gain.exponentialRampToValueAtTime(.0001,at+length);
    node.connect(envelope);
    envelope.connect(this.volume);
    envelope.connect(this.send);
    node.start(at);
    node.stop(at+length+.02);
  }
  private score=()=>{
    if(!this.active) return;
    const i=this.beat++;
    const tonic=[0,-5,-9,-7][Math.floor(i/8)%4];
    if(i%8===0){
      this.ring(tonic-12,.088,7,0,1.3);
      this.ring(tonic,.06,6.8,.26,1);
      this.ring(tonic+7,.043,6.3,.52,1);
    }
    const notes=[7,12,16,19,21,19,16,12,7,9,12,16,14,12,9,4];
    if(i%4!==3) this.ring(notes[i%16],.031,2.4,.015,.064);
    this.timer=window.setTimeout(this.score,730);
  };
  set(enable:boolean) {
    if(enable && !this.ready) {
      try { this.launch(); } catch { return; }
    }
    if(!this.ctx||!this.volume) return;
    if(enable) void resumeGameAudio(this.ctx).catch(()=>undefined);
    this.volume.gain.setTargetAtTime(enable?.73:0,this.ctx.currentTime,.042);
    if(this.active===enable) return;
    this.active=enable;
    window.clearTimeout(this.timer);
    if(enable) this.score();
  }
  turn(v:number){
    if(this.active&&this.water&&this.ctx) this.water.gain.setTargetAtTime(.077+Math.abs(v)*.008,this.ctx.currentTime,.2);
  }
  cue(s:Signal,chain:number) {
    if(s==='miss') return;
    if(s==='fire'){
      const note=[12,16,19,21,24,26,28,31][(chain-1)%8];
      this.ring(note,.128,2.6);
      this.ring(note+12.046,.044,1.84);
      this.ring(note+19.36,.018,.5);
    } else if(s==='rock'||s==='short'){
      this.ring(-12,.134,1.6);
      this.ring(-5,.093,1.43,.08);
      this.ring(-14,.094,2,.21);
    } else {
      [0,7,12,16,19,24,28,31].forEach((n,i)=>this.ring(n,.084,4,i*.13));
    }
  }
  close(){
    window.clearTimeout(this.timer);
    void this.ctx?.close().catch(()=>undefined);
  }
}
