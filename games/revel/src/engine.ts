// Distances are measured in city blocks. All simulation time is integer ticks.
export const HZ = 10,
  END = 1800 * HZ,
  FINALE = 1500 * HZ;
export const colors = ['#ffbd50', '#4cebe5', '#ff749b', '#a497ff', '#90e455', '#72c5ff'];
export const X = (i: number) => i % 5,
  Y = (i: number) => Math.floor(i / 5);
export type Mode = 'rivals' | 'crew' | 'pairs';
export type Pilot = { name: string; bot?: 'easy' | 'normal' | 'hard' };
export type Player = Pilot & {
  id: number;
  team: number;
  x: number;
  y: number;
  trail: [number, number][];
  crowd: number;
  target: number;
  played: number;
  boost: number;
  gear: number[];
  cash: number;
  tune: number;
  ready: number;
  tired: number;
  guard: number;
  next: number;
  notice: string;
  when: number;
  amount: number;
  shows: number;
  stolen: number;
  royalties: number;
  lastOrder: number;
  gross: number;
  spent: number;
  debt: number;
};
export type Kind = 'theatre' | 'square' | 'workshop' | 'wardrobe' | 'artist' | 'song';
export type Site = {
  id: number;
  kind: Kind;
  owner: number;
  fans: number;
  shares: number[];
  passes: number[];
  price: number;
  fee: number;
  until: number;
  tune: number; // 1..3 or 0
};
export type Bid = {
  id: number;
  from: number;
  to: number;
  site: number;
  units: number;
  price: number;
  buy: boolean;
  until: number;
  swap?: number;
};
export type State = {
  tick: number;
  seed: number;
  mode: Mode;
  players: Player[];
  sites: Site[];
  bids: Bid[];
  nonce: number;
  festival: number;
  star: number;
};
export type Command =
  | { act: 'play' | 'dash' | 'show' | 'gala' | 'buy' | 'stop' | 'loan' | 'repay' }
  | { act: 'go' | 'tune' | 'upgrade' | 'fee' | 'yes' | 'no'; at: number }
  | { act: 'offer'; to: number; site: number; units: number; price: number; buy: boolean; swap?: number };
const index = (x: unknown, max: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max;
export function parse(raw: unknown): Command | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>,
    n = Object.keys(raw).length;
  switch (r.act) {
    case 'play':
    case 'dash':
    case 'show':
    case 'gala':
    case 'buy':
    case 'stop':
    case 'loan':
    case 'repay':
      return n === 1 ? { act: r.act } : null;
    case 'go':
    case 'tune':
    case 'upgrade':
    case 'fee':
    case 'yes':
    case 'no':
      return n === 2 &&
        index(
          r.at,
          r.act === 'go' ? 24 : r.act === 'upgrade' ? 2 : r.act === 'tune' || r.act === 'fee' ? 3 : 1e8,
        )
        ? { act: r.act, at: r.at }
        : null;
    case 'offer':
      return ((n === 6 && !('swap' in r)) || (n === 7 && index(r.swap, 24) && r.swap !== r.site)) &&
        index(r.to, 5) &&
        index(r.site, 24) &&
        index(r.units, 4) &&
        index(r.price, 99999) &&
        typeof r.buy === 'boolean'
        ? {
            act: 'offer',
            to: r.to,
            site: r.site,
            units: r.units,
            price: r.price,
            buy: r.buy,
            ...(typeof r.swap === 'number' ? { swap: r.swap } : {}),
          }
        : null;
    default:
      return null;
  }
}
const kinds: Kind[] = [
  'song',
  'square',
  'theatre',
  'wardrobe',
  'artist',
  'workshop',
  'square',
  'artist',
  'square',
  'theatre',
  'song',
  'wardrobe',
  'square',
  'theatre',
  'workshop',
  'theatre',
  'square',
  'song',
  'square',
  'artist',
  'artist',
  'workshop',
  'theatre',
  'wardrobe',
  'square',
];
const tuneSites = [0, 10, 17];
const starts = [12, 6, 18, 8, 16, 2];
const random = (s: State) => {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
};
export function create(seed: number, roster: Pilot[], mode: Mode): State {
  const s: State = { tick: 0, seed, mode, players: [], sites: [], bids: [], nonce: 0, festival: 1, star: 13 };
  s.players = roster.map((p, id) => ({
    ...p,
    id,
    team: mode === 'rivals' ? id : mode === 'crew' ? Number(!!p.bot) : id % 2,
    x: X(starts[id]),
    y: Y(starts[id]),
    trail: [],
    crowd: 0,
    target: starts[id],
    played: -500,
    boost: 0,
    gear: [0, 0, 0],
    cash: 450,
    tune: 0,
    ready: 0,
    tired: 0,
    guard: 0,
    next: 20 + id * 8,
    notice: '',
    when: -500,
    amount: 0,
    shows: 0,
    stolen: 0,
    royalties: 0,
    lastOrder: -500,
    gross: 0,
    spent: 0,
    debt: 0,
  }));
  s.sites = kinds.map((kind, id) => ({
    id,
    kind,
    owner: -1,
    fans: starts.includes(id) ? 24 : 8 + Math.floor(random(s) * 22),
    price: { song: 3200, theatre: 1800, square: 850, workshop: 1600, wardrobe: 1400, artist: 1200 }[kind],
    fee: 1,
    shares: roster.map(() => 0),
    passes: roster.map(() => 0),
    until: 0,
    tune: tuneSites.indexOf(id) + 1,
  }));
  s.festival = 1 + Math.floor(random(s) * 3);
  return s;
}
export function snapshot(s: State, me: number): State {
  return {
    ...s,
    seed: 0,
    nonce: 0,
    bids: s.bids.filter((b) => b.from === me || b.to === me),
    players: s.players.map((p) =>
      p.id === me ? p : { ...p, next: 0, lastOrder: 0, notice: '', amount: 0, when: -500 },
    ),
  };
}
export function capital(s: State, p: Player) {
  return p.cash - p.debt + s.sites.reduce((v, b) => v + (b.shares[p.id] * b.price) / 4, 0);
}
export function totals(s: State) {
  const sums: number[] = [];
  for (const p of s.players) sums[p.team] = (sums[p.team] ?? 0) + capital(s, p);
  return s.players.map((p) => sums[p.team]);
}
export const near = (p: Player, j: number) => Math.abs(p.x - X(j)) + Math.abs(p.y - Y(j));
export const here = (p: Player) => Math.round(p.x) + 5 * Math.round(p.y);
export const venue = (s: State, p: Player) => (near(p, here(p)) <= 0.24 ? s.sites[here(p)] : undefined);
export const isStage = (v: Site) => v.kind === 'theatre' || v.kind === 'square';
export function arrow(p: Player, dx: number, dy: number) {
  const x = dx > 0 ? Math.floor(p.x) : dx < 0 ? Math.ceil(p.x) : Math.round(p.x);
  const y = dy > 0 ? Math.floor(p.y) : dy < 0 ? Math.ceil(p.y) : Math.round(p.y);
  return Math.min(4, Math.max(0, x + dx)) + 5 * Math.min(4, Math.max(0, y + dy));
}
function say(p: Player, s: State, msg: string, delta = 0) {
  p.when = s.tick;
  p.amount = delta;
  p.notice = msg;
}
export const upgradeKind: Kind[] = ['artist', 'wardrobe', 'workshop'];
export const unlock = (p: Player, k: number) => [0, 420 * HZ, 1020 * HZ, END][p.gear[k]];
export const upgradeCost = (p: Player, j: number) => [260, 1100, 3200][p.gear[j]] ?? Infinity;
export const access = (s: State, p: Player, v: Site) => v.shares[p.id] > 0 || v.passes[p.id] > s.tick;
const tax = (s: State, p: Player, v: Site, base: number) =>
  v.owner < 0 || access(s, p, v) ? 0 : Math.floor(base * [0, 0.12, 0.22, 0.33][v.fee]);
function pay(s: State, v: Site, amount: number) {
  let rest = amount;
  for (const other of s.players) {
    if (other.id === v.owner) continue;
    const c = Math.floor((amount * v.shares[other.id]) / 4);
    other.cash += c;
    other.royalties += c;
    rest -= c;
  }
  if (v.owner >= 0) {
    s.players[v.owner].cash += rest;
    s.players[v.owner].royalties += rest;
  }
}
export const royalties = (s: State, p: Player) =>
  p.tune ? tax(s, p, s.sites[tuneSites[p.tune - 1]], 320) : 0;
export const song = (s: State, p: Player) => (!p.tune ? 0 : p.tune === s.festival ? 2 : 1);
export const capacity = (p: Player) => 90 + p.gear[1] * 18;
export const playWait = (p: Player) => 45 - p.gear[0] * 5;
export const tail = (p: Player) => Math.ceil(p.crowd / 6);
// The five theatres cycle against three melodies. Every pair occurs once per night.
export const billboards = [13, 15, 2, 22, 9];
export const season = 120 * HZ;
export const nextStar = (tick: number) => billboards[(Math.floor(tick / season) + 1) % billboards.length];
export function showValue(s: State, p: Player, v: Site, gala = false) {
  const ally = s.players.find(
    (q) => q.id !== p.id && q.team === p.team && near(q, v.id) < 0.32 && q.crowd >= 10,
  );
  const seats = p.crowd + (ally ? Math.ceil(ally.crowd * 0.4) : 0);
  const star = v.id === s.star && p.crowd >= 50 && p.tune === s.festival;
  const gross = Math.floor(
    (star ? 2 : 1) *
      seats *
      ((v.kind === 'theatre' ? 10 : v.kind === 'square' ? 7 : 4) + p.gear[2] + song(s, p)) *
      (gala ? 2 : 1),
  );
  // Mobile stages use the street, not the shop owner's premises.
  const rent = isStage(v) ? tax(s, p, v, gross) : 0;
  const license = royalties(s, p);
  const cut = ally ? Math.floor((gross - rent) * 0.25) : 0;
  return { gross, rent, license, cut, star, net: gross - rent - license - cut - (gala ? 600 : 0), ally };
}
function perform(s: State, p: Player, gala: boolean) {
  const v = venue(s, p);
  if (!v || (!isStage(v) && p.gear[2] === 0)) return say(p, s, 'stage');
  if (v.until > s.tick) return say(p, s, 'busy');
  if (p.crowd < 10) return say(p, s, 'few');
  if (gala && (s.tick < FINALE || p.cash < 600)) return say(p, s, 'late');
  const { net, gross, rent, license, ally, cut, star } = showValue(s, p, v, gala);
  if (p.cash < license + (gala ? 600 : 0)) return say(p, s, 'royalty');
  if (license) pay(s, s.sites[tuneSites[p.tune - 1]], license);
  p.cash += net;
  p.gross += gross;
  p.shows++;
  pay(s, v, rent);
  if (ally) {
    ally.cash += cut;
    ally.crowd = Math.floor(ally.crowd * 0.8);
    say(ally, s, 'duet', cut);
  }
  if (star) s.star = -1;
  say(p, s, star ? 'star' : ally ? 'duet' : 'show', net);
  p.crowd = Math.floor(p.crowd * (gala ? 0.12 : 0.42));
  p.played = s.tick;
  p.ready = s.tick + playWait(p);
  v.until = s.tick + HZ * (gala ? 120 : 75);
}
export function intercept(p: Player, q: Player) {
  return q.trail
    .slice(0, tail(q))
    .findIndex(([x, y], i) => i >= 2 && i + 1 < q.crowd / 6 && Math.hypot(p.x - x, p.y - y) < 0.24);
}
function play(s: State, p: Player) {
  if (p.ready > s.tick) return say(p, s, 'rest');
  const fee = royalties(s, p);
  if (fee > p.cash) return say(p, s, 'royalty');
  if (fee) {
    p.cash -= fee;
    pay(s, s.sites[tuneSites[p.tune - 1]], fee);
  }
  const v = venue(s, p),
    prev = p.crowd;
  const n = Math.min(v?.fans ?? 0, capacity(p) - prev, 16 + p.gear[0] * 4 + song(s, p) * 7);
  if (v) v.fans -= n;
  p.crowd += n;
  let stolen = 0;
  for (const q of s.players) {
    if (q.team === p.team || q.guard > s.tick || q.crowd < 18) continue;
    const j = intercept(p, q);
    if (j < 0) continue;
    const got = Math.min(q.crowd - 6 * (j + 1), capacity(p) - p.crowd, 16 + p.gear[0] * 6 + song(s, p) * 4);
    if (got < 1) continue;
    q.crowd -= got;
    p.crowd += got;
    stolen += got;
    q.guard = s.tick + HZ * (10 + q.gear[1] * 4);
    say(q, s, 'lost', -got);
  }
  p.stolen += stolen;
  p.played = s.tick;
  p.ready = s.tick + playWait(p);
  say(p, s, stolen ? 'steal' : n ? 'join' : p.crowd === capacity(p) ? 'full' : 'empty', p.crowd - prev);
}
function sell(s: State, v: Site, buyer: Player, seller: Player, units: number) {
  v.shares[buyer.id] += units;
  v.shares[seller.id] -= units;
  for (const a of s.players) if (v.shares[a.id] > v.shares[v.owner]) v.owner = a.id;
}
function transfer(s: State, b: Bid) {
  const buyer = s.players[b.buy ? b.from : b.to],
    seller = s.players[b.buy ? b.to : b.from],
    v = s.sites[b.site];
  if (
    (b.swap !== undefined && !s.sites[b.swap].shares[buyer.id]) ||
    buyer.cash < b.price ||
    !v.shares[seller.id] ||
    v.shares[seller.id] < b.units ||
    (!b.units && (v.owner !== seller.id || access(s, buyer, v)))
  )
    return false;
  buyer.cash -= b.price;
  seller.cash += b.price;
  if (!b.units) v.passes[buyer.id] = s.tick + 180 * HZ;
  else sell(s, v, buyer, seller, b.units);
  if (b.swap !== undefined) sell(s, s.sites[b.swap], seller, buyer, 1);
  say(buyer, s, 'deal', -b.price);
  say(seller, s, 'deal', b.price);
  return true;
}
export function command(s: State, me: number, c: Command) {
  const p = s.players[me];
  if (!p || s.tick >= END) return;
  const v = venue(s, p);
  switch (c.act) {
    case 'loan':
      if (!p.debt) {
        p.debt = 2200;
        p.cash += 2000;
        say(p, s, 'loan', 2000);
      }
      return;
    case 'repay':
      if (p.debt && p.cash >= p.debt) {
        say(p, s, 'repay', -p.debt);
        p.cash -= p.debt;
        p.debt = 0;
      }
      return;
    case 'go':
      if (!near(p, c.at)) say(p, s, 'arrived');
      else p.when = -50;
      p.target = c.at;
      return;
    case 'stop':
      p.target = -1;
      return;
    case 'play':
      return play(s, p);
    case 'show':
    case 'gala':
      return perform(s, p, c.act === 'gala');
    case 'dash':
      if (s.tick < p.tired) return say(p, s, 'rest');
      p.boost = s.tick + 32;
      p.tired = s.tick + 160;
      p.ready = Math.max(p.ready, s.tick + 55);
      return say(p, s, 'dash');
    case 'tune':
      p.tune = c.at;
      return say(p, s, 'music');
    case 'buy':
      if (!v || v.owner >= 0 || p.cash < v.price) return say(p, s, 'funds');
      p.cash -= v.price;
      v.owner = me;
      v.shares[me] = 4;
      return say(p, s, 'buy', -v.price);
    case 'fee':
      if (v?.owner === me) {
        v.fee = c.at;
        say(p, s, 'rate');
      }
      return;
    case 'upgrade': {
      const k = c.at,
        cost = upgradeCost(p, k);
      if (!v || v.kind !== upgradeKind[k] || s.tick < unlock(p, k)) return say(p, s, 'shop');
      const rent = tax(s, p, v, cost);
      if (!Number.isFinite(cost) || cost + rent > p.cash) return say(p, s, 'funds');
      p.gear[k]++;
      p.cash -= cost + rent;
      p.spent += cost + rent;
      pay(s, v, rent);
      return say(p, s, 'up', -cost - rent);
    }
    case 'offer': {
      const buyer = c.buy ? p : s.players[c.to],
        seller = c.buy ? s.players[c.to] : p,
        site = s.sites[c.site];
      if (
        !buyer ||
        !seller ||
        me === c.to ||
        (c.swap !== undefined && !s.sites[c.swap].shares[buyer.id]) ||
        s.tick - p.lastOrder < 15 ||
        !site.shares[seller.id] ||
        site.shares[seller.id] < c.units ||
        (!c.units && (site.owner !== seller.id || access(s, buyer, site))) ||
        (c.buy && c.price > p.cash)
      )
        return say(p, s, 'invalid');
      p.lastOrder = s.tick;
      s.bids = s.bids.filter((b) => !((b.from === me && b.to === c.to) || (b.to === me && b.from === c.to)));
      s.bids.push({ ...c, id: ++s.nonce, from: me, until: s.tick + 60 * HZ });
      return say(p, s, 'offer');
    }
    case 'yes':
    case 'no': {
      const b = s.bids.find((b) => b.id === c.at && (me === b.to || (me === b.from && c.act === 'no')));
      if (!b || b.until <= s.tick) return say(p, s, 'invalid');
      s.bids = s.bids.filter((q) => q !== b);
      if (c.act === 'no' || !transfer(s, b)) {
        say(s.players[b.from], s, 'refused');
        say(s.players[b.to], s, 'refused');
      }
    }
  }
}
export function cost(s: State, p: Player, v: Site, k: number) {
  const base = upgradeCost(p, k);
  return Number.isFinite(base) ? base + tax(s, p, v, base) : Infinity;
}
function move(s: State, p: Player) {
  if (p.target < 0 || !near(p, p.target)) return;
  const x = X(p.target),
    y = Y(p.target);
  // Complete the current street before changing axes, turn back if the new target is behind us.
  const horizontal = p.x % 1 !== 0 || (!(p.y % 1) && p.x !== x);
  const steps = s.tick < p.boost ? 2 : 1;
  for (let i = 0; i < steps; i++) {
    const field = horizontal ? 'x' : 'y',
      goal = horizontal ? x : y;
    p[field] = Math.round((p[field] + Math.sign(goal - p[field]) * 0.025) * 40) / 40;
    const last = p.trail[0];
    if (!last || Math.hypot(p.x - last[0], p.y - last[1]) >= 0.0999) {
      p.trail.unshift([p.x, p.y]);
      p.trail.length = Math.min(24, p.trail.length);
    }
  }
}
function negotiate(s: State, p: Player) {
  const offer = s.bids.find((b) => b.to === p.id && b.until - s.tick < 560);
  if (offer) {
    const v = s.sites[offer.site],
      value = offer.units ? (v.price * offer.units) / 4 : v.price * 0.08;
    const swap = offer.swap === undefined ? 0 : s.sites[offer.swap].price / 4;
    const floor = offer.buy ? Math.ceil(value * 1.15) - swap : Math.floor(value * 0.92) - swap;
    if (offer.buy ? offer.price >= floor : offer.price <= floor && p.cash >= offer.price)
      command(s, p.id, { act: 'yes', at: offer.id });
    else if (floor >= 0 && p.lastOrder + 300 < s.tick && (offer.buy || p.cash >= floor))
      command(s, p.id, {
        act: 'offer',
        to: offer.from,
        site: v.id,
        units: offer.units,
        buy: !offer.buy,
        price: floor,
        ...(offer.swap !== undefined ? { swap: offer.swap } : {}),
      });
    else command(s, p.id, { act: 'no', at: offer.id });
    return;
  }
  if (s.tick < 800 || p.lastOrder + 1350 > s.tick || s.bids.some((b) => b.from === p.id) || random(s) > 0.08)
    return;
  const choices = s.sites.filter(
    (v) =>
      v.owner !== p.id &&
      v.owner >= 0 &&
      !s.players[v.owner].bot &&
      v.shares[v.owner] > 0 &&
      p.cash >= v.price * 0.27,
  );
  const v = choices[Math.floor(random(s) * choices.length)];
  if (v)
    command(s, p.id, {
      act: 'offer',
      to: v.owner,
      site: v.id,
      units: 1,
      price: Math.floor(v.price * 0.27),
      buy: true,
    });
}
function bot(s: State, p: Player) {
  const hard = p.bot === 'hard',
    easy = p.bot === 'easy';
  p.next = s.tick + (hard ? 7 : easy ? 24 : 12) + Math.floor(random(s) * 8);
  negotiate(s, p);
  if (
    p.ready <= s.tick &&
    s.players.some((q) => q.team !== p.team && q.guard <= s.tick && intercept(p, q) >= 0)
  ) {
    command(s, p.id, { act: 'play' });
    return;
  }
  if (near(p, p.target) > 0) return;
  const v = s.sites[p.target];
  if (!v) return;
  const k = upgradeKind.indexOf(v.kind);
  if (k >= 0 && s.tick >= unlock(p, k) && p.cash >= cost(s, p, v, k) && s.tick < FINALE)
    command(s, p.id, { act: 'upgrade', at: k });
  if (
    v.owner < 0 &&
    p.cash >= v.price &&
    (v.kind === 'song' || v.kind === 'theatre' || p.cash > v.price + 800)
  ) {
    command(s, p.id, { act: 'buy' });
    if (hard) command(s, p.id, { act: 'fee', at: 2 });
  }
  p.tune = easy ? 0 : s.festival;
  if (royalties(s, p) > (hard ? 40 : 18) || p.cash < royalties(s, p)) p.tune = 0;
  const billing = s.star >= 0 && p.crowd >= 50;
  if (billing && p.cash >= royalties(s, { ...p, tune: s.festival })) p.tune = s.festival;
  if (billing && v.id === s.star && v.until <= s.tick) {
    command(s, p.id, {
      act:
        s.tick >= FINALE && p.cash >= 600 + royalties(s, p) && showValue(s, p, v).net > 900 ? 'gala' : 'show',
    });
    return;
  }
  if (v.fans > 3 && p.crowd < capacity(p) * 0.84 && p.ready <= s.tick) {
    command(s, p.id, { act: 'play' });
    return;
  }
  if (
    v.until <= s.tick &&
    p.crowd >= (easy ? 25 : hard ? 60 : 43) &&
    (isStage(v) || (p.gear[2] > 0 && p.crowd > 80))
  ) {
    const gala = s.tick >= FINALE && p.cash >= 600 && showValue(s, p, v).net > 900;
    command(s, p.id, { act: gala ? 'gala' : 'show' });
    return;
  }
  let best = -Infinity,
    goal = 0;
  for (const a of s.sites) {
    if (a === v) continue;
    const d = near(p, a.id),
      j = upgradeKind.indexOf(a.kind);
    let value = Math.min(a.fans, capacity(p) - p.crowd) - d * 8;
    if (billing && s.star === a.id && a.until <= s.tick + d * 40 && d * 40 < season - (s.tick % season))
      value += easy ? 44 : 125;
    if (j >= 0 && s.tick >= unlock(p, j) && cost(s, p, a, j) <= p.cash && s.tick < FINALE)
      value += hard ? 25 : 13;
    if (p.crowd >= (easy ? 25 : hard ? 60 : 43) && isStage(a) && a.until <= s.tick + d * 40)
      value += showValue(s, p, a).net / 15;
    if (hard && s.players.some((q) => q.team !== p.team && q.crowd > 60 && near(q, a.id) < 1)) value += 14;
    value += random(s) * (easy ? 65 : hard ? 7 : 24);
    if (value > best) {
      best = value;
      goal = a.id;
    }
  }
  command(s, p.id, { act: 'go', at: goal });
  if (!easy && near(p, goal) > 2 && p.tired <= s.tick) command(s, p.id, { act: 'dash' });
}
export function step(s: State) {
  if (s.tick >= END) return;
  s.tick++;
  s.bids = s.bids.filter((b) => b.until > s.tick);
  if (s.tick === END) return;
  if (s.tick % season === 0) {
    s.festival = (s.festival % 3) + 1;
    s.star = billboards[Math.floor(s.tick / season) % 5];
  }
  if (s.tick % (HZ * 5) === 0) {
    for (const v of s.sites) v.fans = Math.min(36, v.fans + 1 + Math.floor(random(s) * 3));
  }
  for (const p of s.players) {
    move(s, p);
    if (p.bot && p.next <= s.tick) bot(s, p);
  }
}
