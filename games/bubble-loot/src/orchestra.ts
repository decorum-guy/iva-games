import { resumeGameAudio } from '@iva-games/session-kit/audio';
import { clamp, HZ } from './contact';
import { big, dice, type Scene } from './resort';
import { cargoOf, duration, type Cue, type World } from './voyage';

const freq=(key:number)=>440*Math.pow(2,(key-69)/12);
const phrases=[
  [7,-1,9,12,9,7, 4,-1,2,0,-1,-1, 2,4,5,9,-1,5, 4,-1,2,7,-1,-1],
  [4,7,12,11,9,-1, 7,-1,-1,4,5,7, 9,-1,7,4,-1,2, 0,-1,-1,-1,-1,-1],
  [12,11,9,7,-1,4, 5,-1,9,7,-1,5, 4,-1,2,0,2,4, 2,0,-1,-1,-1,-1],
  [0,-1,4,7,9,7, 12,-1,9,7,-1,-1, 5,4,2,4,7,5, 2,-1,-1,7,-1,-1],
];
const bass=[0,5,2,7,9,5,7,0];
const keys=[58,62,60,65,57,63];
const pulse=[.233,.212,.244,.195,.214,.229];
const { min, abs }=Math;

/** The live and offline scores use the same oscillators, hand-shaped harmonic
 * spectra, filtered pressure noise and short, stereo impulse response. */
export class Orchestra {
  private ctx:BaseAudioContext;
  private out:GainNode;
  private board:GainNode;
  private waves:PeriodicWave[];
  private sea?:AudioBufferSourceNode;
  private floor:BiquadFilterNode;
  private low:GainNode;
  private noise:AudioBuffer;
  private pendingAt=0;
  private pulse=0;
  private passage='';
  private serial=-1;
  private tick=-1;
  private lastBump=-10;
  private lastNote=-10;
  private lastFish=-10;
  private taut=-1;
  private wedged=false;
  private chime=0;

  constructor(ctx:BaseAudioContext, silent=false) {
    this.ctx=ctx;
    this.board=ctx.createGain();
    this.board.gain.value=.78;
    this.out=ctx.createGain();
    if(silent)this.out.gain.value=0;
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-16;limiter.knee.value=9;limiter.ratio.value=5;
    limiter.attack.value=.003;limiter.release.value=.14;
    this.board.connect(limiter);
    limiter.connect(this.out).connect(ctx.destination);
    const convolver=ctx.createConvolver();
    const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.71),ctx.sampleRate);
    for(let i=0;i<2;i++){
      const channel=ir.getChannelData(i);
      for(let j=0;j<ir.length;j++) {
        const t=j/ir.length;
        channel[j]=t>.017?(dice(312+i,j)*2-1)*(1-t)**3:0;
      }
    }
    convolver.buffer=ir;
    const wet=ctx.createGain(); wet.gain.value=.23;
    this.board.connect(convolver).connect(wet).connect(limiter);
    const bank=[
      [1,.38,.16,.039,.08,.008,.01], // the little hammered strings
      [1,.13,.048,.8/30,.007],       // soft plucked hull
      [1,.24,.051,.018,.009,.006],    // clarinet shell
      [1,.065,.28,.02,.074,.022],     // pressure valve
      [1,0,.026],                     // bubble
    ];
    this.waves=bank.map(spec=>ctx.createPeriodicWave(new Float32Array(spec.length+1),new Float32Array([0,...spec])));
    this.noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*2.7),ctx.sampleRate);
    const channel=this.noise.getChannelData(0);
    for(let i=0;i<channel.length;i++)channel[i]=dice(55966,i)*2-1;
    const sea=ctx.createBufferSource();
    sea.buffer=this.noise;sea.loop=true;
    this.floor=ctx.createBiquadFilter();this.floor.frequency.value=280;this.floor.Q.value=1.6;
    this.low=ctx.createGain();this.low.gain.value=.102;
    sea.connect(this.floor).connect(this.low).connect(this.board);
    this.sea=sea;
    if(!silent)this.start();
  }

  start() {
    this.sea?.start();
    this.sea=undefined;
  }

  level(value:number) {
    const p=this.out.gain,now=this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value,now);p.linearRampToValueAtTime(value,now+.03);
  }
  private env(t:number,volume:number,duration:number,attack:number,pan:number) {
    const envelope=this.ctx.createGain(),p=envelope.gain;
    p.setValueAtTime(.00003,t);
    p.linearRampToValueAtTime(volume,t+attack);
    p.exponentialRampToValueAtTime(.00008,t+duration);
    p.linearRampToValueAtTime(0,t+duration+.01);
    if(abs(pan)>.04) {
      const field=this.ctx.createStereoPanner();
      field.pan.value=clamp(pan,-1,1);
      envelope.connect(field).connect(this.board);
    } else envelope.connect(this.board);
    return envelope;
  }
  private tone(t:number,hz:number,volume:number,len:number,voice=0,pan=0,to=hz,attack=.007) {
    const o=this.ctx.createOscillator();
    o.setPeriodicWave(this.waves[voice]);
    o.frequency.setValueAtTime(hz,t);
    if(to!==hz)o.frequency.exponentialRampToValueAtTime(to,t+len*.85);
    o.connect(this.env(t,volume,len,attack,pan));
    o.start(t); o.stop(t+len+.02);
  }
  private spray(t:number,from:number,to:number,gain:number,time:number,pan=0,attack=.012) {
    const n=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter();
    n.buffer=this.noise;f.type='bandpass';f.Q.value=1.21;
    f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+time);
    n.connect(f).connect(this.env(t,gain,time,attack,pan));
    n.start(t,Math.abs((t*.71)%1.3));n.stop(t+time+.015);
  }
  private bubble(t:number,f:number,gain:number,pan:number) {
    this.tone(t,f,gain,.147,4,pan,f*2.49,.018);
    this.tone(t+.006,f*2.7,gain*.16,.079,4,pan,f*4.15);
  }
  private piano(time:number,key:number,gain:number,pan:number) {
    const hz=freq(key);
    this.tone(time,hz,gain*.83,1.48,0,pan,hz*.998,.004);
    this.tone(time+.004,hz*1.003,gain*.32,1.98,1,pan+.04);
    this.tone(time+.003,hz*2.002,gain*.42,1.09,0,pan-.04);
    // The short, sharper attack of the struck strings fades before the felt.
    for(const [k,partial] of [3.007,4.027,6.065,8.127].entries()){
      this.tone(time,hz*partial,gain*(.251-k*.056),.483-.079*k,4,pan,hz*partial*.999,.003);
    }
    this.spray(time,3935,850,gain*.27,.057,pan,.004);
  }
  private cash(t:number,heavy:boolean,pan:number) {
    this.spray(t,3680,580,.27,.15,pan);
    this.tone(t,313,.17,.138,3,pan,103);
    const start=heavy?74:69;
    for(const [i,n] of (heavy?[0,4,7,12]:[0,7]).entries()) {
      const a=t+.042+i*(heavy?.076:.11),f=freq(start+n);
      this.tone(a,f,.173,.72,1,pan);
      this.tone(a,f*2.012,.045,.58,4,pan);
      this.tone(a,f*3.941,.013,.21,4,pan);
    }
  }

  tension(t:number,pan:number,load:number,jam=false) {
    // Two bands of stretched rubber. A rubbing pitch bends down in a jam.
    const root=183+load*102;
    const pull=jam?.73:1.43;
    for(let j=0;j<3;j++){
      const pitch=root*(1+j*.069);
      this.tone(t+j*.043,pitch,(.039+.014*load)*(1-j*.21),.35,3,pan,pitch*pull,.067);
      this.spray(t+.035+j*.044,838+j*113,305,.057,.175,pan,.028);
    }
    this.tone(t+.137,132,.072,.16,1,pan,78);
  }

  cue(e:Cue,me:number,x:number,t:number) {
    const pan=clamp((e.x-x)*.18,-.82,.82);
    const mine=me===e.seat;
    const scale=mine?1:1/(1+abs(e.x-x)*.093);
    switch(e.type) {
      case 'hook': {
        if(!mine&&t-this.lastFish<.1)break;
        this.lastFish=t;
        const pitch=[1,1.26,.842,1.49][e.seat]??1;
        this.tone(t,1020,.131*scale,.092,0,pan,632);
        this.spray(t+.038,740,290,.266*scale,.475,pan,.144);
        this.tone(t+.037,146*pitch,.122*scale,.5,3,pan,438*pitch,.15);
        this.bubble(t+.088,385*pitch,.106*scale,pan);
        this.bubble(t+.255,467*pitch,.089*scale,pan);
        this.tone(t+.433,346*pitch,.101*scale,.17,3,pan,188*pitch);
        break;
      }
      case 'release':
        this.tone(t,554,.149*scale,.275,3,pan,111);
        this.spray(t,2339,416,.21*scale,.29,pan);
        this.bubble(t+.135,246,.092*scale,pan);
        break;
      case 'stroke':
        this.spray(t,181,796,.43*scale,.53,pan,.05);
        this.tone(t,161,.15*scale,.24,1,pan,58);
        this.bubble(t+.097,258,.072*scale,pan);
        this.bubble(t+.144,364,.053*scale,-pan);
        break;
      case 'bump':
        if(t-this.lastBump<.112)break;
        this.lastBump=t;
        this.tone(t,141,scale*min(.24,e.size*.115),.296,1,pan,69);
        this.tone(t,434,.06*scale,.16,3,pan,267);
        this.spray(t,1243,338,.169*scale,.259,pan);
        break;
      case 'note': {
        if(t-this.lastNote<.13)break;
        this.lastNote=t;
        const key=[55,57,59,60,62,64,65,67,69,71,72,74,76][clamp(Math.round((1-e.size)*12),0,12)];
        this.piano(t,key,scale*.21,pan);
        this.piano(t+.096,key+7,scale*.123,pan);
        this.piano(t+.174,key+12,scale*.087,pan);
        break;
      }
      case 'open':
      case 'shift':
        this.spray(t,124,1117,.58,1.18,pan,.16);
        this.tone(t,76,.227,.96,2,pan,190,.133);
        for(let i=0;i<9;i++)this.bubble(t+i*.073,218+i*41,.092,pan+Math.sin(i)*.27);
        break;
      case 'warning':
        this.tone(t,176,.129,1.09,2,-.18,196,.141);
        this.tone(t+.3,261,.112,.919,2,.18,294,.078);
        this.spray(t+.2,261,608,.31,.79,0,.148);
        break;
      case 'catch':this.cash(t,e.size>=7,pan*.45); break;
      case 'rescue':this.piano(t,67,.123,pan);this.piano(t+.1,72,.108,pan);break;
      case 'ping':
      case 'reply': {
        const sign=e.type==='reply'?-1:1;
        this.tone(t,692,.13,.38,4,pan);
        this.tone(t+.123,692*Math.pow(1.33,sign),.112,.41,4,pan);
        break;
      }
      case 'miss':
      case 'busy':
        if(mine)this.tone(t,329,.118,.217,1,0,162);
        break;
      case 'reset':
      case 'refill':
        if(scale>.57)this.bubble(t,262,.054*scale,pan);
        break;
    }
  }

  /** A six-eight shuffle. Leave gaps for the crew, key strikes and bubbles. */
  phrase(leg:number,seed:number,t:number,n:number,tide:boolean,hooked:boolean) {
    const beat=n%6, bar=Math.floor(n/6), section=Math.floor(bar/4);
    const root=keys[leg], bottom=root+bass[bar%8];
    const variant=Math.floor(dice(seed+leg,section+51)*phrases.length);
    const skip=section%4===2||section%7===4;
    const pluck=tide?1:hooked?.75:.62;
    if(beat===0){
      this.tone(t,freq(bottom-24),.135*pluck,1.11,1,-.17, freq(bottom-24)*.997,.035);
      if(!skip)this.tone(t+.017,freq(bottom-12),.048,.69,2,-.17);
    }
    if(beat===3&&(!skip||tide))this.tone(t,freq(bottom-17),.068*pluck,.66,1,.086);
    if((beat===2||beat===5)&&(!skip||tide)) {
      this.spray(t,2390,tide?961:1542,(tide?.067:.027)*pluck*(.6+.58*dice(seed,n+3)),.19,.47);
      if(hooked||tide)this.tone(t,freq(bottom-5),.041,.303,3,-.25);
    }
    const a=phrases[variant][n%24];
    if(a>=0&&!skip&&(tide||section%3!==1||beat%3===0)) {
      const pitch=freq(root+a+(leg===3?12:0));
      const weight=.064*pluck*(beat===0?1.18:1);
      this.tone(t,pitch,weight,.797,leg%3,.29,pitch*.997,.023);
      this.tone(t+.013,pitch*2.012,weight*.144,.397,4,-.23);
    }
    if(tide&&beat%3===0)this.tone(t,262,.059,.3,1,.12,121);
    if(beat===0 && bar%2===0 && section%4!==1){
      // Wide, slowly breathing overtones behind the close, dry xylophone.
      const pitch=freq(bottom-5);
      const swell=hooked?.018:.027;
      this.tone(t,pitch,swell,2.38,4,-.54,pitch*.991,.33);
      this.tone(t+.13,pitch*1.5,swell*.75,2.01,4,.58,pitch*1.508,.44);
    }
    if(n%7===5&&dice(seed,n)>.46)this.bubble(t+.022,276+dice(seed+87,n)*208,.032,.5-dice(seed,n));
  }

  draw(w:World,me:number,layout?:Scene) {
    const ctx=this.ctx,now=ctx.currentTime;
    const d=w.crew[me];
    const tide=!w.lesson&&w.phase==='dive'&&duration(w)-w.elapsed<=25*HZ;
    const key=[w.leg,w.phase,w.seed,w.lesson].join('/');
    // Fresh snapshots or pausing can retract up to six predicted ticks.
    // Replaying the same receipt must not ring the bell a second time.
    const rewind=this.tick>w.tick+12||this.serial>w.serial;
    if(this.passage!==key || rewind) {
      this.pendingAt=now+.06; this.pulse=0; this.passage=key;
      if(rewind)this.serial=-1;
      if(w.phase==='result'){
        const won=w.bank>=w.goal;
        for(const [i,n] of (won?[0,4,7,9,12,19]:[7,4,2,0,-5,0]).entries()) {
          this.piano(now+.21+i*.173,60+n,.17,0);
        }
      }
    }
    if(w.serial!==this.serial){
      for(const e of w.cues) {
        if(e.serial>this.serial&&w.tick-e.tick<.34*HZ)this.cue(e,me,d.x,now+.004);
      }
      this.serial=w.serial;
    }
    this.tick=w.tick;
    const held=d.hook&&cargoOf(w,d.hook.id);
    if(held&&w.tick-d.since>=27) {
      const pan=clamp((held.x-d.x)*.18,-.67,.67);
      const jam=w.lesson?w.training===5:big(held.kind)&&abs(held.vy)<.094 && w.tick-d.since>62 &&
        w.crew.some(p=>p.seat!==me&&p.hook?.id===held.id&&w.tick-p.since>38);
      if(this.taut!==d.since||(!this.wedged&&jam)){
        if(this.taut===d.since||w.tick-d.since<47){
          this.tension(now+.007,pan,big(held.kind)?.81+min(.19,abs(held.w)*.33):.2,jam);
        }
        this.wedged=jam;
        this.taut=d.since;
      }
    }else{
      this.taut=-1;this.wedged=false;
    }
    const warning=Math.ceil(layout?.warning??0);
    if(w.phase==='dive'&&warning>0&&warning<=3&&this.chime!==warning){
      const pitch=freq(64+(3-warning)*3);
      this.tone(now+.028,pitch,.121,.61,1);
      this.tone(now+.069,pitch*2.013,.044,.39,4);
    }
    this.chime=warning;
    const depth=clamp((8.5-d.y)*.055,0,1);
    this.floor.frequency.setTargetAtTime(413-depth*243,now,.28);
    this.low.gain.setTargetAtTime(.081+depth*.073+(w.open?.013:0),now,.28);
    if(w.phase==='result')return;
    if(this.pendingAt<now-.2)this.pendingAt=now+.03;
    const step=pulse[w.leg]*(tide?.762:1);
    while(this.pendingAt<now+.17) {
      this.phrase(w.leg,w.seed,this.pendingAt,this.pulse++,tide,Boolean(d.hook));
      this.pendingAt+=step;
    }
  }
}

export class Sound {
  private context?:AudioContext;
  private score?:Orchestra;
  private active=true;
  muted=false;
  constructor(muted:boolean) { this.muted=muted; }
  private primed=false;
  private unavailable=false;
  // Waking a cold output device and baking the reverb can consume several
  // frames. Do that while the set loads. Keep it silent until a real gesture.
  prepare(){
    if(this.context||this.muted||this.unavailable||typeof AudioContext==='undefined')return;
    try{
      this.context=new AudioContext({latencyHint:'interactive'});
      if(this.context.state==='running')void this.context.suspend().catch(()=>{});
      this.score=new Orchestra(this.context,true);
    }catch{
      // A refused audio device must never swallow the player's input.
      this.unavailable=true;
      this.close();
    }
  }
  unlock() {
    if(this.muted || !this.active)return;
    this.prepare();
    const ctx=this.context;
    if(!ctx)return;
    if(!this.primed||ctx.state!=='running')void resumeGameAudio(ctx).catch(()=>{});
    if(!this.primed){this.score?.start();this.primed=true;this.level();}
  }
  private level(){
    this.score?.level(!this.active||this.muted||!this.primed?0:1);
  }
  toggle() {
    this.muted=!this.muted;
    this.unlock();this.level();
    return this.muted;
  }
  focus(active:boolean) {
    this.active=active;
    this.level();
    if(active&&this.primed)this.unlock();
  }
  draw(w:World,me:number,layout?:Scene) {
    if(this.primed&&this.active&&!this.muted&&this.context?.state==='running')this.score?.draw(w,me,layout);
  }
  close() {
    if(this.context&&this.context.state!=='closed')void this.context.close().catch(()=>{});
    this.context=undefined;this.score=undefined;this.primed=false;
  }
}
