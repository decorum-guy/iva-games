import { played, w, pick, die, shuffle, join, best, sum, setGame, type Words, type Table } from '../table'
type Guest = {
  id: string
  name: Words
  power: number
  gift: Words
  extra: (side: string[], rivals: string[]) => number
}
const has = (a: string[], k: string) => a.filter((c) => c === k).length
const wolves = (a: string[]) => has(a, 'wolf') + has(a, 'alpha')
function guest(
  id: string,
  r: string,
  e: string,
  power: number,
  gift: Words = w('Без условий', 'No conditions'),
  extra: Guest['extra'] = () => 0,
): Guest {
  return { id, name: w(r, e), power, gift, extra }
}
export const deck = [
  guest('owl', 'Филин', 'Owl', 3),
  guest(
    'alpha',
    'Вожак',
    'Alpha',
    2,
    w('+2 за каждого другого волка в своей стае', '+2 per other wolf on its side'),
    (a) => 2 * (wolves(a) - 1),
  ),
  guest('wolf', 'Волк', 'Wolf', 2, w('Член стаи Вожака', 'Counts for the Alpha')),
  guest(
    'stag',
    'Олень',
    'Stag',
    5,
    w('−2 за каждого волка напротив', '−2 per wolf opposite'),
    (_, b) => -2 * wolves(b),
  ),
  guest('hare', 'Заяц', 'Hare', 1, w('+4 рядом с Филином', '+4 beside an Owl'), (a) =>
    a.includes('owl') ? 4 : 0,
  ),
  guest(
    'fox',
    'Лиса',
    'Fox',
    2,
    w('+3 за каждого Зайца напротив', '+3 per Hare opposite'),
    (_, b) => 3 * has(b, 'hare'),
  ),
  guest(
    'crow',
    'Ворон',
    'Raven',
    1,
    w('+2 за каждую пару одинаковых соседей', '+2 per matching pair on its side'),
    (a) => 2 * sum([...new Set(a)].map((x) => Math.floor(has(a, x) / 2))),
  ),
  guest('bear', 'Медведь', 'Bear', 5, w('Спит рядом с волками, теряет 4', 'Loses 4 beside a wolf'), (a) =>
    wolves(a) ? -4 : 0,
  ),
  guest('cat', 'Кот', 'Cat', 2, w('+3 рядом с другим Котом', '+3 with another Cat'), (a) =>
    has(a, 'cat') > 1 ? 3 : 0,
  ),
  guest('moth', 'Мотылёк', 'Moth', 1, w('+4 за Ворона напротив', '+4 if a Raven sits opposite'), (_, b) =>
    b.includes('crow') ? 4 : 0,
  ),
  guest('ram', 'Баран', 'Ram', 4, w('−3 рядом с Лисой', '−3 beside a Fox'), (a) =>
    a.includes('fox') ? -3 : 0,
  ),
  guest(
    'bat',
    'Нетопырь',
    'Bat',
    2,
    w('+2, если напротив нет Филина', '+2 if no Owl sits opposite'),
    (_, b) => (b.includes('owl') ? 0 : 2),
  ),
]
const get = (k: string) => deck.find((g) => g.id === k)!
export function strength(a: string[], b: string[]) {
  return sum(a.map((k) => Math.max(0, get(k).power + get(k).extra(a, b))))
}
type Banquet = {
  team: string[]
  house: string[]
  hands: string[][]
  selves: string[]
  given: string[]
  heir: number
  won: number
  us: number
  them: number
  night: number
  omens: number[]
  ominous: number
  next: string[]
}
function total(d: Banquet, own: string[], other: string[]) {
  const a = d.team.concat(own),
    b = d.house.concat(other)
  const us = strength(a, b) + 2 + (d.night === 2 ? 2 : 0)
  const them = strength(b, a) + d.ominous + (d.night === 1 ? 2 : 0)
  return [us, them]
}
type Night = Table<Banquet>
function read(cards: string[]) {
  return join(
    cards.map((k) => get(k).name),
    ' + ',
  )
}
function headers(d: Banquet) {
  const [x, y] = total(d, [], []),
    a = read(d.team),
    b = read(d.house)
  return [
    w('Вы ' + x + ' · ' + a[0], 'Us ' + x + ' · ' + a[1]),
    w('Дом ' + y + ' · ' + b[0], 'House ' + y + ' · ' + b[1]),
  ]
}
const names = [
  w('Поздний ужин', 'Late supper'),
  w('Полночь · Дому +2', 'Midnight · House +2'),
  w('Чай · вам +2', 'Tea · you +2'),
  w('Ничья в вашу пользу', 'Ties go to you'),
]
function gift(s: Night, i: number, id: string) {
  const key = s.traits?.[i],
    power = get(id).power
  return (key === 0 && power <= 2) || (key === 1 && power >= 4) ? 2 : 0
}
function odds(s: Night, i: number, n: number) {
  const d = s.data,
    [a, b] = total(d, [d.hands[i][n]], [d.hands[i][1 - n]])
  return a - b + gift(s, i, d.hands[i][n])
}
export default setGame<Banquet>({
  goal: w(
    'Будьте сильнее Дома пять ночей. Каждая победа даёт ключ.',
    'Beat the House together · Win 5 strength contests',
  ),
  special: {
    description: w(
      'Эхо · добавьте силу гостя ещё раз без бонусов',
      'Echo · add your guest’s base power again',
    ),
    offered: () => true,
    bot: (s, i, n) => (odds(s, i, n) <= 0 && get(s.data.hands[i][n]).power >= 3) || s.round >= 8,
  },
  tagline: w('Завтрак включён. Вы тоже.', 'Breakfast included. So are you.'),
  action: w('Следующая ночь', 'Next night'),
  unit: w('ночей', 'nights'),
  guide: [
    w(
      'Вы играете за одним столом против Дома. Соберите пять ключей раньше хозяина.',
      'Together against the House. Win five keys before your host.',
    ),
    w(
      'У каждого своя пара. Первого гостя вы берёте к себе, второй садится напротив. Договоритесь вслух, кто усилит стаю.',
      'Each player has two guests. Keep one and send the other across. Discuss which side gets the pack.',
    ),
    w(
      'Текущая сила уже учитывает свет, гостей и бонус ночи. После рассадки все силы пересчитываются. Сила гостя не падает ниже нуля.',
      'Displayed totals include light, guests and the night bonus. All powers are recalculated after seating. No guest can go below zero.',
    ),
    w(
      'При равенстве побеждает Дом, кроме ночи перемирия. Пара дежурного остаётся до завтра на тех же сторонах.',
      'The House wins ties unless the night says otherwise. Tonight’s keeper leaves both guests in place until tomorrow.',
    ),
  ],
  setup(s) {
    return {
      team: [],
      house: [],
      hands: [],
      selves: [],
      given: [],
      heir: die(s, s.seats.length),
      won: 0,
      us: 0,
      them: 0,
      night: 0,
      omens: shuffle(s, [0, 0, 1, 1, 2, 2, 3, 0]),
      next: [],
      ominous: 1,
    }
  },
  deal(s) {
    const d = s.data,
      n = s.seats.length
    const bag = shuffle(
      s,
      deck.map((c) => c.id),
    )
    d.night = s.round === 1 ? 0 : d.omens[s.round - 2]
    d.heir = (d.heir + 1) % n
    d.ominous = s.round === 1 ? 0 : n + 2 + Math.floor(s.round / 6) + (s.traits ? n + 2 : 0)
    d.team = d.next.length ? [d.next[0], bag[0]] : ['cat', 'wolf']
    d.house = d.next.length ? [d.next[1], bag[1]] : ['wolf', 'wolf']
    // Start with distinct, readable species and a visible pack that can be split.
    const hot =
      s.round === 1
        ? ['owl', 'alpha', 'hare', 'fox', 'bear', 'stag', 'crow', 'wolf']
        : shuffle(s, [...bag.slice(2), bag[0], bag[1], ...d.next])
    d.hands = s.seats.map((_, i) => hot.slice(2 * i, 2 * i + 2))
    for (const hand of d.hands) if (hand[0] === hand[1]) hand[1] = bag.find((k) => k !== hand[0])!
    d.selves = []
    d.given = []
  },
  options(s, i) {
    const d = s.data,
      [a, b] = headers(d),
      h = d.hands[i],
      keeper = s.seats[d.heir].name
    return {
      label: join([w('Ночь ' + s.round, 'Night ' + s.round), names[d.night]]),
      headline: w('Кого оставим за столом?', 'Who stays at our table?'),
      help: w(
        'Второй усилит Дом. Завтра останется пара игрока «' + keeper + '».',
        'The other guest joins the House. Both guests of ' + keeper + ' stay until tomorrow.',
      ),
      notes: [a, b],
      stat: w(
        'Ключи  ' + d.won + ' : ' + (s.round - 1 - d.won),
        'Keys  ' + d.won + ' : ' + (s.round - 1 - d.won),
      ),
      options: h.map((k) => {
        const c = get(k)
        const [us, b] = total(d, [k], [h[1 - h.indexOf(k)]])
        const a = us + gift(s, i, k)
        return pick(
          join([c.name, w('+' + c.power)]),
          join([w('Ваша пара ' + a + '∶' + b, 'Preview ' + a + '∶' + b), c.gift]),
          c.id,
        )
      }),
    }
  },
  bot(s, i, l) {
    if (l === 'easy' || (l === 'normal' && die(s, 5) === 0)) return die(s, 2)
    const vals = [odds(s, i, 0), odds(s, i, 1)]
    return vals[0] === vals[1] ? die(s, 2) : best(vals)
  },
  resolve(s) {
    const d = s.data
    d.selves = s.votes.map((v, i) => d.hands[i][v])
    d.given = s.votes.map((v, i) => d.hands[i][1 - v])
    d.next = [d.selves[d.heir], d.given[d.heir]]
    const echo = d.selves.map((k, i) => (played(s, i) ? get(k).power : 0))
    const boosts = d.selves.map((k, i) => gift(s, i, k))
    const [base, b] = total(d, d.selves, d.given),
      a = base + sum(echo) + sum(boosts)
    d.us = a
    d.them = b
    const yes = a > b || (a === b && d.night === 3)
    if (yes) d.won++
    s.scores = s.scores.map(() => d.won)
    const ours = d.team.concat(d.selves),
      theirs = d.house.concat(d.given)
    const power = (k: string, g: string[], opp: string[]) =>
      join([get(k).name, w('+' + Math.max(0, get(k).power + get(k).extra(g, opp)))], ' ')
    const score = '  ' + a + ' : ' + b
    return {
      positive: yes,
      feedback: d.selves.map((k, i) => {
        const alt = d.given[i],
          [u, v] = total(
            d,
            d.selves.map((x, j) => (j === i ? alt : x)),
            d.given.map((x, j) => (j === i ? k : x)),
          )
        const nex =
          u +
          sum(boosts) -
          boosts[i] +
          gift(s, i, alt) +
          sum(echo) -
          echo[i] +
          (played(s, i) ? get(alt).power : 0)
        return w(
          get(k).name[0] +
            (boosts[i] ? ' · дар +2' : '') +
            (echo[i] ? ' · эхо +' + echo[i] : '') +
            '. Если бы взяли «' +
            get(alt).name[0] +
            '» — ' +
            nex +
            '∶' +
            v +
            '.',
          get(k).name[1] +
            (boosts[i] ? ' · perk +2' : '') +
            (echo[i] ? ' · echo +' + echo[i] : '') +
            '. Taking ' +
            get(alt).name[1] +
            ' instead would give ' +
            nex +
            '∶' +
            v +
            '.',
        )
      }),
      headline: yes
        ? w('Ключ у нас' + score, 'A key for us' + score)
        : w('Дом накрыл стол' + score, 'Dinner is served' + score),
      help: yes
        ? w(
            'Дворецкий молча убирает лишние приборы. Ключей у нас ' + d.won + ' из 5.',
            'The butler quietly removes the extra plates. We have ' + d.won + ' of 5 keys.',
          )
        : w(
            '«Вам постелили. На стол». У Дома ' + (s.round - d.won) + ' из 5 ключей.',
            '“You’re on the menu.” The House has ' + (s.round - d.won) + ' of 5 keys.',
          ),
      notes: [
        join([
          w('Вы', 'Us'),
          ...ours.map((k) => power(k, ours, theirs)),
          w('Дары +' + sum(boosts), 'Perks +' + sum(boosts)),
          w('Эхо +' + sum(echo), 'Echo +' + sum(echo)),
          w('Свет +' + (d.night === 2 ? 4 : 2), 'Light +' + (d.night === 2 ? 4 : 2)),
        ]),
        join([
          w('Дом', 'House'),
          ...theirs.map((k) => power(k, theirs, ours)),
          w(
            'Свет +' + (d.ominous + (d.night === 1 ? 2 : 0)),
            'Light +' + (d.ominous + (d.night === 1 ? 2 : 0)),
          ),
        ]),
      ],
      labels: d.selves.map((k) => get(k).name),
    }
  },
  end(s) {
    const n = s.data.won,
      won = n === 5
    if (!won && s.round - n < 5) return
    return {
      won,
      winners: won ? s.seats.map((_, i) => i) : [],
      headline: won
        ? w('Пять ключей. Рассвет.', 'Five keys. Dawn.')
        : w('Завтрак подан', 'Breakfast is served'),
      help: w(
        'Ночи за вами — ' + n + '. За Домом — ' + (s.round - n) + '.',
        'Nights won ' + n + ' · House ' + (s.round - n),
      ),
    }
  },
  world(s, i) {
    const d = s.data
    return {
      cast: d.house.concat(d.given),
      props: d.team.concat(d.selves),
      marks: [d.won, s.round - (s.recap ? 0 : 1) - d.won, i],
      variant: d.night,
    }
  },
})
