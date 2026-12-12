import { create } from './engine'
import type { Id } from './meta'
import { w, type Words, type Table } from './table'
// A practice run has its own RNG, table and undo stack. Never send these commands to a live room.
export function practice(id: Id, names: string[]) {
  const seats = names.slice(0, 4).map((name, i) => ({ name, bot: i ? ('hard' as const) : undefined }))
  for (let seed = 1; seed < 100; seed++) {
    const s = create(id, seats, seed, 0)
    if (id !== 'fine-print' || s.phase === 1) return s
  }
  throw Error('Practice opening')
}
export const lengthOf = (id: Id) => (id === 'nightline' ? 2 : 3)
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
        'В первый раз придётся рискнуть. Досье появится после сделки.',
        'Take a chance. Profiles build up as the game goes on.',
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
        'Выберите ветку стрелками. Подтвердите стройку клавишей Enter.',
        'Use arrows to pick a line. Press Enter to build it.',
      ),
      w('Отправьте поезд. Касса растёт, а город даёт товар.', 'Dispatch the train to earn cash and a crate.'),
    ],
    [
      w('Проведите путь к другому товару для заказа.', 'Extend to another commodity for an order.'),
      w('Сравните оплату с расходами на чужие рельсы.', 'Compare payout with tolls on rival tracks.'),
    ],
  ],
}
export function coach(s: Table) {
  if (s.recap && s.round === 2 && s.id !== 'nightline')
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
