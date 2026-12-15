import { describe, expect, it } from 'vitest';
import { blocked, body, collide, contacts, HZ, length, point, span, surface } from './contact';
import { intake, step } from './dive';
import { notice, receiptPanel } from './words';
import { COOLDOWN, crossing, DURATION, HALF_NET, MOUTH, RADIUS, scene, worth, big } from './resort';
import { free, target } from './swimmer';
import { cleat, duration, embark, load, still, voyage, type Order, type Voyage } from './voyage';

const two = [{ name: 'One', bot: false }, { name: 'Two', bot: false }];
function opera(seed = 223) {
  const w = voyage(two, seed);
  embark(w, 2, 1, false);
  for (const d of w.crew) Object.assign(d, { x: d.seat ? 1.37 : -1.37, y: 1.06 });
  return w;
}
const fish = { ...still(), fish: true };
const play = (w: Voyage, n: number, inputs: Order[] = two.map(still)) => {
  for (let i = 0; i < n; i++) step(w, inputs);
};

describe('kinematics shared by the theatre, operator and server', () => {
  it('rests on a real corner and fits only end-on for a straight vertical passage', () => {
    const w = opera(), s = scene(w), b = w.cargo[0];
    const door = s.walls.filter(p => p.style === 'beam');
    expect(door[1].x - door[1].hx - (door[0].x + door[0].hx)).toBeCloseTo(1.7);
    for (const a of [0, Math.PI / 4, Math.PI / 2]) {
      const centre = { ...b, a, y: 3.87 };
      for (let h = 0; h < 2; h++) {
        const grip = cleat(centre, h);
        expect(Math.abs(grip.x)).toBeLessThan(span(centre, 1, 0) + 1e-6);
        expect(length(grip, centre)).toBeCloseTo(1.27);
      }
      expect(door.some(p => contacts(centre, p))).toBe(a !== Math.PI / 2);
    }
    const corner = { ...b, y: 0.81, a: 0.4, vy: -1 };
    const contact = contacts(corner, s.walls.find(p => p.style === 'plug')!);
    expect(contact).toHaveLength(1);
    collide(corner, s.walls.find(p => p.style === 'plug')!);
    expect(Math.abs(corner.w)).toBeGreaterThan(0.1);
  });

  it('compares the same two grips under opposite orders, including the point of no return', () => {
    function attempt(delay: number, first: number) {
      const w = opera();
      for (let i = 0; i < 810; i++) {
        const inputs = two.map(still);
        if (i === 1) inputs[first] = fish;
        if (i === 1 + delay) inputs[1 - first] = fish;
        step(w, inputs);
      }
      return w;
    }
    const wide = attempt(0, 0), lifted = attempt(180, 0);
    expect(wide.cargo[0].y).toBeCloseTo(3.135, 2);
    expect(wide.open).toBe(true);
    expect(wide.bank).toBe(0);
    expect(lifted.sales).toHaveLength(1);
    expect(lifted.sales[0]).toMatchObject({ kind: 'piano', team: 3 });
    expect(lifted.bank).toBe(7);
    expect(lifted.crew.every(p => !p.hook)).toBe(true);
    expect(attempt(180, 1).bank).toBe(0);
    expect(attempt(150, 1).bank).toBe(7);
  });

  it('lets one end rotate, then recalls only the caller from across the room', () => {
    const w = opera();
    step(w, [fish, still()]);
    play(w, 200);
    expect(Math.abs(w.cargo[0].a)).toBeGreaterThan(1.2);
    expect(w.cargo[0].y).toBeLessThan(1.65);
    const d = w.crew[0];
    d.x = 7; d.y = 7;
    step(w, [still(), fish]);
    const second = w.crew[1].hook;
    step(w, [fish, still()]);
    expect(d.hook).toBeNull();
    expect(w.crew[1].hook).toEqual(second);
    expect(d.recall).toBeGreaterThan(0);
  });

  it('resolves a simultaneous hand race once and points at the other end', () => {
    const w = opera();
    w.crew[1].x = w.crew[0].x;
    step(w, [fish, fish]);
    expect(w.crew.filter(d => d.hook)).toHaveLength(1);
    const winner = w.crew.find(d => d.hook)!;
    expect(w.cues.filter(c => c.type === 'busy')).toMatchObject([{ seat: 1 - winner.seat, size: 1 }]);
    expect(target(w, scene(w), w.crew[1 - winner.seat], still())).toBeUndefined();
  });

  it('never sends the runner-up to a second ring on a single-grip item', () => {
    const w=voyage(two,223);
    w.crew[1].x=w.crew[0].x;
    w.crew[1].y=w.crew[0].y;
    step(w,[fish,fish]);
    const busy=w.cues.find(c=>c.type==='busy')!;
    expect(w.crew[1].hook).toEqual({id:31,hand:0});
    expect(w.crew[0].hook).toBeNull();
    expect(notice('ru',w,0,busy)).toBe('Эта ручка занята');
    expect(notice('en',w,0,busy)).toBe('Grip taken');
    play(w,121);
    expect(notice('ru',w,0,busy)).toBe('');
    expect(w.crew[1].hook).toEqual({id:31,hand:0});
  });

  it('updates advice after a third diver takes or releases the other end during a sale', () => {
    const w=voyage([...two,{name:'Three',bot:false},{name:'Four',bot:false}],223);
    const orders=()=>w.crew.map(still);
    // Four strokes a lamp above the beam. One and Three approach the same ring.
    for(let t=0;t<692;t++){
      const input: Order[]=orders();
      if(t===0)input[3].fish=true;
      if(t<17)input[3].x=1;
      if(t>=186&&t<256)input[3].y=1;
      if(t>=500&&t<513)input[3]={x:-1,y:0,stroke:t===500};
      if(t>=320&&t<350)input[0].x=1;
      if(t>=350&&t<357)input[0].y=-1;
      step(w,input);
    }
    expect(w.sales.map(s=>s.tick)).toEqual([686]);
    step(w,[fish,still(),fish,still()]);
    expect(w.crew[0].hook).toBeNull();
    const event=w.cues.find(c=>c.type==='busy')!;
    expect(event).toMatchObject({seat:0,cargo:1,size:1});
    expect(notice('ru',w,0,event)).toContain('вторую ручку');
    expect(notice('ru',w,2,event)).toBe('');
    step(w,[still(),fish,still(),still()]);
    expect(w.crew[1].hook?.hand).toBe(1);
    expect(notice('ru',w,0,event)).toBe('Обе ручки заняты');
    expect(notice('en',w,0,event)).toBe('Both grips taken');
    step(w,[still(),fish,still(),still()]);
    expect(notice('ru',w,0,event)).toContain('вторую ручку');
    step(w,[still(),still(),fish,still()]);
    expect(notice('ru',w,0,event)).toBe('');
    expect(receiptPanel('ru',w)).toBe('Лампа · +2 в общую кассу\nДо выкупа ещё 334');
    expect(w.bank).toBe(2);
  });

  it('blocks hooks and strokes through a beam, including the cooldown boundary', () => {
    const w = opera(), s = scene(w);
    const d = w.crew[0], b = w.cargo[1];
    d.x = -2; d.y = 3.28;
    b.x = -2; b.y = 4.65;
    expect(blocked(d, b, s.walls)).toBe(true);
    expect(target(w, s, d, {x: 0,y: 1})).toBeUndefined();
    const kick = { x: 0, y: 1, stroke: true };
    step(w, [kick, still()]);
    expect(d.cooldown).toBe(COOLDOWN);
    expect(b.pushed).toBe(0);
    play(w, COOLDOWN - 1, [kick, still()]);
    expect(d.cooldown).toBe(1);
    expect(d.y).toBeLessThan(3.31);
    step(w, [kick, still()]);
    expect(d.cooldown).toBe(COOLDOWN);
  });

  it('pays exactly once for a centre entering from below and excludes the precise deadline', () => {
    const w = opera(), s = scene(w);
    const b = w.cargo[0];
    for (const x of [HALF_NET, -HALF_NET, HALF_NET + 0.7]) {
      expect(intake(s, x, 8.42, { ...b, x, y: MOUTH + 0.01 }, false)).toBeUndefined();
    }
    expect(intake(s, 0, 8.42, { ...b, y: MOUTH }, true)).toBeUndefined();
    expect(intake(s, 0, 8.42, { ...b, y: MOUTH + 0.001 }, true)).toBe(0);
    expect(intake(s, 0, MOUTH + 0.04, { ...b, y: MOUTH - 0.01 }, false)).toBeUndefined();
    w.elapsed = duration(w) - 1;
    Object.assign(b, { y: MOUTH - 0.005, vy: 1, lastLift: 1 });
    step(w, two.map(still));
    expect(w.phase).toBe('vote');
    expect(w.bank).toBe(7);
    play(w, 10);
    expect(w.sales).toHaveLength(1);
    expect(w.bank).toBe(7);
  });

  it('books four simultaneous catches at two nets, even when the effects queue has moved on', () => {
    const w=voyage([...two,...two],223);
    embark(w,5,1,false);
    const {nets}=scene(w), lights=w.cargo.filter(b=>!big(b.kind)).slice(0,4);
    for(const [i,d] of w.crew.entries()){
      const x=nets[i>>1]+(2*(i%2)-1)*.86;
      Object.assign(lights[i],{x,y:7.44});
      Object.assign(d,{x,y:7.08});
    }
    step(w,w.crew.map(()=>fish));
    expect(w.crew.map(d=>d.hook?.id)).toEqual(lights.map(b=>b.id));
    play(w,200,w.crew.map(still));
    expect(new Set(w.sales.map(s=>s.tick)).size).toBe(1);
    expect(new Set(w.sales.map(s=>s.net))).toEqual(new Set(nets));
    expect(new Set(w.sales.map(s=>s.id))).toEqual(new Set(lights.map(b=>b.id)));
    expect(w.crew.some(d=>d.hook)).toBe(false);
    expect(w.bank).toBe(8);
    w.cues=[];
    const ru=receiptPanel('ru',w);
    expect(ru.match(/в общую кассу/gi)).toHaveLength(1);
    expect(ru.match(/\+2/g)).toHaveLength(4);
    expect(ru.endsWith('До выкупа ещё 328')).toBe(true);
    expect(receiptPanel('en',w)).toContain('328 left to buy the shop');
    expect(receiptPanel('ru',w,w.sales[0].tick+151)).toBe('');
    play(w,180,w.crew.map(still));
    expect(receiptPanel('ru',w)).toBe('');
    expect(w.bank).toBe(8);
  });

  it.each([false,true])('starts the next niche on the same step when no other work remains, heavy %s',heavy=>{
    const w=voyage(two,223),s=scene(w);
    const b=w.cargo.find(o=>big(o.kind)===heavy)!;
    const next=w.stock.find(o=>big(o.kind)===heavy)!;
    w.cargo=[b];w.stock=[next];w.remaining=2;
    Object.assign(b,{x:s.nets[0],y:MOUTH-.005,vy:1,lastLift:1});
    step(w,two.map(still));
    expect(w.bank).toBe(worth(b.kind));
    expect(w.sales.map(o=>o.id)).toEqual([b.id]);
    expect(w.cargo).toHaveLength(1);
    expect(w.cargo[0]).toMatchObject({...next,born:w.tick});
    expect(w.stock).toHaveLength(0);
    expect(w.remaining).toBe(1);
    expect(w.cues.filter(c=>c.type==='refill')).toHaveLength(1);
    play(w,3*HZ);
    expect(w.cargo.map(o=>o.id)).toEqual([next.id]);
    expect(w.cues.filter(c=>c.type==='refill').length).toBeLessThanOrEqual(1);
  });

  it.each([
    {kind:'safe',leg:2,id:202,x:-3.8,slip:-.41,y:-10.45,diver:-2.69},
    {kind:'dresser',leg:5,id:504,x:0,slip:.34,y:-13.86,diver:-1.32},
    {kind:'gramophone',leg:2,id:231,x:3.15,slip:.34,y:.46,diver:4.42},
  ] as const)('leaves a slightly nudged $kind in the same usable berth with its ring in reach',spec=>{
    const w=voyage(two,3534399286);
    embark(w,spec.leg,spec.leg===2?-1:1,true);
    const b=load({kind:spec.kind,id:spec.id},spec.x,spec.y);
    b.x+=spec.slip;
    w.cargo=[b];w.stock=[];w.remaining=1;
    const d=w.crew[0];
    Object.assign(d,{x:spec.diver,y:spec.y});
    expect(target(w,scene(w),d,still())?.id).toBe(spec.id);
    play(w,7*HZ);
    expect(b.born).toBe(-180);
    expect(b.still).toBe(0);
    expect(b.x).toBeCloseTo(spec.x+spec.slip,1);
    expect(w.cues.some(c=>c.type==='reset')).toBe(false);
    expect(target(w,scene(w),d,still())?.id).toBe(spec.id);
    step(w,[fish,still()]);
    expect(d.hook?.id).toBe(spec.id);
    expect(w.bank).toBe(0);
  });

  it('preserves the original number, stock and price when a motionless load comes home', () => {
    const w = opera(), b = w.cargo[1];
    b.x = -4.4; b.lastLift = 1;
    const id = b.id, price = worth(b.kind);
    play(w, HZ * 5);
    expect(b.still).toBeGreaterThan(4 * HZ);
    play(w, HZ + 10);
    expect(b.id).toBe(id);
    expect(worth(b.kind)).toBe(price);
    expect(length(b, b.home)).toBeLessThan(0.05);
    expect(w.cues.filter(c => c.type === 'reset')).toHaveLength(1);
    expect(w.bank).toBe(0);
  });

  it.each([true,false])('returns a lamp knocked off by a fin without a hook, cradle free %s',clear=>{
    const w=voyage(two,223),b=w.cargo[1];
    const id=b.id;
    play(w,17,[{x:1,y:0},still()]);
    play(w,23,[{x:0,y:-1},still()]);
    step(w,[{x:-1,y:0,stroke:true},still()]);
    play(w,4,[{x:-1,y:0},still()]);
    play(w,935);
    expect(b.lastLift).toBe(-1);
    expect(b.pushed).toBe(1);
    expect(b.y).toBeLessThan(-7);
    expect(b.still).toBeGreaterThan(0);
    const rest=6*HZ-b.still;
    expect(rest).toBeGreaterThan(32);
    play(w,rest-31);
    play(w,30,[clear?{x:0,y:1}:still(),still()]);
    expect(b.still).toBe(6*HZ-1);
    step(w,[still(),still()]);
    expect(length(b,b.rest)).toBeLessThan(.001);
    if(clear)expect(length(b,b.home)).toBeLessThan(.001);
    else{
      expect(length(b,b.home)).toBeGreaterThan(1);
      expect(length(b,w.crew[0])).toBeGreaterThan(1);
    }
    expect(b).toMatchObject({id,kind:'flamingo',still:0,pushed:0,lifted:0,firstLift:-1,rescued:-1});
    expect(w.remaining).toBe(16);
    expect(w.bank).toBe(0);
    play(w,7*HZ);
    expect(w.cues.filter(c=>c.type==='reset')).toHaveLength(1);
  });

  it('keeps the bypass open after the stopper returns', () => {
    const w = opera();
    step(w, [fish, fish]); play(w, 120);
    expect(w.open).toBe(true);
    for (const d of w.crew) free(w, d);
    play(w, 5 * HZ);
    expect(w.open).toBe(true);
    expect(w.cues.filter(c => c.type === 'open')).toHaveLength(1);
    expect(scene(w).walls.some(x => x.style === 'plug')).toBe(false);
  });
});

describe('voyage budget', () => {
  it('preserves unique inventory for 2–4 people and starts with reachable cargo', () => {
    for (let n = 2; n <= 4; n++) for (const seed of [0, 1, 42, 13947]) {
      const w = voyage(Array.from({ length:n }, () => two[0]), seed);
      const all = new Set<number>();
      for (let l = 0; l < 6; l++) for (const direction of [-1, 1] as const) {
        embark(w, l, direction, l > 0);
        const items = [...w.cargo, ...w.stock];
        expect(w.cargo.filter(b => !big(b.kind)).length).toBeGreaterThanOrEqual(n);
        expect(w.cargo.length).toBeLessThanOrEqual(8);
        expect(items.filter(b => big(b.kind))).toHaveLength(2 * n);
        expect(items.filter(b => !big(b.kind))).toHaveLength(6 * n);
        expect(w.cargo[0].id).toBe(w.gateId);
        const layout=scene(w),targets=new Set<string>();
        for(const d of w.crew){
          const goal=target(w,layout,d,still());
          expect(goal).toBeDefined();
          targets.add(goal!.id+'/'+goal!.hand);
          expect(goal!.id===w.gateId).toBe(d.seat===1||d.seat===2);
          expect(w.cargo.every(b=>surface(b,d).distance>=RADIUS)).toBe(true);
        }
        expect(targets.size).toBe(n);
        for (const b of items) all.add(b.id);
      }
      expect(all.size).toBe(48 * n);
      expect(w.goal).toBe(n * 84); expect(w.gold).toBe(n * 94);
    }
    expect(DURATION.reduce((x, y) => x + y, 0)).toBe(24 * 60);
  });

  it('changes the helmsman on ties, abstentions do not vote, and the beacon agrees with the fallback', () => {
    expect(crossing([1,-1,0,0], 0, 4)).toBe(1);
    expect(crossing([1,-1,0,0], 1, 4)).toBe(-1);
    expect(crossing([1,-1,-1,0], 0, 4)).toBe(-1);
    expect(crossing([1,-1,0,0], 2, 4)).toBe(1);
    expect(crossing([0,0], 2, 4)).toBe(crossing([0,0,0,0], 2, 4));
    const a = body(0, 0, 1, 1);
    expect(point(a, 0, 1)).toEqual({ x: 0, y: 1 });
  });
});
