import { describe, it, expect } from 'vitest';
import {
  capacity,
  capital,
  command,
  create,
  step,
  totals,
  snapshot,
  parse,
  near,
  showValue,
  royalties,
  HZ,
  FINALE,
  END,
  X,
  Y,
  type State,
  type Mode,
  type Pilot,
  type Command,
} from './engine';
const fresh = (mode: Mode = 'rivals') =>
  create(31, [{ name: 'Ada' }, { name: 'Vega' }, { name: 'Lupo' }, { name: 'Mira' }], mode);
const run = (s: State, n: number) => {
  for (let j = 0; j < n; j++) step(s);
};
const own = (s: State, id: number, at: number) => {
  const p = s.players[id];
  p.x = X(at);
  p.y = Y(at);
  p.target = at;
  p.cash += s.sites[at].price;
  command(s, id, { act: 'buy' });
  expect(s.sites[at].owner).toBe(id);
};
const offer: Command = { act: 'offer', to: 1, site: 12, units: 1, price: 200, buy: false };
describe('Revel · parade and ticket office', () => {
  it('traverses a full street, can reverse, and cannot reach an adjacent box office early', () => {
    const s = fresh(),
      p = s.players[0];
    command(s, 0, { act: 'play' });
    expect(p.crowd).toBe(16);
    command(s, 0, { act: 'go', at: 13 });
    run(s, 20);
    command(s, 0, { act: 'show' });
    expect(p.shows).toBe(0);
    command(s, 0, { act: 'go', at: 12 });
    run(s, 20);
    expect(near(p, 12)).toBe(0);
    command(s, 0, { act: 'go', at: 13 });
    run(s, 40);
    expect(near(p, 13)).toBe(0);
    command(s, 0, { act: 'show' });
    expect(p.cash).toBe(610);
    expect(p.shows).toBe(1);
    p.crowd = 40;
    command(s, 0, { act: 'show' });
    expect(p.shows).toBe(1);
    run(s, 75 * HZ);
    command(s, 0, { act: 'show' });
    expect(p.shows).toBe(2);
  });
  it('blocks playing during a sprint and protects a parade briefly after interception', () => {
    const s = fresh(),
      [p, q] = s.players;
    command(s, 0, { act: 'dash' });
    command(s, 0, { act: 'play' });
    expect(p.crowd).toBe(0);
    run(s, 55);
    q.x = 2;
    q.y = 2;
    q.target = 13;
    q.crowd = 72;
    run(s, 25);
    command(s, 0, { act: 'play' });
    expect(p.stolen).toBe(16);
    expect(q.crowd).toBe(56);
    command(s, 1, { act: 'stop' });
    run(s, 45);
    command(s, 0, { act: 'play' });
    expect(p.stolen).toBe(16);
    expect(q.crowd).toBe(56);
  });
  it('shares a duet, exempts a teammate from interception, and totals by seat', () => {
    const s = fresh('pairs'),
      [p, , q] = s.players;
    q.x = p.x;
    q.y = p.y;
    q.crowd = 44;
    q.trail = Array.from({ length: 6 }, () => [2, 2]);
    command(s, 0, { act: 'play' });
    expect(p.stolen).toBe(0);
    command(s, 0, { act: 'show' });
    expect(q.cash).toBeGreaterThan(450);
    expect(totals(s)[0]).toBe(totals(s)[2]);
    expect(totals(s)[0]).toBe(900 + p.gross);
  });
  it('unlocks tiers over time, refuses a fourth purchase and raises crowd capacity', () => {
    const s = fresh(),
      p = s.players[0];
    own(s, 0, 11);
    p.cash = 10000;
    command(s, 0, { act: 'upgrade', at: 1 });
    command(s, 0, { act: 'upgrade', at: 1 });
    expect(p.gear[1]).toBe(1);
    run(s, 420 * HZ);
    command(s, 0, { act: 'upgrade', at: 1 });
    expect(p.gear[1]).toBe(2);
    run(s, 600 * HZ);
    command(s, 0, { act: 'upgrade', at: 1 });
    command(s, 0, { act: 'upgrade', at: 1 });
    expect(capacity(p)).toBe(144);
    expect(p.cash).toBe(5440);
  });
  it('keeps mobile stages free of shop rent and charges music fees even if switched just before the show', () => {
    const s = fresh(),
      [p, q, r] = s.players;
    own(s, 1, 0);
    own(s, 2, 11);
    p.x = 1;
    p.y = 2;
    p.gear[2] = 1;
    p.crowd = 60;
    command(s, 0, { act: 'tune', at: 1 });
    const expected = royalties(s, p);
    command(s, 0, { act: 'show' });
    expect(q.royalties).toBe(expected);
    expect(expected).toBe(38);
    expect(r.royalties).toBe(0);
    expect(p.cash).toBe(450 + p.gross - 38);
  });
  it('fireworks lose money on a small audience, doubling a full house can win', () => {
    const s = fresh(),
      p = s.players[0],
      v = s.sites[12];
    run(s, FINALE);
    p.cash = 600;
    p.crowd = 10;
    expect(showValue(s, p, v, true).net).toBeLessThan(showValue(s, p, v).net);
    p.crowd = 90;
    expect(showValue(s, p, v, true).net).toBeGreaterThan(showValue(s, p, v).net);
    command(s, 0, { act: 'gala' });
    expect(p.cash).toBe(1260);
  });
});
describe('Revel · contracts', () => {
  it('subtracts principal and interest from capital, including unsettled debt at closing', () => {
    const s = fresh(),
      p = s.players[0];
    command(s, 0, { act: 'loan' });
    command(s, 0, { act: 'loan' });
    expect(capital(s, p)).toBe(250);
    expect(p.cash).toBe(2450);
    command(s, 0, { act: 'repay' });
    expect(p.cash).toBe(250);
    expect(p.debt).toBe(0);
    command(s, 0, { act: 'loan' });
    run(s, END);
    expect(totals(s)[0]).toBe(50);
  });
  it('trades a time-limited music licence for an equity stake, privately and once', () => {
    const s = fresh();
    own(s, 0, 0);
    own(s, 1, 13);
    const q = s.players[1];
    q.tune = 1;
    const bid = { ...offer, site: 0, units: 0, price: 0, swap: 13 };
    expect(parse(bid)).toEqual(bid);
    command(s, 0, bid);
    expect(snapshot(s, 2).bids).toEqual([]);
    expect(snapshot(s, 1).bids).toHaveLength(1);
    command(s, 2, { act: 'yes', at: 1 });
    expect(royalties(s, q)).toBe(38);
    command(s, 1, { act: 'yes', at: 1 });
    command(s, 1, { act: 'yes', at: 1 });
    expect(royalties(s, q)).toBe(0);
    expect(s.sites[13].shares).toEqual([1, 3, 0, 0]);
    run(s, 180 * HZ);
    expect(royalties(s, q)).toBe(38);
  });
  it('replaces an offer with a counter and prevents double-selling a majority', () => {
    const s = fresh();
    own(s, 0, 12);
    command(s, 0, offer);
    command(s, 1, { ...offer, to: 0, buy: true, units: 3, price: 350 });
    expect(s.bids.map((b) => b.id)).toEqual([2]);
    command(s, 0, { act: 'yes', at: 2 });
    expect(s.sites[12].owner).toBe(1);
    expect(s.players[1].cash).toBe(100);
    expect(s.players[0].cash).toBe(800);
    run(s, 20);
    command(s, 1, { ...offer, to: 2, units: 3 });
    run(s, 20);
    command(s, 1, { ...offer, to: 3, units: 3 });
    command(s, 2, { act: 'yes', at: 3 });
    command(s, 3, { act: 'yes', at: 4 });
    expect(s.sites[12].shares).toEqual([1, 0, 3, 0]);
    expect(s.players[3].cash).toBe(450);
  });
  it('rejects stale payments, expired bids, forged payloads and self-sales', () => {
    const s = fresh();
    own(s, 0, 12);
    command(s, 0, { ...offer, to: 0 });
    expect(s.bids).toHaveLength(0);
    command(s, 0, offer);
    s.players[1].cash = 0;
    command(s, 1, { act: 'yes', at: 1 });
    expect(s.players[1].cash).toBe(0);
    run(s, 20);
    command(s, 0, offer);
    run(s, 60 * HZ);
    expect(s.bids).toHaveLength(0);
    for (const c of [
      null,
      {},
      [],
      { act: 'buy', me: 4 },
      { act: 'go', at: 25 },
      { act: 'go', at: 0.5 },
      { ...offer, price: -1 },
      { ...offer, swap: 12 },
      { ...offer, extra: 0 },
      { ...offer, units: 5 },
      { ...offer, price: NaN },
      { ...offer, buy: 0 },
      { act: 'upgrade', at: 3 },
    ])
      expect(parse(c)).toBeNull();
  });
});
describe('Revel · full seasons', () => {
  it.each(['rivals', 'crew', 'pairs'] as Mode[])(
    'runs six seats, resumes from JSON and locks the result in %s',
    (mode) => {
      const roster: Pilot[] = Array.from({ length: 6 }, (_, id) => ({
        name: 'seat' + id,
        bot: id === 0 ? undefined : id % 2 ? 'normal' : 'hard',
      }));
      const s = create(941, roster, mode);
      run(s, 3200);
      const reloaded: State = JSON.parse(JSON.stringify(s));
      run(s, END - 3200);
      run(reloaded, END - 3200);
      expect(s).toEqual(reloaded);
      for (const p of s.players.slice(1)) {
        expect(p.shows).toBeGreaterThan(0);
        expect(p.cash).toBeGreaterThanOrEqual(0);
        expect(p.crowd).toBeLessThanOrEqual(capacity(p));
      }
      if (mode === 'pairs')
        expect(totals(s)[0]).toBe(
          capital(s, s.players[0]) + capital(s, s.players[2]) + capital(s, s.players[4]),
        );
      else expect(Math.max(...totals(s))).toBeGreaterThan(totals(s)[0]);
      command(s, 0, { act: 'loan' });
      step(s);
      expect(s).toEqual(reloaded);
    },
  );
});
describe('Revel · headliner', () => {
  it('doubles exactly the first matching house. Cash prediction includes the royalty and duet', () => {
    const s = fresh('pairs'),
      p = s.players[0],
      ally = s.players[2],
      v = s.sites[s.star];
    own(s, 1, v.id);
    own(s, 3, [0, 10, 17][s.festival - 1]);
    p.x = ally.x = X(v.id);
    p.y = ally.y = Y(v.id);
    ally.crowd = 40;
    p.crowd = 49;
    p.tune = s.festival;
    expect(showValue(s, p, v).star).toBe(false);
    p.crowd = 50;
    p.tune = 0;
    expect(showValue(s, p, v).star).toBe(false);
    p.tune = s.festival;
    const box = showValue(s, p, v);
    expect(box.star).toBe(true);
    command(s, 0, { act: 'show' });
    expect(s.star).toBe(-1);
    expect(p.cash - 450).toBe(box.net);
    expect(ally.cash - 450).toBe(box.cut);
    expect(s.players[1].royalties).toBe(box.rent);
    expect(s.players[3].royalties).toBe(box.license);
    p.crowd = 100;
    expect(showValue(s, p, v).star).toBe(false);
    run(s, 120 * HZ);
    expect(s.star).toBe(15);
  });
  it('bots seek the headliner without a scripted win', () => {
    const s = create(71, [{ name: 'Ada' }, { name: 'Vega', bot: 'normal' }], 'rivals');
    let earned = 0;
    for (let j = 0; j < END; j++) {
      const before = s.star;
      step(s);
      if (before >= 0 && s.star === -1) earned++;
    }
    expect(earned).toBeGreaterThan(0);
  });
});
