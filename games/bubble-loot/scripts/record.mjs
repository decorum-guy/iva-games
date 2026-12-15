// Save inputs from the genuine policy, then replay without accessing the bot planner.
import { trial } from './trials.mjs';
import { voyage } from '../src/voyage.ts';
import { step } from '../src/dive.ts';
import { resolve } from 'node:path';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

function publicLog(w) {
  return { tick:w.tick, phase:w.phase, bank:w.bank, sales:w.sales, route:w.routeLog };
}
const checksum = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const folder = resolve('.qa/bubble-loot', process.argv[2] || 'runs');

async function record(n, seed, policy) {
  const name = n + '-' + seed + '-' + policy;
  const compressed = resolve(folder, name + '.json.gz');
  const changes = [], old = [];
  let summary, start, initial;
  const result = trial(n,seed,policy,(w,commands)=>{
    for (const [seat,c] of commands.entries()) {
      const key = JSON.stringify(c);
      if (key !== old[seat]) {
        old[seat] = key;
        changes.push([w.tick,seat,c]);
      }
    }
    if (!start && w.leg===2 && w.phase==='dive') {
      start=structuredClone(w);
      initial=structuredClone(commands);
      // This is a local simulation checkpoint, including stock. No bot intentions or
      // private automation settings are needed to reproduce a physical step.
      start.brain=[];
    }
    if(w.phase==='result') summary=publicLog(w);
  });
  const sha256 = checksum(summary);
  const bytes = gzipSync(JSON.stringify({version:3,changes,n,seed,end:summary.tick,result,sha256,expected:summary.sales}), {level:4});
  await writeFile(compressed, bytes);
  await writeFile(resolve(folder,name+'-route.json'),JSON.stringify({result,sha256,summary},null,2));
  const opera={
    version:3,start,initial,end:summary.route[2].end,
    changes:changes.filter(([t])=>t>start.tick && t<=summary.route[2].end),
    expected:summary.sales.filter(b=>b.leg===2),
  };
  const path=resolve(folder,name+'-opera.json.gz');
  await writeFile(path,gzipSync(JSON.stringify(opera),{level:4}));
  await verify(path);
  console.log(name,bytes.length+' bytes',result.seconds+' s',sha256);
  await verify(compressed);
}

async function verify(file) {
  const data = JSON.parse(gunzipSync(await readFile(file)).toString());
  assert.equal(data.version,3,'Please use a recording made with the current physics');
  const w = data.start ?? voyage(Array.from({length:data.n},(_,i)=>({bot:false,name:'Pilot '+(i+1)})),data.seed);
  const commands=data.initial??[];
  let i=0;
  while (w.phase!=='result'&&(!data.start||w.tick<data.end)) {
    while (data.changes[i]?.[0]===w.tick+1) {
      const [,seat,command] = data.changes[i++];
      commands[seat]=command;
    }
    step(w,commands);
    assert.ok(w.tick<=35*3600);
  }
  if(data.start){
    assert.equal(w.tick,data.end);
    // Compare the de-serialized values. JSON knows one zero (including x = -0 on a mirrored route).
    assert.deepEqual(JSON.parse(JSON.stringify(w.sales.filter(b=>b.leg===2))),data.expected);
  }else assert.equal(checksum(publicLog(w)),data.sha256);
  console.log('Replay OK',w.tick,w.bank,'/',w.goal);
}
if(import.meta.main) {
  await mkdir(folder,{recursive:true});
  if(process.argv[3]) await verify(resolve(folder,process.argv[3]));
  else for(const [n,seed,policy] of [[2,13947,'crew'],[2,13947,'apart'],[4,16258,'relay'],[3,13947,'gold']])
    await record(n,seed,policy);
}
