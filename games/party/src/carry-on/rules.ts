import {
  played,
  w,
  pick,
  sum,
  join,
  die,
  rank,
  shuffle,
  delta,
  best,
  setGame,
  earnings,
  type Table,
} from '../table'
type Flight = {
  promise: number[]
  kg: number[]
  cap: number
  load: number
  loss: number[]
  policy: number
  order: number[]
  rep: number[]
}
export function clear(weights: number[], cap: number) {
  const left = weights.slice()
  while (sum(left) > cap) {
    const largest = Math.max(...left)
    left.forEach((v, i) => {
      if (v === largest) left[i] = 0
    })
  }
  return left
}
const tariffs = [
  w('Обычный рейс', 'Standard flight'),
  w('Честный груз · +2 за точный вес', 'Honesty · +2 for exact weight'),
  w('Малый бизнес · +3 за 1 т', 'Small business · +3 for 1 t'),
  w('Налог на ложь · −2 за обман', 'Lie tax · −2 for a false claim'),
  w('Страховка · 2 за потерю', 'Insurance · 2 if lost'),
  w('Рояли · +3 за 3 т', 'Pianos · +3 for 3 t'),
  w('Диппочта · +2 за 2 т', 'Diplomatic mail · +2 for 2 t'),
]
const ports = [
  w('Луна', 'Moon'),
  w('Марс', 'Mars'),
  w('Церера', 'Ceres'),
  w('Европа', 'Europa'),
  w('Каллисто', 'Callisto'),
  w('Титан', 'Titan'),
  w('Энцелад', 'Enceladus'),
  w('Земля', 'Earth'),
]
export function fare(p: number, n: number) {
  return [0, 1, 3, 6][n] + ((p === 2 && n === 1) || (p === 5 && n === 3) ? 3 : p === 6 && n === 2 ? 2 : 0)
}
const unit = w('монет', 'coins')
function income(s: Table<Flight>, i: number, n: number, landed: boolean) {
  const d = s.data
  const truth = d.promise[i] === n
  return (
    (landed
      ? fare(d.policy, n) +
        (s.traits?.[i] === (truth ? 0 : 1) ? (truth ? 1 : 3) : 0) +
        (truth && d.policy === 1 ? 2 : 0) +
        (truth && d.rep[i] >= 2 ? 1 : 0)
      : d.policy === 4
        ? 2
        : 0) - (!truth && d.policy === 3 ? 2 : 0)
  )
}
// Estimate each load against the same possible manifests. Only declarations, past
// honesty and the public tariff are known. A passenger may hedge or take a risk.
function plan(s: Table<Flight>, i: number, hard: boolean) {
  const d = s.data
  const trials = hard ? 9 : 5
  const trust = 12 + die(s, 38)
  const risk = die(s, 100) / 100
  const scores = [0, 0, 0]
  for (let k = 0; k < trials; k++) {
    const cargo = d.promise.map((claim, j) => {
      if (j === i) return 0
      if (die(s, 100) < trust + 12 * Math.min(2, d.rep[j])) return claim
      if (die(s, 100) < 38) return 1 + die(s, 3)
      if (d.policy === 2 || d.cap === d.promise.length + 1) return 1
      return d.cap > 2 * d.promise.length ? 3 : 2
    })
    for (let n = 1; n <= 3; n++) {
      cargo[i] = n
      const left = clear(cargo, d.cap)
      const reward = income(s, i, n, !!left[i])
      const rival = sum(cargo.map((v, j) => (j === i ? 0 : income(s, j, v, !!left[j])))) / (cargo.length - 1)
      scores[n - 1] += reward - (hard ? 0.32 : 0.12) * rival - (left[i] ? 0 : 5 * (1 - risk) ** 2)
    }
  }
  return best(
    scores.map(
      (total, j) =>
        total / trials +
        (j + 1 === d.promise[i] ? 0.5 : 0) +
        (risk - 0.6) * j * 2.75 +
        die(s, 100) / (hard ? 100 : 43),
    ),
  )
}
export default setGame<Flight>({
  goal: w(
    'Заработайте больше всех за 8 рейсов. Перевес выбивает тяжёлых.',
    'Most coins in 8 flights wins. Heavy cases go first.',
  ),
  special: {
    description: w('Баллон · вес −1 т за монету, тариф прежний', 'Balloon · 1 coin for 1 t less, same fare'),
    offered: (s) => s.phase === 1,
    bot: (s, i, n) =>
      n > 0 && (sum(s.data.promise) - s.data.promise[i] + n + 1 >= s.data.cap || s.round === 8),
  },
  tagline: w('В невесомость — строго по весу.', 'Zero gravity. Strict weight limit.'),
  action: w('На посадку', 'Board next flight'),
  unit,
  guide: [
    w(
      'За восемь рейсов доставьте самый ценный груз. 1, 2 и 3 тонны стоят 1, 3 и 6 монет. У каждого рейса свой тариф.',
      'Earn the most coins in eight flights. Deliver 1, 2 or 3 tonnes for 1, 3 or 6 coins. Check each flight’s fare.',
    ),
    w(
      'Объявите вес. Увидев обещания друзей, тайно выберите настоящий груз. Можно соврать.',
      'Declare a weight. See everyone’s claims. Secretly load the actual weight. Lying is legal.',
    ),
    w(
      'Перевес? Все самые тяжёлые ящики вылетают одновременно. Повторяем до нормы. Ваш собственный перевес может убрать соперника.',
      'Overloaded? All heaviest crates get ejected together. Repeat until safe. Sometimes you want it to happen.',
    ),
    w(
      'Два честных рейса подряд дают золотую бирку. С ней каждый следующий честно доставленный ящик приносит ещё монету. Ложь сбрасывает серию.',
      'Two truthful claims in a row earn a gold tag. Each further honest delivery gets an extra coin. A lie resets the streak.',
    ),
  ],
  setup(s) {
    return {
      promise: [],
      kg: [],
      cap: 0,
      loss: [],
      load: 0,
      policy: 0,
      order: [0, ...shuffle(s, [1, 2, 3, 4, 5, 6]), 1],
      rep: s.seats.map(() => 0),
    }
  },
  deal(s) {
    const d = s.data
    d.promise = []
    d.kg = []
    d.loss = []
    d.load = 0
    d.policy = d.order[s.round - 1]
    const n = s.seats.length
    const cargo = [
      2 * n - 1,
      s.round === 8 ? 3 * n - 1 : n + 1,
      n + 1,
      2 * n + die(s, 2),
      Math.ceil(n * 1.5),
      3 * n - 1,
      2 * n - 1,
    ]
    d.cap = cargo[d.policy]
  },
  options(s, i) {
    const d = s.data,
      first = !s.phase,
      c = d.cap,
      used = sum(d.promise),
      tag = d.rep[i] >= 2 ? ' ★' : ''
    const h = first
      ? w('Какой вес обещаете?', 'What will you declare?')
      : w('А теперь — что везёте?', 'Now, what’s really inside?')
    const a = first
      ? w(
          'Пообещайте больше, чтобы соседи взяли меньше. Честность даёт серию.',
          'Bluff high to scare others into packing light. Honesty builds a streak.',
        )
      : w(
          'Обещано ' + used + ' т из ' + c + ' т. При перевесе сбросят все самые тяжёлые ящики.',
          'Declared ' + used + ' of ' + c + ' t. All heaviest cases go if overloaded.',
        )
    return {
      headline: h,
      help: a,
      label: join([ports[s.round - 1], tariffs[d.policy]]),
      stat: w('Лимит ' + c + ' т', 'Limit ' + c + ' t'),
      labels: s.seats.map((_, j) => {
        const v = d.promise[j],
          mark = d.rep[j] >= 2 ? ' ★' : ''
        return v ? w(v + ' т' + mark, v + ' t' + mark) : w(mark)
      }),
      options: [1, 2, 3].map((n) =>
        pick(
          w(n + ' т', n + ' t'),
          first
            ? earnings(fare(d.policy, n), unit)
            : w(
                delta(income(s, i, n, true)) + ' за доставку' + tag,
                delta(income(s, i, n, true)) + ' if delivered' + tag,
              ),
          ['case', 'crate', 'piano'][n - 1],
        ),
      ),
    }
  },
  bot(s, i, l) {
    const d = s.data
    if (l === 'easy') return die(s, 3)
    if (!s.phase) {
      if (s.traits?.[i] === 1 && die(s, 2)) return 2
      // Some bluff to discourage a rival from bringing a heavy case.
      if (die(s, 5) === 0) return die(s, 3)
      if (d.cap <= s.seats.length + 1) return 0
      if (d.cap >= s.seats.length * 3 - 1) return die(s, 3) ? 2 : 1
      if (d.policy === 6 && die(s, 3)) return 1
      return die(s, 5) === 0 ? 2 : die(s, 2)
    }
    return plan(s, i, l === 'hard')
  },
  resolve(s) {
    const d = s.data
    if (!s.phase) {
      d.promise = s.votes.map((v) => v + 1)
      return
    }
    d.kg = s.votes.map((v) => v + 1)
    const weights = d.kg.map((n, i) => n - Number(played(s, i)))
    d.load = sum(weights)
    const left = clear(weights, d.cap).map((n, i) => n || Number(weights[i] === 0))
    d.loss = left.map((v) => (v ? 0 : 1))
    const changes = left.map((v, i) => income(s, i, d.kg[i], !!v) - Number(played(s, i)))
    d.rep = d.rep.map((r, i) => (d.promise[i] === d.kg[i] ? r + 1 : 0))
    s.scores = s.scores.map((n, i) => n + changes[i])
    const out = left.flatMap((v, i) => (v ? [] : [s.seats[i].name])).join(', ')
    return {
      positive: !out,
      feedback: changes.map((net, i) =>
        w(
          d.promise[i] +
            ' → ' +
            d.kg[i] +
            ' т' +
            (played(s, i) ? ' · баллон −1 т, −1 мон.' : '') +
            (left[i] ? ' · доставлено ' : ' · сброшено ') +
            delta(net) +
            (d.rep[i] >= 2
              ? ' · ★ следующая честная доставка +1'
              : d.rep[i]
                ? ' · ещё раз честно до ★'
                : ' · серия сброшена'),
          d.promise[i] +
            ' → ' +
            d.kg[i] +
            ' t' +
            (played(s, i) ? ' · balloon −1 t, −1 coin' : '') +
            (left[i] ? ' · delivered ' : ' · ejected ') +
            delta(net) +
            (d.rep[i] >= 2
              ? ' · ★ next honest delivery +1'
              : d.rep[i]
                ? ' · one more honest claim for ★'
                : ' · streak reset'),
        ),
      ),
      headline: out ? w('Багаж на орбите', 'Baggage in orbit') : w('Все на борту!', 'All aboard!'),
      help: out
        ? w(
            d.load + ' из ' + d.cap + ' т. Потеряли багаж — ' + out + '.',
            d.load + ' of ' + d.cap + ' t. Lost cargo — ' + out + '.',
          )
        : w(
            'Загружено ' + d.load + ' из ' + d.cap + ' т. Никого не выбросили.',
            d.load + ' of ' + d.cap + ' t. Nothing ejected.',
          ),
      labels: changes.map((v, i) => w(d.kg[i] + ' т  ' + delta(v), d.kg[i] + ' t  ' + delta(v))),
      notes: s.seats.map(({ name }, i) =>
        w(
          name +
            (played(s, i) ? ' (−1) ' : '  ') +
            d.promise[i] +
            ' → ' +
            d.kg[i] +
            (left[i] ? ' т  ' : ' т  ×  ') +
            delta(changes[i]),
          name +
            (played(s, i) ? ' (−1) ' : '  ') +
            d.promise[i] +
            ' → ' +
            d.kg[i] +
            (left[i] ? ' t  ' : ' t  ×  ') +
            delta(changes[i]),
        ),
      ),
    }
  },
  end: (s) => rank(s, unit),
  world(s) {
    const d = s.data
    return {
      marks: s.recap ? d.kg : d.promise,
      variant: s.round,
      routes: d.loss,
      props: d.rep.map((r) => (r >= 2 ? 'tag' : '')),
    }
  },
})
