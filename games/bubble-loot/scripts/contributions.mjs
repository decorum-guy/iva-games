// Fork ordinary command recordings at each real contribution. Everyone else
// keeps the same orders. One seat stops issuing orders (its attached bladder
// stays attached) for five seconds past that catch at most. Still full physics.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { voyage, still, peopleIn } from '../src/voyage.ts';
import { big } from '../src/resort.ts';
import { step } from '../src/dive.ts';
import { HZ } from '../src/contact.ts';

// Pass the folder created by record.mjs, optionally followed by recording stems.
const folder = process.argv[2] || 'runs';
assert(/^[a-zA-Z0-9_-]+$/.test(folder));
const reels = resolve('.qa/bubble-loot',folder);
const dir = resolve(reels,'contributions');
const names = process.argv.slice(3);
if (!names.length) names.push('2-13947-crew','2-13947-apart','3-13947-gold','4-16258-relay');
await mkdir(dir,{recursive:true});
for (const name of names) {
  assert(/^[234]-\d+-[a-z]+$/.test(name));
  const tape=JSON.parse(gunzipSync(await readFile(resolve(reels,name+'.json.gz'))));
  assert.equal(tape.version,3);assert(!tape.start);
  assert(Number.isSafeInteger(tape.end)&&tape.end>0&&tape.end<=35*60*HZ);
  const controls=[null], inputs=[];
  let i=0;
  for(let tick=1;tick<=tape.end;tick++){
    while(tape.changes[i]?.[0]===tick){
      const [,seat,c]=tape.changes[i++];inputs[seat]=c;
    }
    controls.push(inputs.slice());
  }
  const fresh=()=>voyage(Array.from({length:tape.n},(_,i)=>({bot:false,name:'Pilot '+(i+1)})),tape.seed);
  const w=fresh(), contacts=new Map(), rescues=new Map(), hits=[];
  let serial=-1;
  // Attribute only the last attempt on an item returned to its support.
  for(let t=1;t<=tape.end;t++){
    step(w,controls[t]);
    if(w.serial!==serial) {
      for(const cue of w.cues)if(cue.serial>serial){
        if(cue.type==='reset'){contacts.delete(cue.cargo);rescues.delete(cue.cargo)}
        if(cue.type==='stroke')hits[cue.seat]=t;
        if(cue.type==='rescue')rescues.set(cue.cargo,{hook:w.crew[cue.seat].since,tick:t,seat:cue.seat});
        if(cue.type==='hook'){
          if(!contacts.has(cue.cargo))contacts.set(cue.cargo,[]);
          contacts.get(cue.cargo)[cue.seat]??={since:t,what:'hook'};
        }
      }
      serial=w.serial;
    }
    for(const b of w.cargo){
      for(const d of w.crew)if(b.effort[d.seat]>0){
        if(!contacts.has(b.id))contacts.set(b.id,[]);
        const thrust=d.strokeHit===b.id&&t-hits[d.seat]<12;
        contacts.get(b.id)[d.seat]??={since:thrust?hits[d.seat]:t,what:thrust?'stroke':'swim'};
      }
    }
  }
  assert.deepEqual(JSON.parse(JSON.stringify(w.sales)),tape.expected);
  // Ignore coincidental solo sales. Within each joint sale stop one
  // contributor at a time, never undoing a previous catch.
  const forks=[], ledger=[];
  for(const s of w.sales){
    if(peopleIn(s.team)<2)continue;
    const sale={leg:s.leg,id:s.id,kind:s.kind,catch:s.tick,first:s.started,heavy:big(s.kind),
      rescued:s.rescued,steered:s.steered,contributions:[]};
    for(const d of w.crew){
      if(!(s.team&(1<<d.seat)))continue;
      const e=contacts.get(s.id)?.[d.seat];
      if(!e){sale.contributions.push({seat:d.seat,what:'end contact'});continue}
      const item={seat:d.seat,...e};forks.push({sale,item});sale.contributions.push(item);
    }
    if(s.rescued>=0){
      const r=rescues.get(s.id);
      assert(r&&r.seat===s.rescued);
      sale.pickup={seat:r.seat,since:r.hook,turn:r.tick,what:'new grip'};
      forks.push({sale,item:sale.pickup});
    }
    ledger.push(sale);
  }
  // Advance one reference replay and fork in chronological order.
  const second=fresh(),idle=still();
  for(const {sale,item} of forks.sort((a,b)=>a.item.since-b.item.since)){
    while(second.tick<item.since-1)step(second,controls[second.tick+1]);
    const fork=structuredClone(second);
    assert.equal(fork.tick+1,item.since);assert.equal(fork.leg,sale.leg);
    const last=Math.min(sale.catch+HZ*5,w.routeLog[sale.leg].end);
    item.until=last;
    while(fork.tick<last&&fork.phase==='dive'){
      const input=controls[fork.tick+1].slice();input[item.seat]=idle;
      step(fork,input);
      if(fork.sales.at(-1)?.id===sale.id){item.paid=fork.tick;break}
    }
    if(!item.paid){
      const b=fork.cargo.find(b=>b.id===sale.id);
      item.stop=b?[b.x,b.y,b.a,b.vy].map(x=>+x.toFixed(2)):null;
    }
  }
  for(const sale of ledger)sale.depended=sale.contributions.filter(x=>x.since&&!x.paid).length;
  const summary={name,bank:w.bank,sales:w.sales.length,heavy:w.sales.filter(b=>big(b.kind)).length,team:ledger.length,forks:forks.length,
    multiple:ledger.filter(s=>s.depended>1).length,bigMultiple:ledger.filter(s=>s.depended>1&&s.heavy).length,
    directed:ledger.filter(s=>s.steered>=0).length,
    changedSteering:ledger.filter(s=>s.steered>=0&&s.contributions.find(c=>c.since&&c.seat===s.steered&&!c.paid)).length,
    rescued:ledger.filter(s=>s.pickup).length,
    changedRescue:ledger.filter(s=>s.pickup&&!s.pickup.paid).length,
    missing:ledger.flatMap(s=>s.contributions).filter(c=>!c.since).length};
  await writeFile(resolve(dir,name+'.json'),JSON.stringify({summary,ledger},null,2));
  console.log(JSON.stringify(summary));
}
