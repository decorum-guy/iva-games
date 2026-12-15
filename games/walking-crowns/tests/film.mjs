import assert from 'node:assert/strict';
import { story, souvenir } from '../src/story.ts';
import { gateFrame, lastFrame, Recorder, projectFilm, runningTime } from '../src/film.ts';
import { clash, field, line, north, south, east } from './scenes.ts';
import { routesFrom } from '../src/valley.ts';
import { direction } from '../src/procession.ts';
import { step } from '../src/rules.ts';
import { price } from '../src/model.ts';
import { snapshot } from '../src/wire.ts';
import { bridgeStory, builder, guest, spectators, LENGTH } from './bridge.ts';

for(const crowd of [false,true])for(const field of [false,true]){
  const w=bridgeStory(false,crowd),archive=new Recorder(),frames=new Map();
  for(let t=0;t<LENGTH;t++) {
    step(w,[builder(t),guest(t,field?'field':'cut'),...(crowd?spectators(t):[])]);
    archive.frame(w,i=>crowd&&(i===1||i===0&&w.tick<=303));
    frames.set(w.tick,structuredClone(w.streets));
  }
  const m=w.bridges[0].story;
  assert.equal(m.kind,'save');
  assert.equal(m.tick,303);
  if(!field)assert.equal(m.caught.id,crowd?27:19);
  else assert.equal(m.caught,undefined);
  assert.equal(m.paid,field?3:6);
  assert(w.episode);
  const c=w.episode;
  assert.equal(c.span,0);
  assert.equal(!!c.encounter.relief,crowd);
  assert.equal(!!c.encounter.opponentRelief,crowd);
  assert.equal(!!w.bridges[0].authors[0].relief,crowd);
  const visitors=w.streets.map((_,i)=>({name:'Guest '+i,bot:false}));
  const shot=snapshot(w,0,visitors);
  const author=story(shot,w.bridges[0],'en');
  assert.equal(author.authors,crowd?'Bot cover · You':'You');
  assert.equal(author.line.includes('Bot cover'),crowd);
  assert.equal(souvenir(shot,'ru').includes('Бот на замене'),crowd);
  assert.equal(c.encounter.paid,field?3:6);
  assert(runningTime(c)>=3.4);
  // Only the result can carry the film. Never publish inputs or AI memory.
  assert(!('episode' in snapshot(w,0,[]).valley));
  const result=snapshot({...w,phase:'result'},0,[]).valley;
  assert(result.episode);
  assert(!/"(?:rng|seed|bag|sessionId|serialHouse|pending|inputs|playerId|participants|pilots|email)":/.test(JSON.stringify(result)));
  assert(JSON.stringify(result).length<250000);
  for(const key of c.frames) {
    const {w:shot}=projectFilm(result,c,(key.tick-c.frames[0].tick)/30);
    assert.equal(shot.tick,key.tick);
    const rows=frames.get(key.tick);
    for(const [i,s] of shot.streets.entries()) {
      const expected=rows[i];
      assert.deepEqual(s.row.map(h=>h.id),expected.row.map(h=>h.id));
      assert.equal(s.safeUntil,expected.safeUntil);
      assert.equal(price(s.row),price(expected.row));
      assert.equal(s.score,expected.score);
      for(const [j,h] of s.row.entries()){
        const p=expected.row[j];
        assert(Math.abs(p.x-h.x)<=.00501&&Math.abs(p.z-h.z)<=.00501);
      }
    }
  }
  console.log('Bridge film',w.streets.length,field?'free':'intercept',c.frames.length,'frames',JSON.stringify(result).length,'bytes');
}

// In an actual four-seat game a bakery reached the gate 135 ticks after
// the saving turn. A 102-tick cutaway missed the payoff. Keep the receipt
// only if it actually includes that stolen house.
function delayedReturn(wait, restart=0, bell=0) {
  let w=bridgeStory(false,false),recorder=new Recorder();
  if(bell)w.until=bell;
  for(let t=0;t<LENGTH+wait+64;t++){
    if(w.tick===restart) {
      w=JSON.parse(JSON.stringify(w));
      recorder=new Recorder();
    }
    const command=t>=191&&t<191+wait?undefined:guest(t,'cut');
    step(w,[builder(t),command]);
    recorder.frame(w);
  }
  return w;
}
{
  const w=delayedReturn(89),clip=w.episode;
  const receipt=clip.encounter.paidAt;
  assert.equal(clip.encounter.caught.id,19);
  assert.equal(clip.encounter.paid,6);
  assert(receipt-clip.encounter.tick>102);
  assert(clip.frames.at(-1).tick>=receipt+30,'left before the paid houses entered town');
  const bill=clip.frames.flatMap(frame=>frame.changes).find(e=>e.kind==='deliver'&&e.tick===receipt);
  assert.equal(bill.value,6);
  assert(bill.sold.some(h=>h.id===19));
  const when=at=>projectFilm(w,clip,(at-clip.frames[0].tick)/30).w.streets[1];
  assert.equal(when(receipt-1).score,0);
  assert.equal(when(receipt).score,6);
  assert.equal(when(receipt).row.length,1);
  assert(when(receipt).row[0].id===bill.king.id);
  console.log('Same crown and bakery through a later sale',receipt,clip.frames.at(-1).tick);
}
{
  // A detour used to leave the player looking at the bridge price while
  // the result card already reported a later payment. Preserve the short
  // crossing and show the actual gate transaction in a second shot.
  const w=delayedReturn(380);
  const clip=JSON.parse(JSON.stringify(w.episode));
  assert.equal(clip.encounter.paidAt,731);
  assert.equal(clip.encounter.paid,6);
  assert(gateFrame(clip)/30<5.1,'do not wait for a distant delivery');
  assert(runningTime(clip)<7.1);
  assert.equal(clip.arrival[0].tick,702);
  const jump=gateFrame(clip);
  const show=frame=>projectFilm(w,clip,frame/30).w;
  assert.equal(show(jump-1).tick,405);
  assert.equal(show(jump-.01).tick,405,'never drift through the missing seconds');
  assert.equal(show(jump).tick,702);
  const paid=jump+731-702;
  assert.equal(show(paid-1).streets[1].score,0);
  assert(show(paid-1).streets[1].row.some(b=>b.id===19));
  const frame=show(paid);
  assert.equal(frame.streets[1].score,6);
  assert.equal(frame.streets[1].row[0].id,18);
  const event=frame.events.find(e=>e.kind==='deliver'&&e.tick===731);
  assert(event.sold.some(h=>h.id===19));
  assert.equal(show(lastFrame(clip)).tick,762);
  assert(!('episode' in snapshot(w,0,[]).valley));
  assert(JSON.stringify(clip).length<=145000);
  for(const [restart,bell] of [[688,0],[730,0],[734,0],[688,731]]){
    const game=delayedReturn(380,restart,bell);
    const film=game.episode;
    const viewed=projectFilm(game,film,runningTime(film)).w;
    assert.equal(viewed.streets[1].score,6,'late receipt after restart or on the bell');
    assert(viewed.events.some(e=>e.kind==='deliver'&&e.tick===731&&e.value===6));
  }
  const expired=delayedReturn(750).episode;
  assert.equal(expired.encounter.paidAt,undefined);
  assert.equal(expired.arrival,undefined,'never append an unrelated gate trip');
  assert(runningTime(expired)<5.1);
  console.log('Late sale shown in two shots, including after reload and at the bell');
}

// In an online match the red mill took a bakery, added two moons and
// turned a price of three into six. It paid at the other gate, with a
// new king. Reproduce the transfers by movement, including a late return.
function reverseAfterCut(wait, crownTheBakery=false) {
  const w=field(3),archive=new Recorder();
  line(w,0,-9.6,-6.8,south,[1]);
  line(w,1,-8,4.7,north,[2,2,1,0]);
  line(w,2,-8,-8.7,east,[2,0,1,2]);
  w.free=[{id:++w.serialHouse,x:-5.5,z:5.6,family:2},{id:++w.serialHouse,x:-5.5,z:10.1,family:2}];
  const turn=crownTheBakery?296:426;
  while(w.tick<600+wait){
    const t=w.tick,s=w.streets[0];
    const head=s.row[0];
    let go;
    if(t===turn-1)go={...north,flip:true};
    else if(t>=turn) {
      if(t>=turn+wait)go=direction(head,routesFrom(w,head)({x:-8,z:-12}).via);
    }else if(t>=221) {
      if(t<280)go=south;
      else if(t<292)go=east;
      else if(t<315)go={x:.47,z:1};
      else if(w.free.length)go=direction(head,routesFrom(w,head)(w.free[0]).via);
    }
    step(w,[go,t>=246&&t<315?north:undefined,t<137?north:undefined]);
    archive.frame(w);
  }
  return w;
}
for(const wait of [0,110]) {
  const w=reverseAfterCut(wait),clip=w.episode;
  const cut=w.events.find(e=>e.kind==='cut'),turn=w.events.find(e=>e.kind==='flip');
  assert.equal(cut.tick,293);
  assert.equal(cut.house.id,20);
  assert.equal(cut.before,6);
  assert.equal(cut.after,2);
  assert.equal(turn.tick,426);
  assert.equal(turn.before,3);
  assert.equal(turn.value,6);
  const bill=w.events.find(e=>e.kind==='deliver'&&e.seat===0);
  assert.equal(bill.value,6);
  assert.equal(bill.king.id,26);
  assert.deepEqual(bill.sold.map(h=>h.id),[25,20,16]);
  assert.equal(clip.encounter.king.id,16);
  assert.equal(clip.encounter.caught.id,20);
  assert.equal(clip.encounter.paidAt,bill.tick);
  assert.equal(w.bridges[0].story.paid,6);
  assert.equal(!!clip.arrival,wait>0);
  const show=at=>projectFilm(w,clip,(at-clip.frames[0].tick)/30).w;
  assert.equal(show(425).streets[0].row[0].id,16);
  assert.equal(show(426).streets[0].row[0].id,26);
  const end=projectFilm(w,clip,runningTime(clip)).w;
  assert.equal(end.streets[0].score,6);
  assert(end.events.some(e=>e.tick===bill.tick&&e.kind==='deliver'&&e.sold.some(h=>h.id===20)));
  assert(JSON.stringify(clip).length<=145000);
  console.log('Turn after a steal',turn.tick,bill.tick,runningTime(clip));
}
{
  const w=reverseAfterCut(0,true);
  const receipt=w.events.find(e=>e.kind==='deliver'&&e.seat===0);
  assert.equal(receipt.king.id,20);
  assert(!receipt.sold.some(h=>h.id===20));
  assert.equal(w.episode.encounter.paid,undefined,'the stolen house was kept as king');
}

{
  // A new challenger takes the original tail off the first thief.
  // Its later delivery belongs to the new street alone.
  const w=clash();
  w.tick=450;
  const tail=w.streets[0].row.at(-1),first=w.streets[0].row[0];
  const bridge=w.bridges[0];
  bridge.started=132;
  bridge.opens=222;
  bridge.story={kind:'steal',tick:269,round:1,seat:0,opponent:1,value:1,
    caught:{id:tail.id,family:tail.family},king:{id:first.id,family:first.family}};
  step(w,[undefined,north]);
  assert.equal(w.streets[1].row.at(-1).id,tail.id);
  assert.equal(bridge.story.ended,true);
  for(let i=0;i<320&&w.streets[1].score===0;i++){
    const head=w.streets[1].row[0];
    step(w,[undefined,direction(head,routesFrom(w,head)({x:-8,z:-12}).via)]);
  }
  assert.equal(w.streets[1].score,1);
  assert(w.events.some(e=>e.kind==='deliver'&&e.sold.some(h=>h.id===tail.id)));
  assert.equal(bridge.story.paid,undefined);
}
