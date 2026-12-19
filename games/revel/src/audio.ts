import type {Player,State} from './engine';

// Three original loops. Brass and drums enter separately as the parade grows.
const songs=[
  [62,65,69,67,65,62,60,57,58,62,65,69,67,65,64,60],
  [65,69,72,74,72,69,65,60,63,67,70,72,70,67,64,60],
  [55,60,62,63,67,70,68,67,65,63,62,58,60,63,62,55],
  [64,67,71,74,76,71,67,64,62,66,69,72,71,69,66,62]
];
export class Orchestra {
  enabled=false;
  private ctx?:AudioContext;
  private bus?:GainNode;
  private next=0;
  private beat=0;
  private last=-1;
  toggle(){
    if(new URLSearchParams(location.search).get('silent')==='1')return;
    if(this.enabled){this.enabled=false;void this.ctx?.suspend().catch(()=>{});return;}
    try{
      this.ctx??=new AudioContext();
      if(!this.bus){
        this.bus=this.ctx.createGain();
        this.bus.gain.value=.42;
        this.bus.connect(this.ctx.destination);
      }
      this.enabled=true;
      void this.ctx.resume().catch(()=>{this.enabled=false;});
    }catch{this.enabled=false;}
  }
  dispose(){
    void this.ctx?.close().catch(()=>{});
    this.ctx=undefined;this.bus=undefined;this.enabled=false;
  }
  private tone(note:number,at:number,duration:number,amp:number,type:OscillatorType='sine',pan=0){
    const c=this.ctx!;
    const synth=c.createOscillator(),gain=c.createGain(),position=c.createStereoPanner();
    synth.type=type;
    const hz=440*2**((note-69)/12);
    synth.frequency.setValueAtTime(hz*(note<40?1.8:1.006),at);
    synth.frequency.exponentialRampToValueAtTime(hz,at+.045);
    position.pan.value=pan;
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(amp,at+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
    synth.connect(gain);gain.connect(position);position.connect(this.bus!);
    synth.start(at);synth.stop(at+duration+.01);
    synth.onended=()=>{synth.disconnect();gain.disconnect();position.disconnect();};
  }
  update(s:State,p:Player,active:boolean){
    const c=this.ctx;
    if(!c||!this.enabled||!this.bus||c.state!=='running')return;
    const t=c.currentTime;
    this.bus.gain.setTargetAtTime(active?.42:0,t,.05);
    if(!active)return;
    const phrase=songs[p.tune];
    if(p.when!==this.last && s.tick-p.when<3){
      this.last=p.when;
      if(p.notice==='lost'||p.notice==='empty')this.tone(45,t,.36,.15,'triangle');
      if(['deal','show','duet','buy','up'].includes(p.notice))
        [69,74,77,81].forEach((k,i)=>this.tone(k,t+i*.07,.45,.16,'triangle'));
      if(p.played===s.tick || p.notice==='join'||p.notice==='steal'){
        const chord=phrase[this.beat%16];
        [0,4,7,12].forEach((k,i)=>this.tone(chord+k,t+i*.06,.49,.11,'triangle',-.6+i*.4));
      }
    }
    if(this.next<t-.1)this.next=t;
    while(this.next<t+.12){
      const at=Math.max(this.next,t),n=this.beat%16,m=phrase[n];
      if(n%2===0)this.tone(n%4===0?36:31,at,.28,.14);
      if(n%2===1)this.tone(93,at,.055,.022,'triangle',.48);
      if(p.crowd>0)this.tone(m-12,at,.3,.095,'triangle',-.4);
      if(p.crowd>22 && n%2===0)this.tone(m+7,at+.04,.29,.06,'triangle',.35);
      if(p.crowd>50 && n%4!==2)this.tone(m+12,at+.08,.25,.04,'sine',.66);
      this.beat++;
      this.next=at+(n%2===0?.285:.22)*(p.boost>s.tick?.75:1);
    }
  }
}
