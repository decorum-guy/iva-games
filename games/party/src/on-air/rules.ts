import { played, w, pick, die, shuffle, join, setGame, type Table } from '../table'
type Show = {
  order: number[]
  subject: number
  facts: number[]
  cues: number[]
  spots: number[][]
  shows: number[]
  awards?: number[]
  rating: number
  pressure: number
  correct: boolean[]
  shot: number
  ads: number
  word: number
}
const roles = [
  w('Камера', 'Camera'),
  w('Титры', 'Titles'),
  w('Звук', 'Sound'),
  w('Место', 'Location'),
  w('Реквизит', 'Props'),
]
const topics = [
  w('Выборы мэра', 'Mayor election'),
  w('Открытие курорта', 'Resort opening'),
  w('Первый контакт', 'First contact'),
]
const anchors = [w('Мэр', 'Mayor'), w('Курорт', 'Resort'), w('Гость', 'Visitor')]
const heads = [
  [
    w('Срочно! Выборы мэра', 'Breaking! A new mayor'),
    w('Мэр открывает плотину', 'Mayor opens a dam'),
    w('Мэр выступает в думе', 'Mayor addresses council'),
  ],
  [
    w('Новый курорт века', 'Resort of the century'),
    w('Где отдыхает мэр?', 'Where the mayor vacations'),
    w('Лучший пляж планеты', 'Beach of the year'),
  ],
  [
    w('Мы не одни!', 'We are not alone!'),
    w('Визит из космоса', 'Visitor from space'),
    w('Межпланетная дружба', 'Interplanetary friendship'),
  ],
]
const text = (rows: string[]) =>
  rows.map((x) => {
    const [r, e] = x.split('|')
    return w(r, e)
  })
const cards = [
  text(['Бобёр|Beaver', 'Партия леса|Forest Party', 'Хруст веток|Gnawing', 'Плотина|Dam', 'Бревно|Log']),
  text([
    'Чиновник|Official',
    'Партия порядка|Order Party',
    'Овации|Applause',
    'Ратуша|City hall',
    'Печать|Stamp',
  ]),
  text([
    'Краб|Crab',
    'Партия дна|Seabed Party',
    'Щёлк клешней|Clicking claws',
    'Аквариум|Aquarium',
    'Ракушка|Seashell',
  ]),
  text([
    'Вулкан|Volcano',
    'Горячие туры|Hot deals',
    'Грохот|Rumbling',
    'Кратер|Crater',
    'Огнетушитель|Extinguisher',
  ]),
  text([
    'Айсберг|Iceberg',
    'Вечная свежесть|Forever fresh',
    'Треск льда|Cracking ice',
    'Полюс|North Pole',
    'Варежки|Mittens',
  ]),
  text(['Пальма|Palm', 'Баунти-тур|Tropic tours', 'Шум прибоя|Waves', 'Лагуна|Lagoon', 'Кокос|Coconut']),
  text([
    'Тарелка|Saucer',
    'С Марса|From Mars',
    'Радиопомехи|Static',
    'Космодром|Spaceport',
    'Антенна|Antenna',
  ]),
  text([
    'Чайник|Teapot',
    'Из кухни|From the kitchen',
    'Свист|Whistle',
    'Буфет|Canteen',
    'Заварка|Tea leaves',
  ]),
  text(['Утка|Duck', 'Из камышей|From the reeds', 'Кряканье|Quacking', 'Пруд|Pond', 'Хлеб|Bread']),
]
const icons = ['beaver', 'mayor', 'crab', 'volcano', 'ice', 'palm', 'ufo', 'pot', 'duck']
const role = (s: Table<Show>, i: number) => (s.round - 1 + i) % s.seats.length
const camera = (s: Table<Show>) => s.seats.findIndex((_, j) => role(s, j) === 0)
const actual = (s: Table<Show>) => {
  const d = s.data
  return d.shows[d.subject] === 0 ? d.cues[0] : d.facts[d.subject]
}
const ad = w('Реклама', 'Ad break')
const channels = (d: Show) =>
  d.facts.flatMap((f, i) => (f < 0 ? [] : [join([anchors[i], cards[f][0]], ' — ')]))
export default setGame<Show>({
  goal: w(
    'Рейтинг от 8 и по чистому эфиру на каждую из трёх тем.',
    'Finish with 8+ rating and one perfect story per topic.',
  ),
  special: {
    description: w(
      'Прайм-тайм · чистый эфир ещё +2, при ошибке ещё −2',
      'Prime time · perfect gains 2 extra, mistakes cost 2 extra',
    ),
    offered: (s, i) => camera(s) === i && !s.data.spots[i].includes(-1),
    bot: (s) => s.data.rating < 8 && s.round > 1,
  },
  tagline: w('Независимые новости. Реальность зависит от нас.', 'Independent news. Reality depends on us.'),
  action: w('В студию', 'Back to studio'),
  unit: w('рейтинга', 'rating'),
  guide: [
    w(
      'Соберите восемь сюжетов вместе. Начинайте с 6 делений рейтинга. В финале нужно хотя бы 8 из 12 и по одной звезде за чистый эфир на каждую тему.',
      'Make eight stories together. Start at 6 rating. Finish at 8+ with one star for a perfect story on each topic.',
    ),
    w(
      'У каждого своя роль. До первого выхода в эфир режиссёр даёт подсказку одному из вас. Прочитайте её вслух. Всем нужно выбрать детали одного героя.',
      'Each person has a role. The director sends a clue to one of you. Read it aloud. Everyone must pick details of the same subject.',
    ),
    w(
      'Кого камера показала первым, тот и войдёт в историю. Для повторного сюжета сверяйтесь с архивом. Плашки и звуки могут иметь отдельное задание.',
      'The first thing the camera shows becomes fact. Follow the archive on later stories. Watch for separate title and audio cues.',
    ),
    w(
      'Всё верно — +2. Иначе −1 за ошибку, максимум −3. В повторном сюжете камера может дать рекламу. Она отменит штраф, но в следующем сюжете любая ошибка стоит на 1 дороже.',
      'Perfect story +2. Otherwise −1 per error up to −3. On reruns the camera can cut to ads. No penalty now, but mistakes cost 1 extra next time.',
    ),
  ],
  setup(s) {
    return {
      order: [0, 1, 0, 2, ...shuffle(s, [1, 0, 1, 2])],
      facts: [-1, -1, -1],
      shows: [0, 0, 0],
      rating: 6,
      awards: [],
      pressure: 0,
      subject: 0,
      cues: [],
      spots: [],
      correct: [],
      shot: 0,
      ads: 0,
      word: 0,
    }
  },
  deal(s) {
    const d = s.data,
      x = (d.subject = d.order[s.round - 1]),
      f = d.facts[x]
    const target = f < 0 ? 3 * x + die(s, 3) : f
    d.shot = -1
    d.correct = []
    d.cues = s.seats.map(() => target)
    // Late news sometimes mixes in a detail from a different, established story.
    d.word = 1 + die(s, s.seats.length - 1)
    if (s.round >= 4 && d.facts.some((q, i) => q >= 0 && i !== x)) {
      const c = shuffle(
        s,
        d.facts.filter((q, i) => q >= 0 && i !== x),
      )[0]
      d.cues[d.word] = c
    }
    d.spots = s.seats.map((_, i) => {
      const k = role(s, i),
        base = Math.floor(d.cues[k] / 3) * 3
      const pool = [base, base + 1, base + 2]
      if (!k && f >= 0 && s.round < 8 && d.ads < 2)
        return shuffle(s, [
          f,
          shuffle(
            s,
            pool.filter((q) => q !== f),
          )[0],
          -1,
        ])
      return shuffle(s, pool)
    })
  },
  options(s, i) {
    const d = s.data,
      r = role(s, i),
      x = d.subject,
      host = camera(s)
    const tip = (host + 1) % s.seats.length
    const informs = s.seats[tip].bot || i === tip
    const q = d.cues[d.word],
      name = cards[q][0]
    const teaser = w('Вам подскажут · ' + s.seats[tip].name, 'Listen to ' + s.seats[tip].name)
    const clue =
      d.facts[x] < 0
        ? informs
          ? join(
              [
                i === tip
                  ? w('Скажите всем · в кадре', 'Tell everyone · put on camera')
                  : w('Задание режиссёра · в кадре', 'Director requests'),
                cards[actual(s)][0],
              ],
              ' ',
            )
          : teaser
        : join([anchors[x], cards[actual(s)][0]], ' — ')
    const extra =
      q !== actual(s)
        ? [
            informs
              ? w(
                  'Исключение! ' + roles[d.word][0] + ' для героя «' + name[0] + '».',
                  'Exception! ' + roles[d.word][1] + ' for ' + name[1] + '.',
                )
              : w(
                  'Есть замена в задании. Слушайте ' + s.seats[tip].name + '.',
                  'There is a change. Listen to ' + s.seats[tip].name + '.',
                ),
          ]
        : []
    return {
      label: join([
        w('Вы · ' + roles[r][0], 'You · ' + roles[r][1]),
        d.pressure ? w('Без права на ошибку', 'Double pressure') : topics[x],
        ...(s.used && d.awards ? [d.awards.includes(x) ? w('★') : w('Нужна ★', 'Need ★')] : []),
      ]),
      headline: heads[x][d.shows[x]],
      help: clue,
      notes: [...extra, ...(channels(d).length ? [join(channels(d), '  /  ')] : [])],
      stat: join([
        w('Рейтинг ' + d.rating, 'Rating ' + d.rating),
        ...(s.used && d.awards ? [w('★ ' + d.awards.length + '/3')] : []),
      ]),
      labels: s.seats.map((_, j) => roles[role(s, j)]),
      options: d.spots[i].map((n) =>
        n < 0
          ? pick(ad, w('Спасти эфир', 'Save the show'), 'ad')
          : pick(cards[n][r], roles[r], !r ? icons[n] : ['', 'type', 'sound', 'pin', 'prop'][r]),
      ),
    }
  },
  bot(s, i, l) {
    const d = s.data,
      choices = d.spots[i],
      target = d.cues[role(s, i)]
    if ((l === 'easy' && die(s, 3) === 0) || (l === 'normal' && die(s, s.used ? 11 : 16) === 0))
      return die(s, 3)
    return choices.indexOf(target)
  },
  resolve(s) {
    const d = s.data,
      x = d.subject,
      h = camera(s),
      shots = s.votes.map((v, i) => d.spots[i][v])
    d.shot = shots[h]
    const paused = d.shot < 0
    d.correct = shots.map((f, i) => f === d.cues[role(s, i)])
    const errors = d.correct.filter((x) => !x).length
    const big = played(s, h)
    const edit = s.traits?.[0] === 0,
      scandal = s.traits?.[0] === 1
    const cost = paused
      ? 0
      : errors
        ? -Math.min(3, errors) -
          d.pressure -
          (big ? 2 : 0) +
          (edit && errors === 1 ? 1 : 0) -
          (scandal ? 1 : 0)
        : (edit ? 1 : scandal ? 3 : 2) + (big ? 2 : 0)
    if (d.facts[x] < 0) d.facts[x] = d.shot
    if (!paused && !errors && s.used && d.awards && !d.awards.includes(x)) d.awards.push(x)
    d.shows[x]++
    d.pressure = paused ? 1 : 0
    if (paused) d.ads++
    d.rating = Math.max(0, Math.min(12, d.rating + cost))
    s.scores = s.scores.map((n, i) => n + Number(d.correct[i] && !paused))
    const fact = cards[d.facts[x]][0]
    return {
      positive: cost >= 0,
      feedback: shots.map((f, i) => {
        const r = role(s, i)
        return paused
          ? w('Камера выбрала паузу. Итог не меняется.', 'The camera took a break. No rating change.')
          : join([
              ...(big ? [w('Прайм-тайм', 'Prime time')] : []),
              roles[r],
              cards[f][r],
              d.correct[i] ? w('верно', 'correct') : join([w('нужно', 'needed'), cards[d.cues[r]][r]], ' '),
              w('Ошибок команды ' + errors, 'Team errors ' + errors),
              ...(s.used && d.awards ? [w('★ ' + d.awards.length + '/3')] : []),
            ])
      }),
      headline: paused
        ? w('А сейчас — реклама!', 'And now, ads!')
        : !errors
          ? w('Идеальный эфир · +' + cost, 'Perfect show · +' + cost)
          : w('Накладка в эфире · ' + cost, 'On-air mix-up · ' + cost),
      help: paused
        ? w('Спаслись. Следующий промах дороже на 1.', 'Saved. Next mistake costs 1 more.')
        : w(
            anchors[x][0] + ' — ' + fact[0] + '. Рейтинг ' + d.rating + ' из 12.',
            anchors[x][1] + ' — ' + fact[1] + '. Rating ' + d.rating + ' of 12.',
          ),
      labels: shots.map((f, i) => (f < 0 ? ad : cards[f][role(s, i)])),
      notes: paused
        ? [w('Спонсор погоды — вчерашний день.', 'Weather sponsored by yesterday.')]
        : shots.map((f, i) => {
            const r = role(s, i)
            return join([
              roles[r],
              cards[f][r],
              d.correct[i] ? w('✓') : join([w('нужно', 'needed'), cards[d.cues[r]][r]], ' '),
            ])
          }),
    }
  },
  end(s) {
    if (s.round < s.total) return
    const n = s.data.rating,
      stars = s.used ? s.data.awards?.length : undefined,
      won = n >= 8 && (stars === undefined || stars === 3)
    return {
      won,
      winners: won ? s.seats.map((_, i) => i) : [],
      headline: won ? w('Премия за правду!', 'Best newsroom!') : w('Канал ушёл в отпуск', 'Station off air'),
      help:
        stars !== undefined
          ? w(
              'Рейтинг ' + n + ' (нужно 8) · ★ ' + stars + '/3',
              'Rating ' + n + ' (need 8) · ★ ' + stars + '/3',
            )
          : w(
              'Итоговый рейтинг ' + n + ' из 12. Для премии нужно 8.',
              'Final rating ' + n + '/12. You need 8 for the award.',
            ),
    }
  },
  world(s) {
    const d = s.data,
      f = d.facts[d.subject]
    return {
      variant: d.subject,
      cast: [s.recap ? (d.shot < 0 ? 'ad' : icons[d.shot]) : f < 0 ? 'live' : icons[f]],
      marks: [d.rating, d.shows[d.subject]],
      props: d.facts.map((f) => (f < 0 ? '' : icons[f])),
    }
  },
})
