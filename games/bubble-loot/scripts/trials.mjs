// No renderer or wall-clock override. Advance the same fixed-size steps as the live runtime.
import { voyage, peopleIn } from '../src/voyage.ts';
import { HZ } from '../src/contact.ts';
import { big } from '../src/resort.ts';
import { orders } from '../src/crew.ts';
import { step } from '../src/dive.ts';
import { scene } from '../src/resort.ts';
import assert from 'node:assert/strict';

export const policies = ['blind','random','wait','pump','nearest','bullion','gold','apart','light','relay','crew','idle'];

export function trial(n, seed, policy, observe = undefined) {
  const w = voyage(Array.from({ length:n }, (_, i) => ({ name:'Crew '+(i+1), bot:policy!=='idle'||i>0 })),seed);
  const perLeg = [];
  let presses = 0, services = 0, strokes = 0, serial = 0, dropped = 0, caught = 0, resets = 0;
  let last = 0, maxGap = 0;
  while (w.phase !== 'result') {
    const s = scene(w);
    const commands = orders(w, [], policy==='idle'?'crew':policy, s);
    for(const o of commands) {
      if(o.fish) presses++;
      if(o.stroke) strokes++;
    }
    const before = w.routeLog.length;
    step(w, commands, s);
    if(w.serial !== serial) {
      for (let i=w.cues.length-1; i>=0 && w.cues[i].serial>serial; i--) {
        const c = w.cues[i];
        if (c.type === 'hook') services++;
        if (c.type === 'release') dropped++;
        if (c.type === 'reset') resets++;
        if (c.type === 'catch') {
          maxGap = Math.max(maxGap, w.tick-last); last=w.tick; caught++;
        }
      }
      serial = w.serial;
    }
    if (w.routeLog.length > before) {
      perLeg.push(w.bank - (w.routeLog.at(-2)?.bank || 0));
      maxGap = Math.max(maxGap, w.tick-last); last=w.tick;
    }
    if(observe) observe(w,commands);
    assert.ok(w.tick<=35*60*HZ);
  }
  assert.equal(w.sales.length,caught);
  assert.equal(new Set(w.sales.map(e=>e.id)).size,caught);
  const heavy=w.sales.filter(e=>big(e.kind)).length, light=caught-heavy;
  assert.equal(w.bank,heavy*7+light*2);
  assert.ok(heavy<=n*12 && light<=n*36);
  return {n,seed,policy,bank:w.bank,met:w.bank>=w.goal,gold:w.bank>=w.gold,heavy,light,
    together:w.sales.filter(e=>peopleIn(e.team)>1).length,
    saved:w.sales.filter(e=>e.rescued>=0).length,
    directed:w.sales.filter(e=>e.steered>=0).length,
    opened:w.routeLog.filter(l=>l.open).length,
    seconds:+(w.tick/HZ).toFixed(2),maxGap:+(maxGap/HZ).toFixed(1),perLeg,
    route:w.routeLog.map(l=>l.route<0?'L':'R').join(''),presses,strokes,services,dropped,resets};
}

if (import.meta.main) {
  const seeds = Number(process.argv[2]||1), modes = process.argv[3]?.split(',') ?? policies;
  for(let i=0;i<seeds;i++) for (const n of (process.argv[4]||'2,3,4').split(',').map(Number))
    for (const p of modes) {
      assert.ok(policies.includes(p));
      const begin=performance.now();
      const result=trial(n,13947+i*2311,p);
      console.log(JSON.stringify({...result,ms:Math.round(performance.now()-begin)}));
    }
}
