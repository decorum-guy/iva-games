import {
  played,
  w,
  pick,
  shuffle,
  die,
  rank,
  join,
  best,
  setGame,
  delta,
  type Words,
  type Table,
} from '../table'
const contracts = [
  w('Квартира в подарок', 'Free apartment'),
  w('Бессмертие', 'Immortality'),
  w('Вечный отпуск', 'Endless holidays'),
  w('Личный самолёт', 'A private jet'),
  w('Дворец у моря', 'A seaside palace'),
  w('Безлимитная карта', 'Infinite credit'),
  w('Машина времени', 'Time machine'),
  w('Идеальная работа', 'The perfect job'),
]
const clauses = [
  ['По субботам здесь чужая свадьба', 'Strangers marry here every Saturday'],
  ['Домофон шлёт маме фото гостей', 'Mum gets photos of all visitors'],
  ['По ночам кухня в Туле', 'Kitchen moves to Tula at night'],
  ['Сдачи выдают пельменями', 'Change paid out in dumplings'],
  ['За вас извиняется оркестр', 'An orchestra apologises for you'],
  ['В лифте живёт ваша бывшая', 'Your ex lives in the lift'],
  ['Отпуск согласует кот', 'Your cat approves all holidays'],
  ['За каждое «ну» платите рубль', 'One coin per “um”'],
  ['Ключи ежедневно прячут гуси', 'Geese hide your keys every day'],
  ['Имя выбирают соседи', 'Neighbours name you'],
  ['Во сне вы ведёте совещания', 'You host meetings in your sleep'],
  ['Двери открываются от смеха', 'Doors only open to laughter'],
  ['Вас везде встречают караваем', 'You get a loaf at every door'],
  ['С понедельника вы чей-то папа', 'Next Monday you become a dad'],
  ['Каждый третий день — понедельник', 'Every third day is Monday'],
  ['Рядом переводчик с русского на русский', 'An interpreter repeats every word'],
  ['На свидания ходит и налоговая', 'The tax office joins every date'],
  ['Доставка только на балкон', 'All deliveries land on the balcony'],
  ['Музыку выбирает лифтёр', 'A lift operator picks your music'],
  ['Тосты произносит холодильник', 'The fridge makes all the toasts'],
  ['Засыпаете под собственное интервью', 'Your own interviews put you to sleep'],
  ['Каждый чих требует свидетеля', 'Each sneeze needs a witness'],
  ['Отражение живёт на час вперёд', 'Your reflection is an hour ahead'],
  ['Багаж голосует, куда вы летите', 'Your baggage votes on destinations'],
  ['Ваши мысли бегущей строкой', 'Your thoughts on a news ticker'],
  ['Раз в месяц вы районный голубь', 'One day a month as a pigeon'],
  ['Шёпот включён за доплату', 'Whispering costs extra'],
  ['Люстра падает в обморок от лжи', 'The chandelier faints when you lie'],
  ['Вам всегда ровно 49 с половиной', 'You are always 49 and a half'],
  ['Все кружки с лицом начальника', 'The boss is on every mug'],
  ['У каждого носка свой адвокат', 'A lawyer for each sock'],
  ['Ночью спальня работает как МФЦ', 'At night the bedroom is a town hall'],
  ['Часы показывают чужое время', 'Clocks show someone else’s time'],
  ['Вместо подписи нужен кувырок', 'Sign by doing a somersault'],
  ['Каждый вторник платите сыром', 'Rent paid in cheese on Tuesdays'],
  ['Вместо зеркала — прямой эфир', 'Mirrors show you on live TV'],
] as const
const titles = [w('Семья', 'Family'), w('Быт', 'Home'), w('Абсурд', 'Absurdity')]
const category = [
  0, 0, 1, 1, 2, 0, 1, 2, 2, 0, 1, 2, 0, 0, 2, 2, 0, 1, 1, 1, 2, 0, 2, 1, 0, 2, 2, 1, 0, 1, 2, 1, 2, 0, 1, 2,
]
const signs = ['ring', 'key', 'pen']
// Each contract has a visible incentive that the client may bluff against.
const rebateByDeal = [0, 2, 1, 2, 0, 1, 2, 1]
const rebate = (s: Table<Pact>) => (s.used ? rebateByDeal[s.data.deals[s.round - 1]] : -1)
export type Pact = {
  person: number
  writers: number[]
  queue: number[]
  offer: number[][]
  chosen: number[]
  links: number[]
  signed: number
  clauses: number[]
  author: number
  record: number[][]
  deals: number[]
  pile: number[]
  cash: number[]
  combos: number[]
}
function info(k: number, target: number) {
  const cat = category[k]
  const detail = cat === target ? join([titles[cat], w('+2 клиенту', '+2 for client')]) : titles[cat]
  return pick(clauses[k], detail, signs[cat])
}
const unit = w('душ', 'souls')
function identities(s: Table<Pact>) {
  return s.data.writers.map((i) => {
    const record = s.data.record[i],
      n = record.reduce((a, b) => a + b, 0)
    const taste = n
      ? join([titles[best(record)], w(record[best(record)] + ' / ' + n)])
      : w('Досье пусто', 'No history')
    return pick(w(s.seats[i].name), taste, 'quill')
  })
}
function seal(d: Pact) {
  return d.chosen[d.signed]
}
export default setGame<Pact>({
  goal: w(
    'Соберите больше всех душ. Подсовывайте условия и угадывайте выбор.',
    'Most souls wins. Write tempting terms and predict signatures.',
  ),
  special: {
    description: w(
      'Пари · угадали строчку ещё +2, промах −1',
      'Wager · right prediction earns 2 extra, wrong costs 1',
    ),
    offered: (s, i) => s.phase === 1 && s.data.person !== i,
    bot: (s, i) => s.round >= 7 || (s.data.writers.includes(i) && die(s, 4) === 0),
  },
  tagline: w('Бессмертие в пожизненную рассрочку.', 'Immortality. Pay monthly for life.'),
  action: w('Новый договор', 'New contract'),
  unit,
  extraGuide: [
    w(
      'В каждом договоре один тип условий даёт клиенту 2 души. Можно подписать другое условие и заработать 3, если никто его не предсказал. Угадывание автора оплачивается отдельно.',
      'One type of clause earns the client 2 souls. Pick a different type and earn 3 if nobody predicted that clause. Guessing its author pays separately.',
    ),
  ],
  guide: [
    w(
      'По очереди подписывайте сделки. Соберите больше душ. Три тайных автора добавляют по одному условию. Остальные получают готовые предложения.',
      'Take turns signing deals. Collect the most souls. Three secret authors add one clause each. The rest get the shortlist.',
    ),
    w(
      'Клиент выбирает одно из трёх зол. Автор получает 2 души. Все остальные ставят на выбор клиента. Попадание даёт душу, на своё условие ставить нельзя.',
      'The client picks the lesser evil. Its author earns 2 souls. Everyone else predicts the choice for 1 soul. Authors cannot back themselves.',
    ),
    w(
      'Клиент угадывает автора за 3 души. Если ошибётся, автору ещё 1. Досье учитывает прошлые предложения, даже отвергнутые.',
      'Guess the author as client for 3 souls. Miss and the author gets 1 more. Profiles include rejected past offers.',
    ),
    w(
      'Контракты действуют до конца партии. Бессмертие удваивает плату всем прежним авторам свадеб, а новая свадьба при бессмертии тоже оплачивается дважды.',
      'Signed deals persist. Immortality pays all prior wedding authors again. While immortal every new wedding also pays twice.',
    ),
  ],
  setup(s) {
    const n = s.seats.length
    s.total = n < 6 ? 2 * n : n
    const order = shuffle(
      s,
      s.seats.map((_, j) => j),
    )
    return {
      person: 0,
      writers: [],
      queue: order,
      offer: [],
      chosen: [],
      links: [],
      signed: -1,
      clauses: [],
      author: -1,
      record: order.map(() => [0, 0, 0]),
      deals: [0, ...shuffle(s, [2, 3, 4, 5, 6, 7, 0, 6].slice(0, s.total - 2).concat(1))],
      pile: [],
      cash: [],
      combos: [],
    }
  },
  deal(s) {
    const d = s.data,
      k = (s.round - 1) % d.queue.length
    d.person = d.queue[k]
    d.writers = shuffle(
      s,
      [1, 2, 3].map((v) => d.queue[(k + v) % d.queue.length]),
    )
    if (d.pile.length < 9)
      d.pile = shuffle(
        s,
        clauses.map((_, j) => j),
      )
    if (s.round === 1) {
      // Even if each writer pursues the rebate, the opening client can bluff.
      const first = [0, 3, 4, 1, 6, 7, 2, s.used ? 11 : 9, 10]
      d.pile = [...first, ...d.pile.filter((q) => !first.includes(q))]
    }
    if (d.deals[s.round - 1] === 1 && !d.clauses.includes(0) && !d.pile.slice(0, 9).includes(0))
      d.pile = [0, ...d.pile.filter((x) => x !== 0)]
    d.offer = s.seats.map((_, j) => (d.writers.includes(j) ? shuffle(s, d.pile.splice(0, 3)) : []))
    d.chosen = []
    d.links = []
    d.signed = -1
    d.author = -1
    d.cash = []
  },
  options(s, i) {
    const d = s.data,
      name = s.seats[d.person].name,
      client = i === d.person,
      writer = d.writers.includes(i),
      thing = contracts[d.deals[s.round - 1]]
    const label = join([thing, w(name)])
    const target = rebate(s)
    const incentive = target < 0 ? undefined : titles[target]
    const stat = w('Сделок ' + d.clauses.length, 'Signed ' + d.clauses.length)
    if (s.phase === 0) {
      const headline = writer
        ? w('Что впишем в договор?', 'What’s the catch?')
        : w('Авторы готовят подвох', 'The authors are writing')
      return {
        label,
        stat,
        headline,
        help:
          writer && incentive
            ? w(
                'За подпись вам +2. Клиенту +2 за «' + incentive[0] + '».',
                'Earn 2 if signed. Client gets 2 for ' + incentive[1] + '.',
              )
            : writer
              ? w(
                  'Если ' + name + ' выберет вашу строчку, вы получите 2 души.',
                  'Earn 2 souls if ' + name + ' chooses your line.',
                )
              : w(
                  'Дальше ' + name + ' выберет одно условие. Остальные попробуют угадать выбор.',
                  name + ' will pick a clause. Everyone else predicts their choice.',
                ),
        options: d.offer[i].map((k) => info(k, target)),
      }
    }
    if (s.phase === 1) {
      const ids = d.links.map((_, j) => j).filter((j) => d.links[j] !== i)
      const matches = d.chosen.filter((k) => category[k] === target).length
      const advice =
        incentive && client && matches === 0
          ? w(
              'Льгот нет. +3, если никто не угадает строку.',
              'No rebate. Earn 3 if nobody predicts your choice.',
            )
          : incentive && client && matches === d.chosen.length
            ? w('Любая строка даёт +2. Затем угадайте автора.', 'All clauses pay 2. Guess the writer next.')
            : undefined
      return {
        label,
        stat,
        headline: client
          ? w('На что вы согласны?', 'What can you live with?')
          : w('Что выберет ' + name + '?', 'What will ' + name + ' choose?'),
        help:
          advice ??
          (incentive
            ? client
              ? w(
                  '«' + incentive[0] + '» +2. Другая строка +3, если никто не угадал.',
                  incentive[1] + ' +2. Another type +3 if nobody predicts it.',
                )
              : w(
                  'Угадайте за 1. Клиенту +2 за «' + incentive[0] + '» или +3 за блеф.',
                  'Guess for 1. Client gets 2 for ' + incentive[1] + ' or 3 for a bluff.',
                )
            : client
              ? w(
                  'Выберите одну строчку. Потом угадайте автора за 3 души.',
                  'Accept one clause. Then guess who wrote it for 3 souls.',
                )
              : writer
                ? w(
                    'Своё условие скрыто. Угадайте чужое за 1 душу.',
                    'Your own clause is hidden. Predict a rival’s success for 1 soul.',
                  )
                : w('Верная ставка принесёт 1 душу.', 'Earn 1 soul for guessing right.')),
        options: ids.map((j) => info(d.chosen[j], target)),
      }
    }
    const line = clauses[seal(d)]
    return {
      label,
      stat,
      headline: client
        ? w('Кто это придумал?', 'Who wrote this?')
        : w('Подписано. Кто автор?', 'Signed. Who wrote it?'),
      help: line,
      notes: client
        ? [
            w(
              'Под именем — любимый тип прошлых предложений.',
              'Under each name is their favourite kind of clause.',
            ),
          ]
        : [w(name + ' выбирает автора.', name + ' is guessing the author.')],
      options: client ? identities(s) : [],
    }
  },
  bot(s, i, l) {
    const d = s.data
    const target = rebate(s)
    if (target >= 0 && l !== 'easy' && s.phase < 2) {
      const writer = d.writers.includes(i)
      const allowed = s.phase === 0 ? d.offer[i] : d.chosen.filter((_, k) => !writer || d.links[k] !== i)
      const client = d.person === i
      // Predict from the visible shortlist only. A single obvious favourite
      // gives the client a reason to bluff. Repeated themes split predictions.
      const favorites = allowed.filter((k) => category[k] === target).length
      const bluff = client && favorites === 1 && die(s, 100) < (l === 'hard' ? 32 : 22)
      return best(
        allowed.map((k) => {
          const matches = category[k] === target
          const style = s.phase === 0 && category[k] === i % 3 ? 0.3 : 0
          const reward = matches !== bluff ? (l === 'hard' ? 1.2 : 0.51) : 0
          return reward + style + die(s, 10000) / 10000
        }),
      )
    }
    if (!s.phase) {
      const offers = d.offer[i]
      return l === 'easy' ? die(s, 3) : best(offers.map((k) => Number(category[k] === i % 3) * 3 + die(s, 3)))
    }
    if (s.phase === 1) return die(s, d.writers.includes(i) ? 2 : 3)
    const cat = category[seal(d)]
    return l === 'easy' ? die(s, 3) : best(d.writers.map((j) => d.record[j][cat] + die(s, 3)))
  },
  resolve(s) {
    const d = s.data
    if (!s.phase) {
      d.links = shuffle(s, d.writers)
      d.chosen = d.links.map((j) => d.offer[j][s.votes[j]])
      return
    }
    if (s.phase === 1) {
      d.signed = s.votes[d.person]
      d.author = d.links[d.signed]
      d.cash = s.votes.map((n, i) =>
        i === d.person ? 0 : Number(d.links.filter((j) => j !== i)[n] === d.author),
      )
      return
    }
    const a = d.author,
      c = d.person,
      right = d.writers[s.votes[c]] === a,
      clause = seal(d)
    const guessed = d.cash.slice()
    d.cash = d.cash.map((n, i) => (played(s, i) ? (n ? 3 : -1) : n))
    const target = rebate(s)
    const clientReward = target < 0 ? 0 : category[clause] === target ? 2 : guessed.some(Boolean) ? 0 : 3
    d.cash[c] = (right ? 3 : 0) + clientReward
    d.cash[a] += right ? 2 : 3
    const bonus = d.cash.map((_, i) =>
      s.traits?.[i] === 0 && a === i ? 2 : s.traits?.[i] === 1 && guessed[i] ? 1 : 0,
    )
    d.cash = d.cash.map((n, i) => n + bonus[i])
    const oldImmortal = d.deals.slice(0, s.round - 1).includes(1),
      immortal = d.deals[s.round - 1] === 1
    if (immortal)
      d.clauses.forEach((v, k) => {
        if (v === 0) {
          const j = d.combos[k]
          d.cash[j] += 2
        }
      })
    if (clause === 0 && (oldImmortal || immortal)) d.cash[a] += 2
    d.combos.push(a)
    d.clauses.push(clause)
    d.links.forEach((author, j) => d.record[author][category[d.chosen[j]]]++)
    s.scores = s.scores.map((n, j) => n + d.cash[j])
    const name = s.seats[a].name,
      more: Words[] =
        (immortal && d.clauses.includes(0)) || (oldImmortal && clause === 0)
          ? [w('Вечные свадьбы · ещё 2 души за каждую', 'Endless weddings · 2 extra souls each')]
          : []
    const choice =
      clientReward === 2
        ? w('Льгота +2', 'Rebate +2')
        : clientReward === 3
          ? w('Блеф +3', 'Bluff +3')
          : w('Блеф раскрыт +0', 'Bluff called +0')
    if (target >= 0) more.push(join([w(s.seats[c].name), choice]))
    return {
      positive: right,
      feedback: d.cash.map((v, i) =>
        join([
          i === c
            ? right
              ? w('Автор угадан', 'Found the author')
              : w('Промах по автору', 'Wrong author')
            : i === a
              ? w('Выбрали вас', 'Your clause was signed')
              : guessed[i]
                ? w('Строчка угадана', 'Correct prediction')
                : w('Ставка мимо', 'Missed prediction'),
          ...(i === c && target >= 0 ? [choice] : []),
          ...(played(s, i)
            ? [w('пари ' + (guessed[i] ? '+2' : '−1'), 'wager ' + (guessed[i] ? '+2' : '−1'))]
            : []),
          ...(bonus[i] ? [w('бонус +' + bonus[i], 'perk +' + bonus[i])] : []),
          w('Итого ' + delta(v), 'Total ' + delta(v)),
        ]),
      ),
      headline: join([
        right ? w('Угадали!', 'Correct guess!') : w('Обман удался!', 'Bluff worked!'),
        w('Автор — ' + name, 'Author — ' + name),
      ]),
      help: clauses[clause],
      labels: d.cash.map((v) => w(delta(v))),
      notes: [...more, ...d.links.map((j, m) => join([w(s.seats[j].name), clauses[d.chosen[m]]]))],
    }
  },
  end: (s) => rank(s, unit),
  world(s) {
    const d = s.data
    return {
      variant: d.deals[s.round - 1],
      marks: d.clauses,
      props: d.deals.slice(0, d.clauses.length).map(String),
      cast: d.clauses.map((k) => signs[category[k]]),
    }
  },
})
