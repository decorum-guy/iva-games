import assert from 'node:assert/strict';
import { HZ, TURN, ROUND, price, champions, stop } from '../src/model.ts';
import { arc, crossing, dist, point, touch } from '../src/geometry.ts';
import { network, open, routesFrom, walkable, nearest, sight } from '../src/valley.ts';
import { cloth, link, turn, threat, warning } from '../src/procession.ts';
import { createWorld, step, valid } from '../src/rules.ts';
import { field, clash, line, north, west, east, south } from './scenes.ts';

let checks = 0;
function test(name, fn) {
  try { fn(); console.log('ok', ++checks, name) }
  catch (e) { console.error(name); throw e }
}
const go = (w, n, ...controls) => { for (let i = 0; i < n; i++) step(w, controls) };
const kinds = (...ids) => ids.map(family => ({ family }));
const flip = { ...stop, flip:true };
test('1 / 3 / 6 / 12 and a 6 → 2 loss', () => {
  assert.equal(price(kinds(2, 0)), 1);
  assert.equal(price(kinds(0, 2, 1, 2)), 3);
  assert.equal(price(kinds(0, 2, 1, 2), true), 6);
  assert.equal(price(kinds(2, 1, 2)), 2);
  assert.equal(price(kinds(0, 1, 0, 2, 1, 0, 2)), 12);
});
test('all seeds start with one family and equivalent access', () => {
  for (let k=0;k<36;k++) for (const n of [2,3,4]) {
    const w=createWorld(n,k);
    assert.ok(valid(w));
    assert(w.streets.every(s=>s.row[0].family === k%3));
    assert.equal(w.free.length,3*n+3);
    for(const f of [0,1,2]) {
      const match=w.free.filter(h=>h.family===f);
      assert.equal(match.length,n+1);
      const d=w.streets.map(s=>Math.min(...match.map(h=>routesFrom(w,s.row[0])(h).distance)));
      assert.ok(Math.max(...d)-Math.min(...d)<0.16,JSON.stringify({d,k,n,f}));
    }
  }
});
test('every entrant takes a turn on the single bank or inner lane, with the same king',()=>{
  for(const n of [2,3,4])for(let seed=0;seed<36;seed++){
    const w=createWorld(n,seed);
    const ids=w.streets.map(s=>s.row[0].id);
    const positions=w.streets.map(()=>new Set());
    for(let i=0;i<5;i++){
      assert.equal(w.phase,'start');
      assert.deepEqual(w.streets.map(s=>s.row[0].id),ids);
      const lanes=w.streets.map(s=>s.row[0].x);
      assert.equal(new Set(lanes).size,n);
      lanes.forEach((x,j)=>positions[j].add(x));
      assert(valid(w));
      if(i===4)break;
      w.tick=w.until-1;step(w,[]);
      w.tick=w.until-1;step(w,[]);
      step(w,w.streets.map(()=>({...stop,ready:true})));
    }
    for(const seen of positions)assert.equal(seen.size,n);
  }
});
test('true swept crossings vs a brush, collinearity and moving cloth', () => {
  const a=point(-1,0),b=point(1,0),p=point(0,-2),q=point(0,2);
  assert.equal(crossing(p,q,a,b,a,b),0.5);
  assert.equal(crossing(p,q,point(-1,-1),point(1,-1),point(-1,1),point(1,1)),0.5);
  assert.equal(crossing(point(1.001,-1),point(1.001,1),a,b,a,b),Infinity);
  assert.equal(crossing(point(-2,0),point(2,0),a,b,a,b),Infinity);
  assert.equal(touch(p,q,point(0,0),point(0,0),1),0.25);
});
test('an approaching crown can be seen before the seam opens, without unlocking it', () => {
  for (const left of [10,9,2,1,0]) {
    const w=clash();
    const s=w.streets[0];
    s.safeUntil=w.tick+left;
    const before=structuredClone(w);
    assert.equal(warning(w,0),left<=9?1:-1);
    assert.equal(warning(w,0,5.7),left<=9?1:-1);
    assert.equal(threat(w,0),left===0?1:-1);
    assert.deepEqual(w,before);
    step(w,[stop,north]);
    assert.equal(w.streets[1].taken,left<=1?1:0);
    assert.equal(s.safeUntil,left<=1?w.tick+5*HZ:before.tick+left);
  }
  const w=clash();
  w.streets[0].safeUntil=w.tick+9;
  const h=w.streets[1].row[0];
  line(w,1,h.x,h.z,north,[0,1,2,1,2,1,0]);
  assert.equal(warning(w,0),-1);
  line(w,1,h.x,15,north,[0]).velocity=point(0,-4.8);
  assert.equal(warning(w,0),-1);
});
test('the warning follows a short corner at the exit but cannot cross a closed river', () => {
  const w=field();
  w.layout=2;
  const s=line(w,0,-17.65,-3.15,north,[2,1]);
  const r=line(w,1,-16.5,-3.1,west,[0]);
  r.velocity=point(-4.8,0);
  const target=cloth(s)[1];
  assert(!sight(network(w).boxes,r.row[0],target));
  assert(routesFrom(w,r.row[0])(target).distance<2.8);
  assert.equal(threat(w,0),-1);
  assert.equal(warning(w,0,1.9),-1);
  assert.equal(warning(w,0),1);
  step(w,[stop,west]);
  assert.equal(r.taken,0);
  assert.equal(s.row.length,2);
  const locked=line(w,0,1.29,3,east,[2,1]);
  const away=line(w,1,0,-3,south,[0]);
  away.velocity=point(0,4.8);
  assert(dist(away.row[0],cloth(locked)[1])<6.7);
  assert.equal(warning(w,0),-1);
});
test('the last legal tick distinguishes ready and spent crowns', () => {
  const a=clash(),b=structuredClone(a);
  b.streets[0].turnAt=b.tick+2;
  step(a,[flip,north]);step(b,[flip,north]);
  assert.equal(price(a.streets[0].row),6);
  assert.equal(a.streets[0].turnAt,a.tick+TURN);
  assert.equal(price(b.streets[0].row),2);
  assert.equal(b.streets[1].row.length,2);
  assert.equal(b.streets[1].score,0);
  assert.equal(b.streets[0].safeUntil,b.tick+5*HZ);
  assert.equal(b.streets[1].safeUntil,b.tick+5*HZ);
  assert.equal(b.events.at(-1).kind,'cut');
  assert.equal(b.events.at(-1).house.id,b.streets[1].row.at(-1).id);
  step(b,[flip,north]);
  assert.equal(b.streets[0].safeUntil,b.tick-1+5*HZ);
  const first=a.streets[0].row[0].id;
  go(a,TURN-1,flip);assert.equal(a.streets[0].row[0].id,first);
  step(a,[flip]);assert.notEqual(a.streets[0].row[0].id,first);
});
test('body, near-miss, middle and full street cannot claim a house', () => {
  for (const offset of [0,0.409,1.611,2.1,3.2]) {
    const w=clash(offset);
    step(w,[stop,north]);
    assert.equal(w.streets[1].taken,0);
  }
  const w=clash();const p=w.streets[1].row[0];
  const s=line(w,1,p.x,p.z,east,[0,1,2,1,1,2,0]);s.velocity=point(0,-4.8);
  step(w,[stop,north]);assert.equal(s.taken,0);
});
test('one target, two claimants: continuous time before rotating priority', () => {
  for (const tie of [true,false]) {
    const w=field(3);line(w,0,-10,9,east,[0,2]);
    for (const i of [1,2]) line(w,i,-11.1,9+(i===2&&!tie?0.12:0.06),north,[0]).velocity=point(0,-4.8);
    w.priority=2;step(w,[stop,north,north]);assert.equal(w.streets[tie?2:1].taken,1);
    assert.equal(w.streets[0].lost,1);assert.ok(valid(w));
  }
});
test('a shared free house enters one street and returns after exactly 4 s', () => {
  const w=field();w.training=false;
  const p=point(0,9);
  w.free=[{...p,family:1,id:++w.serialHouse}];
  line(w,0,-1.2,9,east,[0]).velocity=point(4.8,0);
  line(w,1,1.2,9,west,[0]).velocity=point(-4.8,0);
  w.priority=1;step(w,[east,west]);
  assert.equal(w.streets[1].row.length,2);assert.equal(w.streets[0].row.length,1);
  assert.equal(w.streets[1].safeUntil,w.tick+HZ);
  assert.equal(w.free.length,0);assert.equal(w.next.length,1);
  const target=w.next[0];
  go(w,HZ*4-1);assert.equal(w.free.length,0);
  w.streets[0].row[0].x=target.x;w.streets[0].row[0].z=target.z;
  step(w,[]);assert.equal(w.free[0].id,target.id);
  assert.ok(dist(target,w.free[0])>3);
});
test('a mutual cut swaps original objects across an immutable snapshot', () => {
  const w=field();
  const a=line(w,0,-5,9,east,[0,1]),b=line(w,1,-6.1,10.1,south,[2,0]);
  // Crowns are respectively on the moving other seam after folding the two links.
  Object.assign(b.row[1],{x:-3.95,z:8.94});
  Object.assign(a.row[1],{x:-7.15,z:10.04});
  b.bends[0]=[point(-6.1,8.94)];
  a.bends[0]=[point(-5,10.04)];
  a.velocity=point(0,-4.7);b.velocity=point(0,-4.7);
  const ids=[a.row[1].id,b.row[1].id];
  step(w,[north,north]);
  assert.deepEqual([a.row[1]?.id,b.row[1]?.id],ids.reverse());
  assert.equal(a.taken+b.taken,2);
  assert.ok(valid(w));
});
test('reversal preserves every exact position, arc and bend', () => {
  const w=field();const s=line(w,0,-22,-5,south,[0,2,1,2]);
  go(w,66,south);go(w,12,east);
  const before=structuredClone(s.row);
  const bends=structuredClone(s.bends);
  assert.ok(turn(w,0));
  before.reverse().forEach((h,i)=>{assert.equal(dist(h,s.row[i]),0);assert.equal(h.id,s.row[i].id)});
  assert.deepEqual(s.bends,bends.reverse().map(b=>b.reverse()));
  for(let t=0;t<100;t++){
    step(w,[t<10?west:north]);
    for(let i=1;i<s.row.length;i++){
      const path=link(s,i);assert.ok(Math.abs(arc(path)-2.1)<1e-6);
      for(let j=1;j<path.length;j++)assert(sight(network(w).boxes,path[j-1],path[j]));
    }
    assert.ok(valid(w));
  }
});
test('no bank on a transfer alone, backward or empty crossing', () => {
  const w=field();
  const s=line(w,0,-8,-7.9,south,[2,0]);
  step(w,[flip]);assert.equal(s.score,0);
  go(w,7,south);assert.equal(s.score,0);
  go(w,25,north);assert.equal(s.score,1);assert.equal(s.row[0].family,0);
  go(w,20,south);go(w,25,north);assert.equal(s.score,1);
});
test('simultaneous builders, physical deck, exact announcement and passage', () => {
  const w=field();
  for(let i=0;i<2;i++)line(w,i,-8,-9.96,east,[0,0,1,2]).velocity=point(0,-4.4);
  const deck=w.bridges[0], bank=point(-8,5);
  const before=nearest(w,bank);
  step(w,[north,north]);assert.equal(deck.authors.length,2);
  assert.equal(deck.opens,w.tick+3*HZ);assert.equal(w.streets[0].score,6);
  go(w,3*HZ-1);assert(!walkable(network(w).boxes,deck));
  step(w,[]);assert(open(w,deck));assert(walkable(network(w).boxes,deck));
  assert.ok(nearest(w,bank).distance+10<before.distance);
  go(w,105,south,south);assert.equal(deck.passages[1],1);
});
test('only the last seat crosses first and every lane survives a JSON checkpoint', () => {
  for(const n of [2,3,4]){
    const w=field(n),seat=n-1;
    const commands=Array(n).fill(stop);
    line(w,seat,-8,-9.96,east,[0,0,1,2]).velocity=point(0,-4.4);
    commands[seat]=north;step(w,commands);
    go(w,3*HZ);
    commands[seat]=south;go(w,105,...commands);
    const deck=w.bridges[0],expected=Array(n).fill(0);
    expected[seat]=1;
    assert.equal(deck.authors[0].seat,seat);
    assert.deepEqual(deck.passages,expected);
    assert.deepEqual(JSON.parse(JSON.stringify(w.bridges)),w.bridges);
  }
});
test('cash at siren, no coin a tick late, joint win, preserved kings', () => {
  const w=field();w.until=w.tick+1;
  for(let i=0;i<2;i++)line(w,i,-8,-9.97+0.2*i,east,[2,1]).velocity=point(0,-4.7);
  step(w,[north,north]);assert.equal(w.phase,'rest');
  assert.deepEqual(w.streets.map(s=>[s.score,s.night]),[[1,0],[0,1]]);
  step(w,[{...stop,ready:true},{...stop,ready:true}]);
  assert.equal(w.round,2);assert.equal(w.phase,'start');
  assert.equal(w.streets[0].row[0].family,2);
  assert.equal(w.streets[0].score,1);
  w.streets[1].score=1;w.round=5;
  go(w,4*HZ+ROUND);assert.equal(w.phase,'result');assert.deepEqual(champions(w),[0,1]);
});
test('fixed wall-free clock and no blind progress', () => {
  const w=createWorld(4,4);
  while(w.phase!=='result') step(w,[flip,flip,flip,flip]);
  assert.equal(w.tick,HZ*1520);
  assert(w.streets.every(s=>s.score===0&&s.row.length===1));
  assert.equal(cloth(w.streets[0]).length,0);
});
