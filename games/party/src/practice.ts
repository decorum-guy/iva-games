import { create } from './engine'
import type { RailView, Rail } from './nightline/rules'
import { delta, sum } from './table'
import type { Id } from './meta'
import { w, type Words, type Table } from './table'
// A practice run has its own RNG, table and undo stack. Never send these commands to a live room.
export function practice(id: Id, names: string[]) {
  const seats = names.slice(0, 4).map((name, i) => ({ name, bot: i ? ('hard' as const) : undefined }))
  // A normal four-player deal with a reachable rival connection on night two.
  // The actual prices, deliveries, bids and orders still come from the game.
  if (id === 'nightline') return create(id, seats, 3701, 0)
  for (let seed = 1; seed < 100; seed++) {
    const s = create(id, seats, seed, 0)
    if (id !== 'fine-print' || s.phase === 1) return s
  }
  throw Error('Practice opening')
}
export const practiceRounds = 3
export const railGoal = 40

// Keep engine indices intact. All displayed choices must still go through choose().
// Start with two steel lines. The second night connects to a rival who
// can supply a missing good. The third night uses the entire normal table.
export function guidedMoves(d: RailView, night: number) {
  if (night >= 3) return d.choices
  const { visited } = d.companies[0]
  return d.choices.filter((m) => {
    if (d.stage === 0)
      return m.kind === 'lay' && !m.premium && d.stations[m.path[1]] !== 0 && d.product[m.path[1]] === 2
    return m.kind === 'travel' && !visited.includes(m.key)
  })
}
const lessons: Record<Id, Words[][]> = {
  'hungry-house': [
    [
      w(
        'Сравните пары чисел под гостями. Вожак попадёт к двум волкам, если отдадите его Дому.',
        'Compare the totals. Give the Alpha away and it joins two wolves.',
      ),
    ],
    [
      w(
        'Попробуйте эхо перед выбором. Оно удвоит только число на карте.',
        'Try Echo before seating a guest. It doubles the printed number only.',
      ),
    ],
  ],
  'carry-on': [
    [
      w(
        'Назовите 3 т. Так можно напугать соседей, а взять меньше.',
        'Declare 3 t to scare the others. You can pack less.',
      ),
      w(
        'Попробуйте 2 т. Если станет тесно, все ящики по 3 т вылетят первыми.',
        'Try loading 2 t. If overloaded, all 3 t cases go first.',
      ),
    ],
    [
      w(
        'Теперь учтите тариф. Правдивое обещание продлит серию.',
        'Look at the fare. Honesty builds your streak.',
      ),
      w('Если рискуете, включите баллон до выбора груза.', 'Before loading you can switch on the balloon.'),
    ],
  ],
  'first-line': [
    [
      w(
        'Откройте террасу. Сегодня это стоит 2, а места останутся до конца.',
        'Try a terrace. Pay 2 today, keep the seats forever.',
      ),
      w(
        'Вы получаете комиссию. Сосед заберёт выручку сверх неё.',
        'Take the fee. The neighbour keeps the excess sales.',
      ),
    ],
    [
      w('Попробуйте завлечь туристов готовой комиссией.', 'Try offering a fee this time.'),
      w(
        'Отправьте автобус туда, где мест побольше. Следите за кассой соседа.',
        'Send a bus to a large café. Watch the neighbour’s profits.',
      ),
    ],
  ],
  'fine-print': [
    [
      w(
        'Сейчас вы клиент. Подпишите самое терпимое условие.',
        'You are the client. Pick the least awful clause.',
      ),
      w(
        'Возьмите +2 за тему или попробуйте обмануть всех за +3.',
        'Take 2 for the theme or try to fool everyone for 3.',
      ),
      w('Угадайте автора. В первый раз досье пустое.', 'Guess the author. There is no history yet.'),
    ],
    [
      w('Теперь вы автор. Не выдавайте свой стиль.', 'Now you write. Disguise your style.'),
      w('Выберите чужую строку, которую, по-вашему, подпишут.', 'Predict which rival clause will be signed.'),
    ],
  ],
  'on-air': [
    [
      w(
        'У вас камера. Совместите героя с заданием. Его запомнят навсегда.',
        'You run the camera. Your choice goes on record.',
      ),
    ],
    [
      w(
        'У вас другая роль. Выберите деталь нового героя.',
        'New role. Match your detail to the new subject.',
      ),
    ],
    [w('Мэр возвращается. Вспомните, кого показала камера.', 'The mayor is back. Remember the first shot.')],
  ],
  nightline: [
    [
      w(
        'Наберите ' + railGoal + ' за три ночи. Постройте путь, затем отправьте поезд.',
        'Reach ' + railGoal + ' in three nights. Build a track, then send a train.',
      ),
      w(
        'Город выдаёт ящик. У двух разных ящиков уже есть покупатель.',
        'A city gives a crate. Two different crates are enough to fill an order.',
      ),
    ],
    [
      w(
        'Стройте от флага или своего пути. В уроке видны пути к стали.',
        'Build from your flag or tracks. Practice shows lines to steel.',
      ),
      w(
        'Что важнее — выручка сейчас или пара для заказа завтра?',
        'More cash tonight or a pair for an order tomorrow?',
      ),
    ],
    [
      w(
        'Ставки тайные. При равенстве — от ♛ по кругу. Пас бесплатный.',
        'Bid in secret. Ties go clockwise from ♛. Pass for free.',
      ),
      w(
        'Ваш план на ночь. Выберите сами, затем отправьте поезд.',
        'Plan your night. Choose an investment, then send a train.',
      ),
      w('Рейс остаётся при любом вложении. Куда теперь?', 'Every investment leaves you a trip. Where to?'),
    ],
  ],
}
export function coach(s: Table) {
  if (s.id === 'nightline') {
    const d = s.data as Rail
    const c = d.companies[0]
    if (s.recap && s.round === 1)
      return w(
        'Путь остаётся в активах. Каждый ящик стоит ещё 1.',
        'The track stays in your assets. Each crate adds 1.',
      )
    if (s.recap && s.round === 2)
      return c.stock.filter(Boolean).length >= 2
        ? w(
            'Есть пара. Завтра её можно продать вместо стройки.',
            'Pair ready. Tomorrow you can sell it instead of building.',
          )
        : w(
            'Два одинаковых. Добавьте третий или привезите другой для пары.',
            'Two alike. Get a third or bring a different crate for a pair.',
          )
    if (s.recap) {
      const missing = railGoal - s.scores[0]
      return missing <= 0
        ? w(
            'Цель достигнута! В полной игре обгоните всех за 24 ночи.',
            'Goal reached! In a full game, finish ahead after 24 nights.',
          )
        : w(
            'До цели ещё ' + missing + '. Верните ход и сравните доход от рейсов.',
            'Short by ' + missing + '. Undo your move and compare the fares.',
          )
    }
    if (d.receipts?.[0]?.kind === 'order')
      return w(
        'Заказ заменил стройку. Рейс по-прежнему ваш.',
        'You sold instead of building. You still have your trip.',
      )
    if (s.round === 3 && s.phase === 1 && d.notice[0]) {
      const status = d.notice[0]
      const pair = c.stock.filter(Boolean).length > 1
      return w(
        status[0] + (pair ? ' · Что выгоднее?' : ' · Как обойтись без пары?'),
        status[1] + (pair ? ' · Which plan pays?' : ' · What if you lack a pair?'),
      )
    }
    if (s.round === 3 && s.phase === 2 && d.work[0] && d.receipts?.[0]) {
      const worth = delta(d.receipts[0].worth)
      return w(
        d.work[0][0] + ' · капитал ' + worth + '. Куда отправим поезд?',
        d.work[0][1] + ' · worth ' + worth + '. Where next?',
      )
    }
    if (s.round === 3 && s.phase === 1 && sum(c.stock) > 0 && c.stock.filter(Boolean).length === 1)
      return w(
        'Готового заказа пока нет. Как получить больше капитала?',
        'No order ready yet. How can you grow your worth?',
      )
  }
  if (s.recap && s.round === 2)
    return w('Сейчас решите, как зарабатывать дальше.', 'Choose how to score from here.')
  if (s.recap)
    return w(
      'Верните ход и сравните исходы. Или двигайтесь дальше.',
      'Undo to compare the outcome, or continue.',
    )
  const list = lessons[s.id][s.round - 1] ?? [
    w(
      'Бонус уже действует. Посмотрите, как изменится результат.',
      'Your new perk is active. Check how it changes your score.',
    ),
  ]
  return list[s.phase] || list[0]
}
