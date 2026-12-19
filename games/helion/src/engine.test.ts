import { describe, expect, it } from 'vitest';
import {
  cap,
  command,
  control,
  create,
  END,
  executable,
  flow,
  HZ,
  light,
  parse,
  price,
  snapshot,
  step,
  totals,
  valuation,
  type Bid,
  type State,
} from './engine';

function game() {
  return create(1, [{ name: 'Ada' }, { name: 'Lin' }, { name: 'Io' }], 'rivals');
}
function pass(s: State, seconds: number) {
  for (let i = 0; i < seconds * HZ; i++) step(s);
}
const energy: Bid = { buyer: 1, seller: 0, station: 0, kind: 'energy', price: 45, amount: 10 };
function bid(s: State, b: Partial<Bid>) {
  command(s, 0, { act: 'offer', bid: { ...energy, ...b } });
}
function accept(s: State) {
  command(s, 1, { act: 'accept', id: s.serial });
}
function site(s: State, id: number, owner: number) {
  s.firms[owner].cash += 2000;
  command(s, owner, { act: 'buy', site: id });
}

describe('Helion · control, orbit geometry and assets', () => {
  it('ignores malformed and third-party commands', () => {
    for (const bad of [
      false,
      null,
      {},
      'toggle',
      { act: 'toggle', site: 12 },
      { act: 'turn', site: 0, aim: -2 },
      { act: 'upgrade', site: 1, item: 'cash' },
      { act: 'offer', bid: { ...energy, seller: 1 } },
      { act: 'offer', bid: { ...energy, amount: 0 } },
      { act: 'offer', bid: { ...energy, price: NaN } },
      { act: 'contract', amount: -20 },
      { act: 'limit', amount: 16 },
      { act: 'counter', id: 1, price: -1 },
    ])
      expect(parse(bad)).toBeNull();
    const s = game();
    command(s, 1, { act: 'toggle', site: 0 });
    command(s, 2, { act: 'offer', bid: energy });
    expect(s.sites[0].open).toBe(false);
    expect(s.offers).toHaveLength(0);
    expect(parse({ act: 'buy', site: 3, cash: 1e6 })).toEqual({ act: 'buy', site: 3 });
  });
  it('replays the tutorial, including the intercept and counterplay', () => {
    const s = game(),
      a = s.sites[0],
      b = s.sites[2];
    command(s, 0, { act: 'toggle', site: 0 });
    command(s, 0, { act: 'turn', site: 0, aim: 1 });
    pass(s, 1);
    expect(s.firms[0].stock).toBeGreaterThan(1);
    const cash = s.firms[0].cash;
    command(s, 0, { act: 'sell', amount: 999 });
    expect(s.firms[0].cash).toBeGreaterThan(cash);
    command(s, 1, { act: 'toggle', site: 2 });
    command(s, 1, { act: 'turn', site: 2, aim: -1 });
    expect(flow(s, a).peers).toBe(1);
    site(s, 7, 0);
    expect(flow(s, b).rate).toBe(0);
    command(s, 1, { act: 'turn', site: 2, aim: 0 });
    expect(flow(s, b).rate).toBeGreaterThan(0);
    expect(flow(s, a).rate).toBe(0);
  });
  it('offers a paid bypass even under a three-ray blockade', () => {
    const s = game(),
      p = s.firms[0];
    for (const id of [11, 6, 7]) site(s, id, 1);
    for (const a of [-1, 0, 1]) expect(flow(s, s.sites[0], a).rate).toBe(0);
    p.cash = 0;
    command(s, 0, { act: 'upgrade', item: 'relay', site: 0 });
    expect(p.cash).toBe(-860);
    expect(valuation(s, 0)).toBeLessThan(0);
    command(s, 0, { act: 'toggle', site: 0 });
    pass(s, 4);
    expect(p.stock).toBeGreaterThan(1);
    expect(s.firms[1].intercepts).toBe(4);
  });
  it('trips before another delivery and opens only when cold', () => {
    const s = game(),
      x = s.sites[0];
    x.heat = 99;
    x.open = true;
    pass(s, 1);
    expect(x.trip).toBe(true);
    command(s, 0, { act: 'toggle', site: 0 });
    expect(x.open).toBe(false);
    pass(s, 31);
    expect(x.open).toBe(false);
    pass(s, 2);
    expect(x.open).toBe(true);
    expect(x.heat).toBe(0);
  });
  it('respects equipment caps and gives shared credit only to the owners', () => {
    const s = game(),
      p = s.firms[0],
      x = s.sites[0];
    p.cash = 20000;
    for (let k = 0; k < 8; k++)
      for (const item of ['battery', 'relay', 'wings', 'cool'] as const)
        command(s, 0, { act: 'upgrade', item, site: 0 });
    expect(cap(p)).toBe(430);
    expect(x.wings).toBe(4);
    expect(x.cool).toBe(3);
    expect(x.relay).toBe(1);
    const sum = totals(s).reduce((a, b) => a + b, 0);
    bid(s, { kind: 'share' });
    accept(s);
    expect(Math.abs(totals(s).reduce((a, b) => a + b, 0) - sum)).toBeLessThanOrEqual(1);
    x.open = true;
    pass(s, 1);
    expect(p.stock).toBeCloseTo(s.firms[1].stock * 3);
  });
});
describe('Helion · trade', () => {
  it('never sends other offers or private activity, old prices cannot settle after counters', () => {
    const s = game(),
      p = s.firms[0];
    p.stock = 23;
    bid(s, {});
    expect(snapshot(s, 2).offers).toEqual([]);
    expect(snapshot(s, 2).firms[1].notice).toBe('');
    expect(snapshot(s, 1).offers).toHaveLength(1);
    command(s, 1, { act: 'counter', id: 1, price: 39 });
    command(s, 1, { act: 'accept', id: 1 });
    command(s, 1, { act: 'accept', id: 2 });
    command(s, 2, { act: 'accept', id: 2 });
    expect(p.stock).toBe(23);
    for (let k = 0; k < 2; k++) command(s, 0, { act: 'accept', id: 2 });
    expect(p.cash).toBe(519);
    expect(p.stock).toBe(13);
    expect(s.firms[1].stock).toBe(10);
    expect(s.firms[1].cash).toBe(441);
  });
  it('revalidates balances and space and expires old bids', () => {
    const s = game();
    bid(s, {});
    expect(executable(s, s.offers[0])).toBe(false);
    s.firms[0].stock = 15;
    s.firms[1].stock = 79;
    accept(s);
    expect(s.firms[0].cash).toBe(480);
    s.firms[1].stock = 0;
    pass(s, 30);
    accept(s);
    expect(s.offers).toHaveLength(0);
    expect(s.firms[0].stock).toBe(15);
  });
  it('never transfers a home, temporarily leases control, then restores it', () => {
    const s = game();
    bid(s, { kind: 'station' });
    expect(s.offers).toHaveLength(0);
    bid(s, { kind: 'lease' });
    accept(s);
    expect(control(s.sites[0])).toBe(1);
    command(s, 1, { act: 'toggle', site: 0 });
    pass(s, 6);
    expect(s.firms[1].stock).toBeGreaterThan(0);
    expect(s.firms[0].stock).toBe(0);
    pass(s, 84);
    expect(control(s.sites[0])).toBe(0);
    site(s, 9, 0);
    bid(s, { kind: 'station', station: 9 });
    accept(s);
    expect(s.sites[9].owner).toBe(1);
  });
  it('fixes the exact shade ray, forfeits production and locks the array for 60 s', () => {
    const s = game();
    site(s, 8, 0);
    const x = s.sites[8];
    bid(s, { kind: 'shade', station: 8 });
    command(s, 0, { act: 'turn', site: 8, aim: 1 });
    accept(s);
    expect(x.right).toBe('');
    command(s, 0, { act: 'turn', site: 8, aim: 0 });
    accept(s);
    command(s, 0, { act: 'toggle', site: 8 });
    expect(x.right).toBe('shade');
    expect(x.open).toBe(true);
    expect(flow(s, s.sites[2]).shade).toBe(true);
    pass(s, 59);
    expect(s.firms[0].stock).toBe(0);
    pass(s, 1);
    expect(x.right).toBe('');
    bid(s, { kind: 'sun', station: 8 });
    accept(s);
    expect(x.open).toBe(false);
    expect(flow(s, s.sites[2]).shade).toBe(false);
  });
  it('cannot reset thermal cutout by a shade deal', () => {
    const s = game();
    site(s, 8, 0);
    s.sites[8].heat = 99;
    pass(s, 1);
    bid(s, { kind: 'shade', station: 8 });
    expect(s.sites[8].trip).toBe(true);
    expect(s.offers).toHaveLength(0);
  });
});
describe('Helion · market and endgame', () => {
  it('announces every eclipse and rewards storing energy through its arrival', () => {
    const s = game();
    expect(light(s).next).toBe(260);
    pass(s, 260);
    expect(light(s).eclipse).toBe(true);
    expect(price(s)).toBe(15);
    expect(flow(s, s.sites[0]).rate).toBe(0);
    pass(s, 40);
    expect(light(s).eclipse).toBe(false);
    pass(s, 1430);
    expect(light(s).next).toBe(70);
  });
  it('manual sales depress the price and limit orders clear simultaneously with quota reserve', () => {
    const s = game();
    for (let i = 0; i < 2; i++) {
      s.firms[i].stock = 80;
      command(s, i, { act: 'limit', amount: 5 });
      command(s, i, { act: 'contract', amount: 50 });
    }
    pass(s, 5);
    expect(s.firms[0].cash).toBe(630);
    expect(s.firms[1].cash).toBe(630);
    expect(price(s)).toBe(4);
    expect(s.firms[0].stock).toBe(50);
    command(s, 1, { act: 'sell', amount: 50 });
    pass(s, 115);
    expect(s.firms[0].hits).toBe(1);
    expect(s.firms[0].cash).toBe(1130);
    expect(s.firms[1].miss).toBe(1);
    expect(s.firms[1].cash).toBe(530);
  });
  it('rejects new orders within the lockout and charges the last delivery before settlement', () => {
    const s = game();
    pass(s, 1790);
    command(s, 0, { act: 'contract', amount: 50 });
    pass(s, 1);
    command(s, 1, { act: 'contract', amount: 50 });
    pass(s, 9);
    expect(s.firms[0].miss).toBe(1);
    expect(s.firms[1].miss).toBe(0);
    const end = JSON.stringify(s);
    step(s);
    command(s, 1, { act: 'toggle', site: 2 });
    expect(s.tick).toBe(END);
    expect(JSON.stringify(s)).toBe(end);
  });
  it.each(['crew', 'pairs', 'rivals'] as const)(
    'runs all player counts to settlement in %s with deterministic restoration',
    (mode) => {
      for (let n = 2; n <= 6; n++) {
        if (mode === 'pairs' && n % 2) continue;
        const s = create(
          267 + n,
          Array.from({ length: n }, (_, i) => ({
            name: 'P' + i,
            bot: i === 0 ? undefined : i % 3 === 0 ? 'easy' : i % 3 === 1 ? 'hard' : 'normal',
          })),
          mode,
        );
        pass(s, 842);
        const resume = JSON.parse(JSON.stringify(s)) as State;
        pass(s, 958);
        pass(resume, 958);
        expect(s).toEqual(resume);
        expect(s.tick).toBe(END);
        for (const p of s.firms.slice(1)) expect(p.made).toBeGreaterThan(50);
        expect(Math.max(...s.firms.map((_, j) => valuation(s, j)))).toBeGreaterThan(valuation(s, 0));
        if (mode === 'crew' && n > 2) expect(totals(s)[1]).toBe(totals(s)[2]);
        if (mode === 'pairs' && n >= 4) expect(totals(s)[0]).toBe(totals(s)[2]);
      }
    },
  );
});
