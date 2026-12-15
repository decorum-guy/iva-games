import assert from 'node:assert/strict';
import { eventLabel, valueHint } from '../src/hud.ts';
import { dock, rect } from '../src/dock.ts';
import { FOLD, HZ } from '../src/model.ts';
import { souvenir, story } from '../src/story.ts';
import { branch } from './bridge.ts';

assert.equal(valueHint('ru',3,6,0),'Переворот · +3 → +6');
assert.equal(valueHint('en',6,9,3*HZ+1),'Flip in 4 s · +6 → +9');
assert.equal(valueHint('ru',3,6,1),'Переворот через 1 с · +3 → +6');
assert.equal(valueHint('en',3,3,0),'');
assert.equal(valueHint('ru',6,3,0),'');

const w=branch(false,120), b=w.bridges[0];
const delivery=w.events.find(e=>e.kind==='deliver'), open=w.events.find(e=>e.kind==='open');
assert.equal(b.opens-b.started,FOLD);
assert.equal(open.tick,b.opens);
for(let n=0;n<FOLD;n++){
  const left=Math.ceil((FOLD-n)/HZ);
  assert.equal(eventLabel(delivery,'ru',0,b.started+n),'Западный мост через '+left+' с');
  assert.equal(eventLabel(delivery,'en',1,b.started+n),'West bridge in '+left+' s');
}
assert.equal(eventLabel(open,'en',1,b.opens),'West bridge open to all');
assert.equal(eventLabel({...open,span:1},'ru',1,b.opens),'Восточный мост открыт для всех');

// The arrow on the house and the text tell the same story. A decrease
// belongs to the victim's offer, not to the thief or either score.
const incident=branch(false,192).events.find(e=>e.kind==='cut');
assert.equal(eventLabel(incident,'en',0),'You lost the bakery  +1 → +0');
assert.equal(eventLabel(incident,'en',1),'You took the bakery');
assert.equal(eventLabel(incident,'ru',0),'Увели пекарню  +1 → +0');
assert.equal(eventLabel(incident,'ru',1),'Перехват · Пекарня');
assert.equal(eventLabel(incident,'ru',2),'');
const visitors=[{name:'Fox',bot:false},{name:'Date',bot:true}];
const shot={visitors,me:0,valley:{highlight:incident}};
assert.equal(souvenir(shot,'en'),'You  +1 → +0 · Bakery → Bot · Date');

// Proximity tells us when to sound the alarm. It cannot prove a rival
// would have crossed the ribbon if the player had kept the old king.
const near=branch(false,183), flip=near.events.find(e=>e.kind==='flip');
assert.equal(flip.opponent,0);
assert.equal(eventLabel(flip,'ru',1),'Обсерватория под короной');
assert.equal(eventLabel(flip,'en',1),'Observatory crowned');
assert.equal(eventLabel({...flip,before:3,value:6},'ru',1),'Цена  +3 → +6');
assert.equal(eventLabel({...flip,before:6,value:3},'en',1),'Value  +6 → +3');
const still={visitors,me:1,valley:{...near,highlight:flip}};
assert.equal(souvenir(still,'en'),'You · Observatory crowned');
assert.equal(story(still,near.bridges[0],'ru').line,'Вы · Обсерватория под короной');
assert.equal(story(still,near.bridges[0],'en').line,'You · Observatory crowned');
assert.match(story(still,branch(false,192).bridges[0],'en').line,/Flip and steal/);

// The gate must stay on the same side of a moving crown when a one-pixel
// change makes the opposite side marginally closer.
let last;
for(let i=0;i<36;i++){
  const crown=rect({x:683+Math.cos(i)*8,z:133},62,138);
  const pin=dock(1366,768,[crown])({x:683,z:133},48,27,Infinity,last);
  assert(pin);
  assert(pin.z+27<=crown.top||pin.z-27>=crown.bottom||pin.x+48<=crown.left||pin.x-48>=crown.right);
  if(last)assert(Math.hypot(pin.x-last.x,pin.z-last.z)<18);
  last=pin;
}
// The market bridge on seed 1227 puts the rival's crown right below
// the gate pointer. Move the sign, leaving the actor where it was.
const rival={...rect({x:534,z:93},36,36),rival:true};
const rivalPin=dock(1366,768,[rival])({x:529,z:102},48,27);
assert(rivalPin);
assert(rivalPin.z+27<=rival.top||rivalPin.z-27>=rival.bottom||
  rivalPin.x+48<=rival.left||rivalPin.x-48>=rival.right);
// If the screen has no other free patch, prefer the local endpoints.
const blocks=[rect({x:80,z:176},68,161),{...rect({x:160,z:170},200,220),rival:true}];
const pin=dock(320,352,blocks)({x:70,z:147},39,22);
assert(pin&&pin.x-39>=blocks[0].right);
assert.equal(blocks.length,3);
console.log('Opening time, owner priority and signs clear of both flying crowns.');
