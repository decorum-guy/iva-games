import { played, w, pick, sum, join, die, rank, shuffle, delta, best, setGame, type Table } from '../table'
export type Quay = {
  offer: number[]
  rooms: number[]
  demand: number[]
  weather: number
  days: number[]
  ways: number[][]
  route: number[]
  served: number[]
  incoming: number[]
  profit: number[]
  comm: number[]
}
const drinks = [w('Квас', 'Kvass'), w('Кофе', 'Coffee'), w('Лимонад', 'Lemonade')]
const days = [
  w('Большое открытие', 'Opening day'),
  w('Жара · по 8 гостей', 'Heat wave · 8 guests each'),
  w('Шторм · по 4 гостя', 'Storm · 4 guests each'),
  w('Бархатный сезон · +3 места', 'Late summer · +3 seats'),
  w('Фестиваль · гости тратят вдвое больше у соседей', 'Festival · double spending next door'),
  w('Прилив · −2 места', 'High tide · −2 seats'),
  w('Круиз · группы разного размера', 'Cruise · mixed groups'),
  w('Последний вечер', 'Last evening'),
]
const unit = w('монет', 'coins')
const capacity = (d: Quay, i: number) => 6 + d.rooms[i] * 3 + (d.weather === 3 ? 3 : d.weather === 5 ? -2 : 0)
const owners = (s: Table<Quay>) => s.seats.map((_, j) => j)
function routes(s: Table<Quay>, i: number) {
  const d = s.data
  return d.ways[i].map((j, k) =>
    pick(
      join([drinks[k], w('→ ' + s.seats[j].name)], ' '),
      w(
        (d.offer[j] ? 'До ' + d.offer[j] + ' мон.' : 'Без комиссии') + ' · мест ' + capacity(d, j),
        (d.offer[j] ? 'Up to +' + d.offer[j] : 'No fee') + ' · ' + capacity(d, j) + ' seats',
      ),
      ['kvass', 'coffee', 'lemon'][k],
    ),
  )
}
export function split(arrivals: number[], limit: number, start: number) {
  // Seat one customer from each line at a time. The pier opens at a different door daily.
  const out = arrivals.map(() => 0)
  while (limit > 0) {
    const before = limit
    for (let k = 0; k < arrivals.length && limit; k++) {
      const i = (k + start) % arrivals.length
      if (arrivals[i] > out[i]) {
        out[i]++
        limit--
      }
    }
    if (before === limit) break
  }
  return out
}
export default setGame<Quay>({
  goal: w(
    'Самая богатая касса за 8 дней. Гость платит вам и соседу.',
    'Top till after 8 days. Visitors pay both cafés.',
  ),
  special: {
    description: w(
      'Автобус · вдвое больше к соседу, вам +1 за пару с местами',
      'Bus · double visitors next door, earn 1 per seated pair',
    ),
    offered: (s) => s.phase === 1,
    bot: (s, i, n) => capacity(s.data, s.data.ways[i][n]) >= 9 || s.round >= 7,
  },
  tagline: w('Закрытый пляж для всех.', 'A private beach for everyone.'),
  action: w('Открыть киоски', 'Open the stalls'),
  unit,
  guide: [
    w(
      'Соберите больше монет за восемь дней. Ваши туристы потратят у вас по монете, а затем пойдут в одно соседнее заведение.',
      'Earn the most coins in eight days. Your guests pay you one coin each, then go to one neighbour.',
    ),
    w(
      'Утром пообещайте комиссию за группу или пристройте три места до конца игры. Стройка стоит две монеты.',
      'Offer a fee per group or pay two coins for three permanent seats.',
    ),
    w(
      'Во второй половине дня решите, кому достанутся ваши гости. Один напиток отправляет всю группу по указанному адресу.',
      'Pick a drink to send the entire group to one listed destination.',
    ),
    w(
      'У соседа каждый обслуженный турист оставляет монету. За столики сажают по одному человеку из каждой группы. Комиссия за группу ограничена её выручкой.',
      'Served visitors pay another coin. Arriving groups take turns filling seats. The fee cannot exceed that group’s spend.',
    ),
  ],
  setup(s) {
    return {
      offer: [],
      rooms: s.seats.map(() => 0),
      demand: [],
      weather: 0,
      days: [0, ...shuffle(s, [1, 2, 3, 4, 5, 6]), 7],
      ways: [],
      route: [],
      served: [],
      incoming: [],
      profit: [],
      comm: [],
    }
  },
  deal(s) {
    const d = s.data,
      n = s.seats.length
    d.weather = d.days[s.round - 1]
    d.demand = s.seats.map(() =>
      d.weather === 1 ? 8 : d.weather === 2 ? 4 : d.weather === 6 ? 4 + die(s, 5) : 6,
    )
    const gaps = shuffle(s, owners(s).slice(1)).slice(0, 3)
    d.ways = owners(s).map((i) => gaps.map((k) => (i + k) % n))
    d.route = []
    d.offer = []
    d.incoming = []
    d.profit = []
    d.comm = []
  },
  options(s, i) {
    const d = s.data,
      first = !s.phase,
      c = capacity(d, i)
    return {
      label: join([w('День ' + s.round, 'Day ' + s.round), days[d.weather]]),
      headline: first
        ? w('Как заманить туристов?', 'How will you draw a crowd?')
        : w('Куда отправить гостей?', 'Where will they go?'),
      help: first
        ? w(
            'Приманите группы соседей комиссией. Каждый занятый стул даёт выручку.',
            'Pay neighbours for each group they send your way. Or expand your café.',
          )
        : w(
            'Гостей в группе — ' +
              d.demand[i] +
              '. Они уже заплатили вам. Напиток определит, к кому пойдут дальше.',
            'Your ' + d.demand[i] + ' guests already pay you. Pick a drink to decide who else gets paid.',
          ),
      stat: w('Мест ' + c, 'Seats ' + c),
      labels: owners(s).map((j) => w('Мест ' + capacity(d, j), capacity(d, j) + ' seats')),
      options: first
        ? [
            pick(
              w('Терраса', 'Terrace'),
              w('−2 сейчас · +3 места навсегда', '−2 now · +3 seats for good'),
              'chair',
            ),
            pick(
              w('Комиссия 2', 'Fee of 2'),
              w('За группу · вам остальное', 'Per group · keep the rest'),
              'ticket',
            ),
            pick(w('Комиссия 4', 'Fee of 4'), w('Больше поводов зайти', 'Tempt a bigger crowd'), 'sun'),
          ]
        : routes(s, i),
    }
  },
  bot(s, i, l) {
    if (l === 'easy') return die(s, s.phase ? s.data.ways[i].length : 3)
    const d = s.data
    if (!s.phase) return capacity(d, i) < 10 && s.round < 6 && die(s, 3) === 0 ? 0 : 1 + die(s, 2)
    const high = Math.max(...s.scores)
    return best(
      d.ways[i].map(
        (j) => d.offer[j] + die(s, 4) - (high - s.scores[j] < 3 && s.round > 3 ? (l === 'hard' ? 6 : 3) : 0),
      ),
    )
  },
  resolve(s) {
    const d = s.data
    if (!s.phase) {
      d.offer = s.votes.map((n, i) => {
        if (!n) {
          d.rooms[i]++
          s.scores[i] -= 2
        }
        return 2 * n
      })
      return
    }
    d.route = s.votes.map((n, i) => d.ways[i][n])
    d.incoming = owners(s).map(() => 0)
    d.served = d.incoming.slice()
    d.comm = d.incoming.slice()
    const rate = d.weather === 4 ? 2 : 1,
      paid = d.incoming.slice()
    const visitors = d.demand.map((v, i) => (played(s, i) ? 2 * v : v))
    for (const j of owners(s)) {
      const queues = d.route.map((x, i) => (x === j ? visitors[i] : 0))
      const sold = split(queues, capacity(d, j), s.round % s.seats.length)
      d.incoming[j] = sum(sold)
      queues.forEach((v, i) => {
        if (v) {
          d.served[i] = sold[i]
          d.comm[i] = Math.min(sold[i] * rate, d.offer[j])
          paid[j] += d.comm[i]
        }
      })
    }
    const tickets = d.served.map((v, i) => (played(s, i) ? Math.floor(v / 2) : 0))
    const bonus = d.incoming.map((n, i) =>
      s.traits?.[i] === 0 && n >= 7 ? 3 : s.traits?.[i] === 1 && d.served[i] === visitors[i] ? 2 : 0,
    )
    d.profit = d.demand.map((v, i) => v + bonus[i] + tickets[i] + d.comm[i] + d.incoming[i] * rate - paid[i])
    s.scores = s.scores.map((n, i) => n + d.profit[i])
    const net = d.profit.map((p, i) => p - (d.offer[i] ? 0 : 2))
    const j = best(net),
      lost = sum(visitors) - sum(d.served)
    return {
      positive: !lost,
      feedback: net.map((p, i) =>
        w(
          'Свои +' +
            d.demand[i] +
            ' · комиссия +' +
            d.comm[i] +
            (played(s, i) ? ' · автобус +' + tickets[i] : '') +
            (bonus[i] ? ' · бонус +' + bonus[i] : '') +
            ' · гости +' +
            d.incoming[i] * rate +
            ' · расходы −' +
            (paid[i] + (d.offer[i] ? 0 : 2)) +
            ' = ' +
            delta(p),
          'Base +' +
            d.demand[i] +
            ' · fee +' +
            d.comm[i] +
            (played(s, i) ? ' · bus +' + tickets[i] : '') +
            (bonus[i] ? ' · perk +' + bonus[i] : '') +
            ' · guests +' +
            d.incoming[i] * rate +
            ' · costs −' +
            (paid[i] + (d.offer[i] ? 0 : 2)) +
            ' = ' +
            delta(p),
        ),
      ),
      headline: lost
        ? w('Аншлаг у моря', 'Standing room only')
        : w('Все столики накрыты', 'Tables for everyone'),
      help: w(
        'Касса дня — ' + s.seats[j].name + ' (' + delta(net[j]) + '). Без мест — ' + lost + '.',
        'Top profit · ' + s.seats[j].name + ' (' + delta(net[j]) + '). Guests turned away · ' + lost + '.',
      ),
      notes: owners(s).map((i) => {
        const route = s.seats[i].name + ' → ' + s.seats[d.route[i]].name
        const formula =
          d.demand[i] +
          ' + ' +
          (d.comm[i] + tickets[i] + bonus[i]) +
          ' + ' +
          d.incoming[i] * rate +
          ' − ' +
          paid[i] +
          (d.offer[i] ? '' : ' − 2') +
          ' = ' +
          net[i]
        return w(
          route + ' · свои, бонус, гости, выплаты' + (d.offer[i] ? '' : ', стройка') + ' · ' + formula,
          route + ' · base, fee, visitors, paid' + (d.offer[i] ? '' : ', terrace') + ' · ' + formula,
        )
      }),
      labels: net.map((p) => w(delta(p))),
    }
  },
  end: (s) => rank(s, unit),
  world(s) {
    const d = s.data
    return {
      marks: d.rooms,
      routes: d.route,
      variant: d.weather,
      props: d.profit.map((p, i) => delta(p - (d.offer[i] ? 0 : 2))),
      cast: d.demand.map((count, i) => String(s.recap && played(s, i) ? count * 2 : count)),
      ...(s.recap ? { served: [...d.served] } : {}),
    }
  },
})
