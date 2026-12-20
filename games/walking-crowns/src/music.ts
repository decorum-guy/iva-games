import { resumeGameAudio } from '@iva-games/session-kit/audio';
import type { Cast } from './folk';
import { HZ, type Family, type Tale, type Valley } from './model';
import { dist } from './geometry';
import { warning } from './procession';

const tau = Math.PI * 2;
const keys = [65, 69, 72];
const scales = [0,2,4,7,9,12,14,16,19,21,24,26];
const plinks = ['crust','ratchet','glass'] as const;
const voices = ['reed','pipe','musicBox'] as const;
const samples = {
  crust: [.127, 48], ratchet: [.144, 52], glass: [.192, 60],
  reed: [.507, 65], pipe: [.616, 69], musicBox: [.68,72],
  coin: [.372, 84], bell: [1.73, 62], latch: [.167, 73],
  wheel: [.243, 47], tear: [.306, 57], air: [.363, 64], choir: [1.19, 62],
  drum: [.35, 44],
};
type Sound = keyof typeof samples;

function* record(ctx: BaseAudioContext, name: Sound) {
  const [duration,note]=samples[name];
  const rate=ctx.sampleRate;
  const buffer=ctx.createBuffer(1,Math.ceil(rate*duration),rate);
  const channel=buffer.getChannelData(0);
  const hz=440*Math.pow(2,(note-69)/12);
  let seed=77131, grain=0, low=0;
  for(let i=0;i<channel.length;i++) {
    if(i>0 && (i&4095)===0)yield;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const t=i/rate, u=t/duration;
    const a=hz*t*tau;
    const noise=seed/2147483648-1;
    const chip=noise-grain;
    grain+=.36*chip;
    low+=.156*(grain-low);
    const exp=(k:number)=>Math.exp(-k*t);
    const s=(n:number,p=0)=>Math.sin(a*n+p);
    const strike=exp(82);
    let wave=0;
    switch(name) {
      case 'crust':
        wave=(.62*s(1.37,.96*exp(33))+.27*s(2.72))*exp(36)+grain*.487*exp(41)+chip*.098*strike;
        break;
      case 'ratchet':
        wave=(.464*s(1.74)+.289*s(3.783)+grain*.411)*exp(41)+
          (t>.042 ? (.38*s(2.11)+grain*.398)*Math.exp(-65*(t-.042)) : 0);
        break;
      case 'glass':
        wave=(.35*s(1.02)+.294*s(2.697)+.143*s(5.81))*exp(27)+grain*.353*strike;
        break;
      case 'reed':
        wave=(.56*s(1,.074*s(2))+.243*s(2.001)+.071*s(3)+.049*s(5))*exp(5)*(1-exp(82));
        break;
      case 'pipe':
        wave=(.51*s(1)+.26*s(1.014)+.095*s(3.001)+.098*low)*exp(4.5)*(1-exp(56));
        break;
      case 'musicBox':
        wave=(.502*s(1)+.203*s(2.006)+.113*s(4.073)*exp(8)+.089*s(8.012)*exp(48))*exp(6.7);
        break;
      case 'coin':
        wave=(.353*s(1.004)+.201*s(2.14)+.136*s(2.797))*exp(14)+chip*.15*strike;
        break;
      case 'bell':
        wave=(.364*s(.5)*exp(3.2)+.443*s(1.003)*exp(2.42)+.182*s(1.196)*exp(4)+
         .221*s(1.504)*exp(3.7)+.143*s(2.05)*exp(5.21)+.046*s(3.382)*exp(9));
        break;
      case 'latch':
        wave=(.307*s(1.815)+.282*s(3.805)+.18*s(1.024)+.179*chip)*exp(36);
        break;
      case 'wheel':
        wave=(.439*s(.8,2.4*exp(21))+.26*s(1.36)+.24*grain)*exp(17)+.235*chip*strike;
        break;
      case 'tear':
        wave=(.331*chip+.491*grain)*(.41+.59*Math.pow(Math.sin(47*tau*t-243*t*t),4))*exp(10)
          +.231*s(1,-a*u*.48)*exp(11);
        break;
      case 'air':
        wave=(1.34*low+.246*(grain-low)+.111*s(1,.35*Math.sin(32*t)))*Math.sin(Math.PI*u)**2;
        break;
      case 'choir':
        wave=(.31*s(1,.093*Math.sin(31*t))+.245*s(1.015)+.186*s(.995)+.1*s(2)+.074*s(3.019))*
          (1-exp(13))*exp(2.65);
        break;
      case 'drum':
        wave=(.772*s(.708,3.717*exp(37))+.213*grain)*exp(14);
    }
    channel[i]=Math.tanh(wave*1.036)*Math.min(1,t*666)*Math.min(1,(1-u)*30);
  }
  return buffer;
}

type Bank = Map<Sound,AudioBuffer>;
function* fill(ctx:BaseAudioContext,bank:Bank) {
  for(const name of Object.keys(samples) as Sound[])bank.set(name,yield* record(ctx,name));
}

// Synthesising the whole instrument in the first keydown delayed that frame
// for ~0.2 s. Make a few ms of samples at a time alongside the scene load.
// AudioBuffers may be reused by the next match even after closing the context.
let prepared:Bank|undefined;
function warm(ctx:BaseAudioContext) {
  if(prepared)return prepared;
  const bank=prepared=new Map<Sound,AudioBuffer>();
  const work=fill(ctx,bank);
  function slice(){
    const end=performance.now()+3;
    do { if(work.next().done)return; } while(performance.now()<end);
    window.setTimeout(slice,0);
  }
  slice();
  return bank;
}

export class Organ {
  private bank:Bank;
  private ctx:BaseAudioContext;
  private room:DelayNode;
  private output:GainNode;
  private reverb:GainNode;
  constructor(ctx:BaseAudioContext,bank?:Bank){
    this.ctx=ctx;
    const compressor=ctx.createDynamicsCompressor();
    compressor.threshold.value=-17;
    compressor.knee.value=11;
    compressor.ratio.value=3.1;
    compressor.attack.value=.008;
    compressor.release.value=.195;
    this.room=ctx.createDelay(.3);
    this.room.delayTime.value=.143;
    this.reverb=ctx.createGain();
    this.reverb.gain.value=.124;
    this.room.connect(this.reverb);
    this.reverb.connect(this.room);
    this.output=ctx.createGain();
    this.output.gain.value=.613;
    this.reverb.connect(this.output);
    this.output.connect(compressor).connect(ctx.destination);
    this.bank=bank??new Map<Sound,AudioBuffer>();
    // Offline renders need the full instrument before scheduling any notes.
    if(!bank){
      const work=fill(ctx,this.bank);
      while(!work.next().done)continue;
    }
  }

  level(on:boolean){
    this.output.gain.setTargetAtTime(on ? .613:0,this.ctx.currentTime,.017);
  }
  play(name:Sound, note:number, gain:number, time:number, x=0) {
    const buffer=this.bank.get(name);
    if(!buffer)return;
    const source=this.ctx.createBufferSource(), level=this.ctx.createGain();
    const pan=this.ctx.createStereoPanner();
    pan.pan.value=Math.min(.91,Math.max(-.91,x));
    source.buffer=buffer;
    source.playbackRate.value=Math.pow(2,(note-samples[name][1])/12);
    level.gain.value=gain;
    source.connect(level).connect(pan).connect(this.output);
    if(!['crust','ratchet','glass','wheel','drum'].includes(name))pan.connect(this.room);
    source.start(time);
  }
  step(family:Family,at:number,left:boolean,deck:boolean,volume:number,x:number) {
    this.play(plinks[family],[48,52,60][family]+Number(left)*2,volume*(deck ? .274:.184),at,x);
    if(deck)this.play('wheel',left?50:46,volume*.126,at+.013,x);
  }
  alarm(at:number,x:number) {
    this.play('ratchet',62,.292,at,x);
    this.play('reed',74,.284,at,x);
    this.play('reed',71,.33,at+.112,x);
  }
  cue(e:Tale,seat:number,at:number,x=0,gain=1) {
    const note=(name:Sound,key:number,v:number,t=0)=>this.play(name,key,gain*v,at+t,x);
    switch(e.kind) {
      case 'take': {
        const f=e.house.family;
        note('latch',63,.226);
        note(voices[f],keys[f],.459);
        note(voices[f],keys[f]+7,.31,.095);
        break;
      }
      case 'flip':
        note('air',68,.556);
        [65,69,72,77].forEach((n,j)=>note('musicBox',n,.259,j*.081));
        note('latch',81,.396,.342);
        note('wheel',54,.174,.35);
        break;
      case 'cut': {
        const hurt=e.opponent===seat;
        note('tear',57,.583);
        note('latch',76,.417,.027);
        note(voices[e.house.family],hurt?69:65,.46,.115);
        note(voices[e.house.family],hurt?60:77,.49,.263);
        note('latch',83,.218,.314);
        break;
      }
      case 'deliver': {
        note('drum',45,.396);
        for(let i=0;i<e.value;i++)note('coin',74+scales[i]-(i>5?12:0),.288, .05+.085*i);
        const set=e.value>e.sold.length;
        if(set) {
          note('bell',65,.226,.025);
          for(let i=0;i<3;i++)note(voices[i],keys[i],.406,.46+i*.018);
          note('choir',65,.237,.437);
          note('choir',60,.205,.474);
        } else note(voices[e.sold[0].family],65,.211,.326);
        if(e.span>=0) {
          for(let i=0;i<12;i++)note('wheel',41+(i%3)*2,.196,.276+i*.226);
          note('air',57,.174,2.31);
        }
        break;
      }
      case 'open':
        note('wheel',37,.562);
        note('latch',74,.347,.024);
        note('bell',72,.277,.047);
        break;
      case 'cross':
        note('crust',43,.183);
        break;
      case 'last':
        note('bell',60,.426);note('bell',60,.372,.38);
        break;
      case 'bell': case 'turnWind': case 'market': case 'neutral':
        note('bell',69,.358);
        note('pipe',76,.284,.293);
        break;
      case 'change': case 'finish':
        [60,65,69,72,77].forEach((n,i)=>note(i%2?'reed':'pipe',n,.342,i*.175));
        note('choir',65,.313,.668);
        note('bell',65,.291,.71);
        break;
    }
  }
  phrase(at:number,round:number,sets:number,index:number) {
    const waltz=[
      [0,2,4,3,2,1],[2,4,5,4,2,3],[2,1,0,-1,1,2],[3,4,2,1,0,-1],
      [3,0,1,2,5,3],[2,5,4,3,4,2],[4,2,1,-1,0,1],[3,2,4,1,0,-1]
    ];
    const transpose=[0,5,2,-3,7][round-1];
    const notes=waltz[(sets+index)%waltz.length];
    const tick=.293;
    notes.forEach((v,j)=>{
      if(v<0)return;
      const time=at+tick*j;
      const pitch=60+transpose+scales[v];
      this.play('pipe',pitch,.086,time,-.29);
      if(sets>0&&j%3===0)this.play('reed',pitch-12,.075,time,.153);
      if(sets>2&&j%2===1)this.play('musicBox',pitch+12,.049,time,.28);
      if(round===5&&j%3===0)this.play('drum',44,.076,time);
    });
  }
}

export class StreetMusic {
  private ctx?:AudioContext;
  private organ?:Organ;
  private lastTick = -1;
  private serial = -1;
  private alarmAt = 0;
  private beat = -1;
  private steps = new Map<number,number>();
  private lastShoe = -1;
  private suppressed = false;
  enabled=true;
  prime(){
    if(this.ctx || !this.enabled || !window.AudioContext)return;
    try {
      this.ctx=new AudioContext({latencyHint:'interactive'});
      this.organ=new Organ(this.ctx,warm(this.ctx));
    } catch { this.enabled=false; }
  }
  unlock(){
    if(!this.enabled || this.suppressed)return;
    this.prime();
    if(this.ctx)void resumeGameAudio(this.ctx).catch(()=>{});
  }
  mute(disabled:boolean){
    this.enabled=!disabled;
    if(!disabled)this.unlock();
    this.organ?.level(!disabled&&!this.suppressed);
  }
  suspend(value:boolean){
    this.suppressed=value;
    this.organ?.level(this.enabled&&!value);
    if(value&&this.ctx?.state==='running')void this.ctx.suspend().catch(()=>{});
    if(!value)this.unlock();
  }
  reset() {
    this.steps.clear();
    this.lastTick=this.serial=this.beat=this.lastShoe=-1;
    this.alarmAt=0;
  }
  update(w:Valley,seat:number,cast:Cast) {
    const ctx=this.ctx, organ=this.organ;
    if(!ctx||!organ||!this.enabled||this.suppressed||ctx.state!=='running') {
      this.serial=w.serial;
      return;
    }
    const now=ctx.currentTime;
    if(w.tick<this.lastTick||w.serial<this.serial||w.tick-this.lastTick>HZ*2)this.reset();
    if(this.lastTick<0)this.serial=w.serial;
    this.lastTick=w.tick;
    const s=w.streets[seat], me=s.row[0];
    for(const e of w.events) {
      if(e.serial<=this.serial||w.tick-e.tick>HZ/2)continue;
      if(e.seat===seat||e.seat<0||e.kind==='cut'&&e.opponent===seat)organ.cue(e,seat,now);
      else {
        const h=w.streets[e.seat]?.row[0];
        if(!h)continue;
        const d=dist(h,me);
        if(d>11&&e.kind!=='open')continue;
        organ.cue(e,seat,now,(h.x-me.x)*.11,Math.max(.126,.435-d*.031));
      }
    }
    this.serial=w.serial;
    if(w.phase!=='run')return;
    if(w.tick>=this.alarmAt) {
      const other=warning(w,seat,5.7);
      if(other>=0) {
        organ.alarm(now,(w.streets[other].row[0].x-me.x)*.17);
        this.alarmAt=w.tick+HZ*1.52;
      }
    }
    for (let i=0;i<s.row.length;i++){
      const h=s.row[i];
      const g=cast.rigs.get(h.id)?.stride;
      if(!g)continue;
      const count=this.steps.get(h.id);
      if(count!==undefined&&count<g.step&&g.weight>.36&&(i===0||w.tick-this.lastShoe>4)){
        const deck=Math.abs(h.z)<2.86||Math.abs(h.z-18)<2.86;
        organ.step(h.family,now,(g.step&1)===1,deck,i===0 ? .73:.332,(h.x-me.x)/12);
        this.lastShoe=w.tick;
      }
      this.steps.set(h.id,g.step);
    }
    if(this.steps.size>30)this.steps.clear();
    const beat=Math.floor(w.tick/(HZ*7.04));
    if(beat!==this.beat){
      this.beat=beat;
      organ.phrase(now+.018,w.round,s.sets,beat);
    }
  }
  dispose(){
    void this.ctx?.close().catch(()=>{});
    this.ctx=undefined;
    this.organ=undefined;
  }
}
