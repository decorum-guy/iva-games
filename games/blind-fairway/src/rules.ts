type Words = [string, string]
export type Kind = {
  name: Words
  cost: number
  atk: number
  hp: number
  art: number
  skill: Words
  text: Words
}
function card(
  art: number,
  name: Words,
  cost: number,
  atk: number,
  hp: number,
  skill: Words,
  text: Words,
): Kind {
  return { art, name, cost, atk, hp, skill, text }
}
export const cards = [
  card(
    0,
    ['Искра', 'Spark'],
    1,
    1,
    2,
    ['Приманка', 'Lure'],
    ['При жертве возьмите карту.', 'Draw a card when offered.'],
  ),
  card(
    1,
    ['Звонарь', 'Ringer'],
    2,
    1,
    4,
    ['Панцирь', 'Shell'],
    ['Получает на 1 меньше урона от удара или ответа.', 'Takes 1 less damage in a clash.'],
  ),
  card(
    2,
    ['Раздор', 'Discord'],
    2,
    2,
    1,
    ['Рывок', 'Rush'],
    ['Бьёт по открытому пути уже в ход выхода.', 'Can hit the keeper on arrival.'],
  ),
  card(
    3,
    ['Дозор', 'Watch'],
    3,
    2,
    3,
    ['Маяк', 'Beacon'],
    ['Пока жив, у соседей +1 к силе.', 'Neighbours have +1 power while this lives.'],
  ),
  card(
    4,
    ['Китоград', 'Whalehold'],
    4,
    2,
    6,
    ['Приют', 'Haven'],
    ['При выходе верните себе 3 жизни.', 'Restore 3 keeper life on arrival.'],
  ),
  card(
    5,
    ['Спрут', 'Kraken'],
    4,
    3,
    4,
    ['Всплеск', 'Surge'],
    [
      'При выходе наносит 1 урон врагам на двух соседних линиях.',
      'Deal 1 to enemies in adjacent lanes on arrival.',
    ],
  ),
  card(
    6,
    ['Вдова', 'Widow'],
    3,
    2,
    3,
    ['Порча', 'Hex'],
    [
      'При выходе −2 к базовой силе врага напротив, минимум 1.',
      'Reduce the opposite foe’s base power by 2, down to 1.',
    ],
  ),
  card(
    7,
    ['Якорь', 'Anchor'],
    3,
    2,
    4,
    ['Охота', 'Hunt'],
    ['+2 к удару и ответу против силы 3 и выше.', '+2 damage against power 3 or higher, even on defence.'],
  ),
  card(
    8,
    ['Бездна', 'Abyss'],
    6,
    5,
    5,
    ['Прорыв', 'Breach'],
    ['В атаке лишний урон проходит сквозь защитника к сопернику.', 'Excess attack damage hits the keeper.'],
  ),
  card(
    9,
    ['Фитиль', 'Wick'],
    1,
    1,
    2,
    ['Воздаяние', 'Reprieve'],
    ['При жертве верните себе 4 жизни.', 'Restore 4 keeper life when offered.'],
  ),
  card(
    13,
    ['Гудок', 'Whistle'],
    4,
    3,
    5,
    ['Котёл', 'Boiler'],
    ['При выходе верните 2 соли.', 'Recover 2 salt on arrival.'],
  ),
  card(
    16,
    ['Дымка', 'Veil'],
    3,
    3,
    2,
    ['Погоня', 'Chase'],
    [
      'С жертвой получает рывок и может сразу ударить по смотрителю.',
      'With an offering, can hit the keeper on arrival.',
    ],
  ),
  card(
    10,
    ['Невод', 'Net'],
    2,
    1,
    3,
    ['Ловушка', 'Snare'],
    ['При выходе 2 урона врагу напротив.', 'Deal 2 to the opposite foe on arrival.'],
  ),
  card(
    15,
    ['Хор', 'Choir'],
    3,
    2,
    4,
    ['Звон', 'Peal'],
    ['При выходе +1 к стойкости всех остальных союзников.', 'Grant all other allies +1 health on arrival.'],
  ),
  card(
    11,
    ['Корона', 'Crown'],
    5,
    4,
    5,
    ['Свита', 'Escort'],
    ['При выходе возьмите две карты.', 'Draw two cards on arrival.'],
  ),
]
export const lanes = ['I', 'II', 'III', 'IV']
export const life = 12,
  maxHand = 7,
  maxSalt = 8,
  maxTurns = 18
export type Unit = { id: number; atk: number; hp: number; fresh: boolean; echo: 'power' | 'health' | null }
export type Row = (Unit | null)[]
type Random = (max: number) => number
function shuffle(deck: number[], rand: Random) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
export function unit(id: number): Unit {
  const { atk, hp } = cards[id]
  return { id, atk, hp, fresh: true, echo: null }
}
function captain(name: string) {
  return {
    name,
    hand: [] as number[],
    deck: [] as number[],
    bonus: [] as number[],
    offer: [] as number[],
    hp: life,
    salt: 0,
    row: lanes.map(() => null) as Row,
  }
}
type EventType =
  | 'salt'
  | 'draw'
  | 'offer'
  | 'play'
  | 'heal'
  | 'surge'
  | 'hex'
  | 'gift'
  | 'hit'
  | 'face'
  | 'pass'
  | 'win'
  | 'begin'
  | 'resign'
  | 'breach'
export type Beat = {
  type: EventType
  side: number
  lane: number
  id: number
  n: number
  back: number
  target: number
  turn: number
  fight: number
  effects?: number[]
}
export type Result = { winner: number; reason: 'life' | 'resign' | 'score' }
export type State = {
  players: ReturnType<typeof captain>[]
  revision: number
  turn: number
  fight: number
  first: number
  active: number
  phase: 'choice' | 'play' | 'draft' | 'end'
  score: number[]
  log: Beat[]
  end: Result | null
}
export type Play = { kind: 'play'; index: number; lane: number; victim: number }
export type Action = Play | { kind: 'salt' | 'draw' | 'end' | 'resign' } | { kind: 'draft'; pick: number }
function beat(s: State, type: EventType, side: number, lane = -1, id = -1, n = 0, back = 0, target = -1) {
  s.log.push({ type, side, lane, id, n, back, target, turn: s.turn, fight: s.fight })
}
function deal(s: State, rand: Random) {
  s.active = s.first
  s.phase = 'choice'
  s.turn = 1
  s.players.forEach((p, i) => {
    const mid = shuffle([3, 5, 6, 7], rand)
    p.hand = [0, 1, 2, mid.pop()!, rand(2) ? 4 : 8, ...p.bonus]
    p.deck = shuffle([0, 1, 2, ...mid, p.hand[4] === 4 ? 8 : 4], rand)
    p.hp = life - Number(i === s.first)
    p.row = lanes.map(() => null)
    p.salt = i === s.first ? 2 : 3
    p.offer = []
  })
  beat(s, 'begin', s.active)
}
export function create(names: string[], rand: Random): State {
  const s: State = {
    revision: 1,
    players: names.map(captain),
    turn: 1,
    fight: 1,
    first: rand(2),
    active: 0,
    phase: 'choice',
    score: [0, 0],
    log: [],
    end: null,
  }
  deal(s, rand)
  return s
}
// Whitelist all public data. A draw has no card id, even in old combat entries.
export function view(s: State, i: number, match: string, present = false) {
  const p = s.players[i]
  return {
    match,
    present,
    seat: i,
    revision: s.revision,
    turn: s.turn,
    fight: s.fight,
    active: s.active,
    phase: s.phase,
    score: s.score,
    log: s.log,
    end: s.end,
    sides: s.players.map(({ name, hp, salt, row, hand, deck, offer }) => ({
      name,
      hp,
      salt,
      row,
      count: hand.length,
      left: deck.length,
      picked: !offer.length,
    })),
    hand: p.hand,
    offer: p.offer,
  }
}
export type View = ReturnType<typeof view>
export function strength(row: Row, j: number) {
  const u = row[j]
  return u ? u.atk + Number(row[j - 1]?.id === 3) + Number(row[j + 1]?.id === 3) : 0
}
export function rush(u: Unit) {
  return u.id === 2 || (u.id === 11 && !!u.echo)
}
export function damage(u: Unit, value: number, other: Unit, opposing: number) {
  return Math.max(0, value + (u.id === 7 && opposing >= 3 ? 2 : 0) - (other.id === 1 ? 1 : 0))
}
export function echo(row: Row, j: number) {
  return strength(row, j) >= 3 ? 'power' : 'health'
}
export function price(id: number, victim: number) {
  return Math.max(0, cards[id].cost - (victim >= 0 ? 2 : 0))
}
const validIndex = (v: number, len: number) => Number.isInteger(v) && v >= 0 && v < len
export function legal(hand: number[], row: Row, salt: number, a: Play) {
  return (
    validIndex(a.index, hand.length) &&
    validIndex(a.lane, lanes.length) &&
    (a.victim === -1 || (validIndex(a.victim, lanes.length) && !!row[a.victim] && !row[a.victim]?.fresh)) &&
    (!row[a.lane] || a.lane === a.victim) &&
    salt >= price(hand[a.index], a.victim)
  )
}
function draw(s: State, count: number, id = -1) {
  const p = s.players[s.active],
    before = p.hand.length
  while (count-- > 0 && p.deck.length && p.hand.length < maxHand) p.hand.push(p.deck.pop()!)
  beat(s, 'draw', s.active, -1, id, p.hand.length - before)
}
function heal(s: State, id: number, amount: number) {
  const p = s.players[s.active],
    before = p.hp
  p.hp = Math.min(life, p.hp + amount)
  beat(s, 'heal', s.active, -1, id, p.hp - before)
}
function play(s: State, a: Play) {
  const i = s.active,
    p = s.players[i],
    enemy = s.players[1 - i].row,
    j = a.lane
  const id = p.hand.splice(a.index, 1)[0],
    u = unit(id),
    v = p.row[a.victim]
  p.salt -= price(id, a.victim)
  if (v) {
    u.echo = echo(p.row, a.victim)
    if (u.echo === 'power') u.atk += 2
    else u.hp += 2
    beat(s, 'offer', i, a.victim, v.id, u.echo === 'power' ? 1 : 0, 0, id)
    p.row[a.victim] = null
    if (v.id === 0) draw(s, 1, v.id)
    if (v.id === 9) heal(s, v.id, 4)
  }
  p.row[j] = u
  beat(s, 'play', i, j, id, price(id, a.victim))
  if (id === 4) heal(s, id, 3)
  if (id === 5 || id === 12) {
    for (const k of id === 5 ? [j - 1, j + 1] : [j]) {
      const target = enemy[k]
      if (!target) continue
      const n = id === 5 ? 1 : 2
      beat(s, 'surge', i, k, id, n, 0, target.id)
      if ((target.hp -= n) <= 0) enemy[k] = null
    }
  }
  if (id === 6 && enemy[j]) {
    const target = enemy[j],
      n = Math.min(2, target.atk - 1)
    target.atk -= n
    beat(s, 'hex', i, j, id, n, 0, target.id)
  }
  if (id === 10) {
    const n = Math.min(2, maxSalt - p.salt)
    p.salt += n
    beat(s, 'salt', i, j, id, n)
  }
  if (id === 13)
    p.row.forEach((ally, k) => {
      if (ally && ally !== u) {
        ally.hp++
        beat(s, 'gift', i, k, id, 1, 0, ally.id)
      }
    })
  if (id === 14) draw(s, 2, id)
}
function finishFight(s: State, w: number, rand: Random) {
  if (w >= 0) s.score[w]++
  beat(s, 'win', w)
  if (s.score.includes(2) || s.fight === 3) {
    s.end = {
      winner: s.score[0] === s.score[1] ? -1 : Number(s.score[1] > s.score[0]),
      reason: s.score.includes(2) ? 'life' : 'score',
    }
    s.phase = 'end'
  } else {
    s.phase = 'draft'
    for (const p of s.players)
      p.offer = shuffle(
        [9, 10, 11, 12, 13, 14].filter((id) => !p.bonus.includes(id)),
        rand,
      ).slice(0, 3)
  }
}
function attack(s: State, rand: Random) {
  const i = s.active,
    p = s.players[i],
    enemy = s.players[1 - i]
  let hit = false
  // Resolve from left to right. Losing a beacon can change the next clash.
  for (let j = 0; j < 4 && enemy.hp > 0; j++) {
    const u = p.row[j],
      v = enemy.row[j]
    if (!u) continue
    const a = strength(p.row, j),
      b = strength(enemy.row, j)
    if (v) {
      const n = damage(u, a, v, b),
        back = damage(v, b, u, a)
      beat(s, 'hit', i, j, u.id, n, back, v.id)
      const effects = new Set<number>()
      if (a > u.atk || b > v.atk) effects.add(3)
      if (u.id === 1 || v.id === 1) effects.add(1)
      if ((u.id === 7 && b >= 3) || (v.id === 7 && a >= 3)) effects.add(7)
      if (effects.size) s.log.at(-1)!.effects = [...effects]
      v.hp -= n
      u.hp -= back
      if (u.id === 8 && v.hp < 0) {
        enemy.hp += v.hp
        beat(s, 'breach', i, j, u.id, -v.hp)
      }
      if (u.hp <= 0) p.row[j] = null
      if (v.hp <= 0) enemy.row[j] = null
      hit = true
    } else if (!u.fresh || rush(u)) {
      enemy.hp -= a
      beat(s, 'face', i, j, u.id, a)
      const effects = [...(u.fresh ? [u.id] : []), ...(a > u.atk ? [3] : [])]
      if (effects.length) s.log.at(-1)!.effects = effects
      hit = true
    }
    u.fresh = false
  }
  if (!hit) beat(s, 'pass', i)
  if (enemy.hp <= 0 || s.turn >= maxTurns) {
    enemy.hp = Math.max(0, enemy.hp)
    finishFight(s, enemy.hp === p.hp ? -1 : enemy.hp < p.hp ? i : 1 - i, rand)
    return
  }
  s.turn++
  s.active = 1 - i
  s.phase = 'choice'
  if (s.turn > 2) enemy.salt = Math.min(maxSalt, enemy.salt + 1)
}
export function choose(s: State, i: number, input: unknown, rand: Random) {
  if (s.end || !s.players[i] || !input || typeof input !== 'object' || Array.isArray(input)) return false
  const a = input as Action,
    size = Object.keys(a).length,
    p = s.players[i]
  if (a.kind === 'resign' && size === 1) {
    s.end = { winner: 1 - i, reason: 'resign' }
    s.phase = 'end'
    beat(s, 'resign', i)
  } else if (s.phase === 'draft') {
    if (a.kind !== 'draft' || size !== 2 || !validIndex(a.pick, p.offer.length)) return false
    p.bonus.push(p.offer[a.pick])
    p.offer = []
    if (s.players.every((c) => !c.offer.length)) {
      s.first = 1 - s.first
      s.fight++
      deal(s, rand)
    }
  } else if (i !== s.active) return false
  else if (s.phase === 'choice') {
    if (size !== 1) return false
    if (a.kind === 'salt') {
      const amount = Math.min(2, maxSalt - p.salt)
      p.salt += amount
      beat(s, 'salt', i, -1, -1, amount)
    } else if (a.kind === 'draw' && p.hand.length < maxHand && p.deck.length) draw(s, 2)
    else return false
    s.phase = 'play'
  } else if (a.kind === 'play' && size === 4 && legal(p.hand, p.row, p.salt, a)) play(s, a)
  else if (a.kind === 'end' && size === 1) attack(s, rand)
  else return false
  s.revision++
  return true
}
