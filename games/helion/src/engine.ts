// One tick is 100 ms. All money and transfers settle on the server.
export type Mode = 'rivals' | 'crew' | 'pairs';
export type Pilot = { name: string; bot?: 'easy' | 'normal' | 'hard' };
export const HZ = 10,
  END = 1800 * HZ;
export const colours = ['#68edff', '#ff8668', '#bbadff', '#92e8a4', '#ffcb51', '#f596d6'];
export type Company = Pilot & {
  team: number;
  cash: number;
  stock: number;
  battery: number;
  quota: number;
  due: number;
  premium: number;
  hits: number;
  miss: number;
  notice: string;
  at: number;
  sent: number;
  traded: number;
  made: number;
  earned: number;
  limit: number;
  intercepts: number;
};
export type Station = {
  id: number;
  owner: number;
  home: boolean;
  open: boolean;
  aim: number;
  wings: number;
  cool: number;
  relay: number;
  heat: number;
  trip: boolean;
  lease: number;
  until: number;
  share: number;
  right: 'shade' | 'sun' | '';
  client: number;
  expires: number;
  spent: number;
};
export type Good = 'energy' | 'station' | 'share' | 'sun' | 'shade' | 'lease';
export type Bid = {
  kind: Good;
  station: number;
  seller: number;
  buyer: number;
  price: number;
  amount: number;
};
export type Offer = Bid & { ray: number; id: number; by: number; to: number; expires: number };
export type State = {
  mode: Mode;
  seed: number;
  tick: number;
  firms: Company[];
  sites: Station[];
  offers: Offer[];
  serial: number;
  surplus: number;
  offset: number;
};
const items = ['wings', 'cool', 'battery', 'relay'] as const;
export type Item = (typeof items)[number];
export type Command =
  | { act: 'turn'; site: number; aim: number }
  | { act: 'toggle' | 'buy'; site: number }
  | { act: 'upgrade'; site: number; item: Item }
  | { act: 'sell' | 'contract' | 'limit'; amount: number }
  | { act: 'offer'; bid: Bid }
  | { act: 'accept' | 'cancel'; id: number }
  | { act: 'counter'; id: number; price: number };

function valid(x: unknown, max: number, min = 0): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
}
const record = (o: unknown): o is Record<string, unknown> =>
  !!o && typeof o === 'object' && !Array.isArray(o);
export function parse(raw: unknown): Command | null {
  if (!record(raw)) return null;
  const { act, site, item, aim, amount, id, price, bid } = raw;
  switch (act) {
    case 'toggle':
    case 'buy':
      return valid(site, 11) ? { act, site } : null;
    case 'turn':
      return valid(site, 11) && valid(aim, 1, -1) ? { act, site, aim } : null;
    case 'upgrade':
      return valid(site, 11) && items.some((x) => x === item) ? { act, site, item: item as Item } : null;
    case 'limit':
      return valid(amount, 15) ? { act, amount } : null;
    case 'sell':
    case 'contract':
      return valid(amount, 1000, 1) ? { act, amount } : null;
    case 'accept':
    case 'cancel':
      return valid(id, 1e8, 1) ? { act, id } : null;
    case 'counter':
      return valid(id, 1e8, 1) && valid(price, 5000) ? { act, id, price } : null;
    case 'offer': {
      if (!record(bid)) return null;
      const { kind, station, seller, buyer, price: p, amount: q } = bid;
      if (
        !['energy', 'station', 'share', 'sun', 'shade', 'lease'].some((x) => x === kind) ||
        !valid(station, 11) ||
        !valid(seller, 5) ||
        !valid(buyer, 5) ||
        buyer === seller ||
        !valid(p, 5000) ||
        !valid(q, 150, 1)
      )
        return null;
      return { act, bid: { kind: kind as Good, station, seller, buyer, price: p, amount: q } };
    }
    default:
      return null;
  }
}
export const slot = (s: Station) => (s.id + s.aim + 6) % 6;
export const control = (s: Station) => (s.lease >= 0 ? s.lease : s.owner);
export function create(seed: number, roster: Pilot[], mode: Mode): State {
  const firms = roster.map((p, i) => ({
    ...p,
    team: mode === 'rivals' ? i : mode === 'crew' ? Number(!!p.bot) : i % 2,
    cash: 480,
    stock: 0,
    battery: 0,
    quota: 0,
    due: 0,
    premium: 0,
    hits: 0,
    miss: 0,
    notice: '',
    at: -99,
    sent: -999,
    traded: 0,
    made: 0,
    earned: 0,
    limit: 0,
    intercepts: 0,
  }));
  const sites: Station[] = Array.from({ length: 12 }, (_, id) => ({
    id,
    owner: -1,
    home: false,
    open: false,
    aim: 0,
    wings: 1,
    cool: 0,
    relay: 0,
    heat: 0,
    trip: false,
    lease: -1,
    until: 0,
    share: -1,
    right: '',
    client: -1,
    expires: 0,
    spent: 0,
  }));
  roster.forEach((_, i) =>
    Object.assign(sites[Math.floor((i * 6) / roster.length)], { owner: i, home: true }),
  );
  return {
    mode,
    seed: seed >>> 0,
    tick: 0,
    firms,
    sites,
    offers: [],
    serial: 0,
    surplus: 0,
    offset: seed % 6,
  };
}
export const snapshot = (s: State, me: number): State => ({
  ...s,
  seed: 0,
  offers: s.offers.filter((o) => o.by === me || o.to === me),
  firms: s.firms.map((f, i) => (i === me ? f : { ...f, notice: '', at: -99, sent: 0 })),
});
export const cap = (p: Company) => 80 + p.battery * 70;
export const count = (s: State, i: number) => s.sites.filter((x) => x.owner === i).length;
export const permit = (s: State) => Math.min(6, Math.ceil(12 / s.firms.length) + 1);
export function cost(s: State, i: number, x: Station) {
  return (x.id >= 6 ? 1150 : 695) + Math.max(0, count(s, i) - 1) * 390;
}
export function upgrade(p: Company, x: Station, k: Item) {
  switch (k) {
    case 'battery':
      return p.battery >= 5 ? 0 : 280 + p.battery * 280;
    case 'wings':
      return x.wings >= 4 ? 0 : 400 * x.wings;
    case 'cool':
      return x.cool >= 3 ? 0 : 305 * (1 + x.cool);
    case 'relay':
      return x.id >= 6 || x.relay ? 0 : 740;
  }
}
// The last 40s of each five-minute orbit, 70s before final settlement.
export function light(s: State) {
  const sec = Math.floor(Math.min(END - 1, s.tick) / HZ),
    orbit = Math.floor(sec / 300),
    age = sec % 300,
    dark = orbit === 5 ? 230 : 260;
  return {
    orbit,
    age,
    eclipse: age >= dark,
    next: age < dark ? dark - age : 300 - age,
    hot: (s.offset + Math.floor(sec / 45)) % 6,
  };
}
export function price(s: State) {
  const { eclipse, age } = light(s);
  return Math.max(2, Math.round((eclipse ? 15 : age >= 200 ? 9 : age >= 100 ? 7 : 5) - s.surplus));
}
export function contract(s: State) {
  const due = (Math.floor(s.tick / (120 * HZ)) + 1) * 120 * HZ;
  return {
    due,
    seconds: Math.ceil((due - s.tick) / HZ),
    rate: (due % (300 * HZ) === 0 ? 15 : 10) + Math.floor(s.tick / (600 * HZ)),
  };
}
export function valuation(s: State, i: number) {
  const p = s.firms[i];
  const hardware =
    s.sites.reduce(
      (v, x) => v + x.spent * ((x.owner === i ? (x.share < 0 ? 1 : 0.75) : 0) + (x.share === i ? 0.25 : 0)),
      0,
    ) +
    140 * p.battery * (p.battery + 1);
  return Math.round(p.cash + p.stock * 3 + hardware * 0.65);
}
export function totals(s: State) {
  const values = s.firms.map((_, i) => valuation(s, i));
  return s.firms.map((p) => s.firms.reduce((v, f, i) => v + (f.team === p.team ? values[i] : 0), 0));
}
export function flow(s: State, x: Station, aim = x.aim) {
  const sun = light(s),
    ray = (x.id + aim + 6) % 6;
  let near = 0,
    far = 0;
  for (const y of s.sites) {
    if (y === x || !y.open || slot(y) !== ray) continue;
    if (y.id >= 6) near++;
    else far++;
  }
  const shade = x.id < 6 && near > 0;
  const rate =
    sun.eclipse || x.right === 'shade'
      ? 0
      : (x.wings * 0.6 + 0.32) *
        (ray === sun.hot ? 1.7 : 1) *
        (aim === 0 ? 1 : 0.9) *
        (x.id >= 6 ? 1 / (1 + near) : (shade ? (x.relay ? 0.68 : 0) : 1) / (1 + far));
  return { rate, shade, ray, peers: x.id >= 6 ? near : far, blocked: x.id >= 6 ? far : 0 };
}
function tell(s: State, i: number, msg: string) {
  if (s.firms[i]) {
    s.firms[i].notice = msg;
    s.firms[i].at = s.tick;
  }
}
function account(s: State, i: number, q: number) {
  const p = s.firms[i],
    overflow = Math.max(0, p.stock + q - cap(p));
  p.made += q;
  p.stock += q - overflow;
  p.cash += overflow * 1.5;
}
function available(s: State, o: Bid, settle: boolean) {
  const b = s.firms[o.buyer],
    p = s.firms[o.seller],
    x = s.sites[o.station];
  if (!b || !p || !x || o.seller === o.buyer || (settle && b.cash < o.price)) return false;
  switch (o.kind) {
    case 'energy':
      return !settle || (p.stock >= o.amount && cap(b) - b.stock >= o.amount);
    case 'share':
      return x.owner === o.seller && x.share < 0;
    case 'station':
      return (
        x.owner === o.seller &&
        !x.home &&
        x.lease < 0 &&
        !x.right &&
        x.share !== o.buyer &&
        count(s, o.buyer) < permit(s)
      );
    case 'lease':
      return x.owner === o.seller && x.lease < 0 && !x.right;
    case 'shade':
    case 'sun':
      return (
        !x.trip &&
        (!('ray' in o) || slot(x) === o.ray) &&
        x.owner === o.seller &&
        x.lease < 0 &&
        !x.right &&
        x.id >= 6
      );
  }
}
export function executable(s: State, o: Bid) {
  return available(s, o, true);
}
function transact(s: State, o: Offer) {
  const a = s.firms[o.seller],
    b = s.firms[o.buyer],
    x = s.sites[o.station];
  a.cash += o.price;
  b.cash -= o.price;
  a.traded++;
  b.traded++;
  switch (o.kind) {
    case 'energy':
      a.stock -= o.amount;
      b.stock += o.amount;
      break;
    case 'share':
      x.share = o.buyer;
      break;
    case 'station':
      x.owner = o.buyer;
      break;
    case 'lease':
      x.until = s.tick + 90 * HZ;
      x.lease = o.buyer;
      break;
    case 'sun':
    case 'shade':
      x.right = o.kind;
      x.client = o.buyer;
      x.expires = s.tick + 60 * HZ;
      x.open = o.kind === 'shade';
      break;
  }
  tell(s, o.by, 'deal');
  tell(s, o.to, 'deal');
  s.offers = s.offers.filter((q) => q.id !== o.id && available(s, q, false));
}
export function command(s: State, i: number, c: Command) {
  const p = s.firms[i];
  if (!p || s.tick >= END) return;
  if (c.act === 'offer') {
    const b = c.bid;
    if (i !== b.buyer && i !== b.seller) return;
    if (
      !available(s, b, false) ||
      s.tick - p.sent < 3 * HZ ||
      s.offers.some((o) => o.by === i && o.to === (i === b.buyer ? b.seller : b.buyer))
    )
      return tell(s, i, 'busy');
    p.sent = s.tick;
    const to = i === b.buyer ? b.seller : b.buyer;
    s.offers.push({
      ...b,
      ray: slot(s.sites[b.station]),
      id: ++s.serial,
      by: i,
      to,
      expires: s.tick + 30 * HZ,
    });
    tell(s, to, 'offer');
    tell(s, i, 'sent');
    return;
  }
  if ('id' in c) {
    const o = s.offers.find((q) => q.id === c.id);
    if (!o || o.expires <= s.tick) return tell(s, i, 'expired');
    if (c.act === 'cancel') {
      if (i !== o.to && i !== o.by) return;
      s.offers = s.offers.filter((q) => q !== o);
      tell(s, o.to === i ? o.by : o.to, 'declined');
      return;
    }
    if (o.to !== i) return;
    if (c.act === 'counter') {
      if (s.tick - p.sent < 2 * HZ) return tell(s, i, 'busy');
      p.sent = s.tick;
      o.price = c.price;
      o.to = o.by;
      o.by = i;
      o.id = ++s.serial;
      o.expires = s.tick + 30 * HZ;
      tell(s, o.to, 'counter');
      tell(s, i, 'sent');
      return;
    }
    if (!executable(s, o)) return tell(s, i, 'funds');
    transact(s, o);
    return;
  }
  if (c.act === 'limit') {
    p.limit = c.amount;
    return tell(s, i, 'limit');
  }
  if (c.act === 'sell') {
    const amount = Math.min(Math.floor(p.stock), c.amount);
    if (!amount) return tell(s, i, 'empty');
    const proceeds = price(s) * amount;
    p.stock -= amount;
    p.cash += proceeds;
    p.earned += proceeds;
    s.surplus = Math.min(9, s.surplus + amount / (24 * s.firms.length));
    tell(s, i, 'sold');
    return;
  }
  if (c.act === 'contract') {
    const d = contract(s);
    if (p.quota || d.seconds < 10 || ![50, 100, 200, 350].includes(c.amount) || cap(p) < c.amount)
      return tell(s, i, 'invalid');
    p.quota = c.amount;
    p.due = d.due;
    p.premium = d.rate;
    return tell(s, i, 'signed');
  }
  if (!('site' in c)) return;
  const x = s.sites[c.site];
  if (!x) return;
  if (c.act === 'buy') {
    const bill = cost(s, i, x);
    if (x.owner !== -1 || count(s, i) >= permit(s) || p.cash < bill) return tell(s, i, 'funds');
    p.cash -= bill;
    x.owner = i;
    x.spent = bill;
    x.open = true;
    tell(s, i, 'built');
    return;
  }
  if (c.act === 'upgrade') {
    const bill = upgrade(p, x, c.item);
    const credit = x.home && c.item === 'relay' && bill > p.cash;
    if (x.owner !== i || x.lease >= 0 || !bill || (p.cash < bill && !credit)) return tell(s, i, 'funds');
    p.cash -= bill + (credit ? 120 : 0);
    if (c.item === 'battery') p.battery++;
    else {
      x[c.item]++;
      x.spent += bill;
    }
    tell(s, i, 'built');
    return;
  }
  if (control(x) !== i) return tell(s, i, 'denied');
  if (x.right) return tell(s, i, 'locked');
  if (x.trip) return tell(s, i, 'hot');
  if (c.act === 'toggle') x.open = !x.open;
  else if (c.act === 'turn') x.aim = c.aim;
}
function random(s: State) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}
function bot(s: State, i: number) {
  const p = s.firms[i],
    level = p.bot === 'easy' ? 0 : p.bot === 'normal' ? 1 : 2;
  const act = (c: Command) => command(s, i, c);
  const o = s.offers.find((q) => q.to === i);
  if (o && o.expires - s.tick < 28 * HZ) {
    const x = s.sites[o.station],
      left = (END - s.tick) / HZ;
    const output = (x.wings * 0.6 + 0.32) * 0.65 * 5 * (x.share < 0 ? 1 : 0.75);
    const station = x.spent * 0.65 * (x.share < 0 ? 1 : 0.75) + Math.min(2200, left * output);
    const f =
      o.kind === 'energy'
        ? o.amount * price(s)
        : o.kind === 'station'
          ? station
          : o.kind === 'share'
            ? Math.min(5000, station * 0.25)
            : o.kind === 'lease'
              ? Math.min(left, 90) * output
              : Math.min(left, 60) * output;
    if (
      o.buyer === i &&
      (o.kind === 'shade' ||
        o.kind === 'sun' ||
        (o.kind === 'lease' && (!flow(s, x).rate || x.trip || x.heat > 70)) ||
        (o.kind === 'energy' && p.quota <= p.stock))
    ) {
      act({ act: 'cancel', id: o.id });
      return;
    }
    const fair = o.buyer === i ? o.price <= f * 0.93 : o.price >= f * 1.07;
    if (executable(s, o) && fair) act({ act: 'accept', id: o.id });
    else if (Math.abs(o.price - f) / Math.max(f, 1) < 0.45 && o.price !== Math.round(f) && f <= 5000)
      act({ act: 'counter', id: o.id, price: Math.min(5000, Math.round(f)) });
    else act({ act: 'cancel', id: o.id });
  }
  const sun = light(s),
    mine = s.sites.filter((x) => control(x) === i),
    mineOwned = mine.filter((x) => x.owner === i);
  for (const x of mine) {
    if (x.trip || x.right) continue;
    if (x.home && !x.relay && [-1, 0, 1].every((a) => flow(s, x, a).shade))
      act({ act: 'upgrade', site: x.id, item: 'relay' });
    const target = [x.aim, -1, 0, 1].sort((a, b) => {
      const weight = (a: number) => {
        const f = flow(s, x, a);
        return f.rate + f.blocked * level * 0.17;
      };
      return weight(b) - weight(a);
    })[0];
    if (x.aim !== target && level > 0) act({ act: 'turn', site: x.id, aim: target });
    const want = x.open ? x.heat < 97 - level * 5 && !sun.eclipse : x.heat < 35 + level * 5 && !sun.eclipse;
    if (x.open !== want) act({ act: 'toggle', site: x.id });
  }
  const deadline = contract(s);
  if (level && deadline.seconds > 80 && p.quota === 0 && s.tick > 40 * HZ) {
    const qty = [350, 200, 100, 50].find(
      (q) => q <= cap(p) && q <= mine.reduce((a, x) => a + x.wings * 0.47, 0) * deadline.seconds + p.stock,
    );
    if (qty) act({ act: 'contract', amount: qty });
  }
  if ((p.stock > cap(p) * 0.75 || price(s) >= 9 || s.tick > END - 12 * HZ) && p.stock >= p.quota + 5) {
    act({ act: 'sell', amount: Math.floor(p.stock - p.quota) });
  }
  if (level && s.tick % (115 * HZ) < 5 * HZ && p.stock >= 30 && s.tick > 100 * HZ && random(s) < 0.6) {
    const target = s.firms.findIndex((f, j) => !f.bot && j !== i && cap(f) - f.stock >= 30);
    if (target >= 0)
      act({
        act: 'offer',
        bid: {
          buyer: target,
          seller: i,
          price: p.team === s.firms[target].team ? 0 : price(s) * 27,
          amount: 30,
          station: 0,
          kind: 'energy',
        },
      });
  }
  if (s.tick > END - 170 * HZ || p.cash < 270 || !mineOwned.length) return;
  const x = mineOwned[Math.floor(random(s) * mineOwned.length)];
  const free = s.sites.filter((y) => y.owner < 0 && cost(s, i, y) <= p.cash);
  const best = free.sort((a, b) => flow(s, b).rate - flow(s, a).rate)[0];
  if (best && count(s, i) < permit(s) && random(s) < 0.42) {
    act({ act: 'buy', site: best.id });
    return;
  }
  const items: Item[] =
    x.heat > 65 ? ['cool', 'battery', 'wings', 'relay'] : ['battery', 'wings', 'relay', 'cool'];
  const item = items.find((k) => {
    const bill = upgrade(p, x, k);
    return (
      bill &&
      bill <= p.cash &&
      (k !== 'battery' || p.battery < mine.length + level) &&
      (k !== 'wings' || x.wings < x.cool + 2)
    );
  });
  if (item) act({ act: 'upgrade', site: x.id, item });
}
export function step(s: State) {
  if (s.tick >= END) return;
  s.tick++;
  if (s.tick % HZ) return;
  s.offers = s.offers.filter((o) => o.expires > s.tick);
  s.surplus = Math.max(0, s.surplus - 0.045);
  const sun = light(s);
  for (const x of s.sites) {
    if (x.lease >= 0 && s.tick >= x.until) x.lease = -1;
    if (x.right && s.tick >= x.expires) {
      x.right = '';
      x.client = -1;
    }
    if (x.owner < 0) continue;
    const f = flow(s, x);
    if (x.open && f.rate > 0) {
      if (f.blocked) s.firms[control(x)].intercepts++;
      const q = f.rate * (x.share < 0 ? 1 : 0.75);
      account(s, control(x), q);
      if (x.share >= 0) account(s, x.share, f.rate * 0.25);
      x.heat = Math.min(100, x.heat + 1.05 + f.rate * 0.92 - x.cool * 0.56);
      if (x.heat >= 100) {
        x.trip = true;
        x.open = false;
        tell(s, control(x), 'hot');
      }
    } else {
      x.heat = Math.max(0, x.heat - 3.1 - x.cool * 1.6);
      if (x.heat <= 0 && x.trip) {
        x.trip = false;
        x.open = true;
        tell(s, control(x), 'ready');
      }
    }
  }
  s.firms.forEach((p, i) => {
    if (p.quota && s.tick >= p.due) {
      const q = Math.min(Math.floor(p.stock), p.quota),
        debt = p.quota - q;
      p.cash += q * p.premium - debt * 6;
      p.stock -= q;
      p.quota = 0;
      if (debt) {
        p.miss++;
        tell(s, i, 'miss');
      } else {
        p.hits++;
        tell(s, i, 'paid');
      }
    }
  });
  // Settle simultaneous limit orders at the same opening price, then apply their market impact.
  const opening = price(s);
  if (s.tick % (5 * HZ) === 0)
    for (const p of s.firms) {
      const qty = Math.floor(p.stock - p.quota);
      if (p.limit > 0 && opening >= p.limit && qty > 0) {
        p.cash += qty * opening;
        p.earned += qty * opening;
        p.stock -= qty;
        s.surplus = Math.min(9, s.surplus + qty / (24 * s.firms.length));
      }
    }
  if (s.tick === END) return;
  for (let j = 0; j < s.firms.length; j++) {
    const i = (j + sun.hot) % s.firms.length,
      p = s.firms[i],
      wait = p.bot === 'easy' ? 13 : p.bot === 'hard' ? 3 : 7;
    if (p.bot && (s.tick / HZ + i) % wait === 0) bot(s, i);
  }
}
