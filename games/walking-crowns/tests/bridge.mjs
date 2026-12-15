import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { DECISION, LENGTH, builder, guest, branch, bridgeStory, spectators } from './bridge.ts';
import { step, valid } from '../src/rules.ts';
import { price } from '../src/model.ts';
import { nearest, network, walkable } from '../src/valley.ts';
import { south } from './scenes.ts';

const digest = value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const logs=[];
for (const second of [false,true]) {
  const original=branch(second);
  const closed=branch(second,100),opened=branch(second,101);
  const at={x:-8,z:6};
  assert.ok(walkable(network(closed).boxes,at));
  assert(!walkable(network(closed).boxes,closed.bridges[0]));
  assert(walkable(network(opened).boxes,opened.bridges[0]));
  const route=[nearest(closed,at).distance,nearest(opened,at).distance];
  assert(route[0]>route[1]+10);
  const startingHash=digest(original);
  for(const choice of ['cut','field','hold','late','spent']){
    const w=structuredClone(original);
    assert.equal(digest(w),startingHash);
    if(choice==='spent')w.streets[1].turnAt=w.tick+2;
    const tape=[];
    const expected=choice==='cut'?(second?3:6):choice==='field'?(second?6:3):Number(choice==='late');
    for(let i=DECISION;i<LENGTH;i++){
      const inputs=[builder(i),guest(i,choice==='spent'?'cut':choice)];
      if(choice==='spent'&&i>DECISION)inputs[1]=south;
      tape.push(inputs);
      step(w,inputs);assert.ok(valid(w));
      if(i===DECISION && (choice==='late'||choice==='spent'||choice==='hold')) {
        assert.equal(w.streets[1].lost,1);assert.equal(price(w.streets[1].row),1);
      }
    }
    const deck=w.bridges[0];
    assert.equal(deck.started,131);assert.equal(deck.opens,221);
    assert.deepEqual(deck.authors[0].houses.map(h=>h.id),[13,14,15]);
    assert.equal(deck.passages[0],1);
    assert.equal(w.streets[1].score,expected);
    if(choice==='cut'||choice==='field'){
      assert.equal(deck.story.kind,'save');
      assert.equal(w.streets[1].lost,0);
      const event=w.events.find(e=>e.kind==='deliver'&&e.seat===1);
      const capture=w.events.find(e=>e.kind==='cut');
      if(choice==='cut'){
        assert.equal(capture.house.id,19);assert.equal(capture.seat,1);
        assert.equal(capture.tick,311);
        assert(event.sold.some(h=>h.id===19));
      }else{
        assert.equal(capture,undefined);
        assert(event.sold.some(h=>h.id===20));
      }
    }
    const again=structuredClone(original);
    if(choice==='spent')again.streets[1].turnAt=again.tick+2;
    for(const input of tape)step(again,input);
    assert.equal(digest(w),digest(again));
    const result={second,choice,startingHash,route,score:w.streets[1].score,loss:w.streets[1].lost,
      deck,events:w.events,hash:digest(w)};
    console.log(second,choice,startingHash.slice(0,12),result.score,result.loss,route);
    logs.push({...result,tape});
  }
}
for(const second of [false,true]){
  const original=bridgeStory(second,true), prefix=[];
  for(let t=0;t<DECISION;t++){
    const input=[builder(t),guest(t,'cut'),...spectators(t)];
    prefix.push(input);
    step(original,input);assert.ok(valid(original));
  }
  const startingHash=digest(original);
  for(const choice of ['cut','field']){
    const w=structuredClone(original),tape=prefix.slice();
    assert.equal(digest(w),startingHash);
    for(let t=DECISION;t<LENGTH;t++){
      const input=[builder(t),guest(t,choice),...spectators(t)];
      tape.push(input);
      step(w,input);assert.ok(valid(w));
    }
    const last=w.events.find(e=>e.kind==='deliver'&&e.seat===1);
    const cuts=w.events.filter(e=>e.kind==='cut');
    const chase=choice==='cut',best=chase!==second;
    assert.equal(w.streets[1].lost,0);
    assert.equal(cuts.length,Number(chase));
    if(chase){
      assert.deepEqual([cuts[0].opponent,cuts[0].seat,cuts[0].tick,cuts[0].house.id],[0,1,311,27]);
      assert.equal(last.tick,352);
      assert.deepEqual(w.bridges[0].passages.filter(Boolean),[1,1,1]);
    }
    assert.equal(last.value,best?6:3);
    assert(last.sold.some(h=>h.id===(chase?27:28)&&h.family===Number(!best)));
    const copy=bridgeStory(second,true);
    for(const input of tape)step(copy,input);
    assert.equal(digest(copy),digest(w));
    logs.push({crowd:true,second,choice,startingHash,score:last.value,deck:w.bridges[0],events:w.events,hash:digest(w),tape});
    console.log('Crowd',second,choice,startingHash.slice(0,12),last.value,last.tick);
  }
}
if(process.argv.includes('--record'))writeFileSync('.qa/walking-crowns/bridge.json',JSON.stringify(logs));
