import { die, join, pick, w, type Table, type Option } from './table'
import type { Id } from './meta'
export const perks: Partial<Record<Id, Option[]>> = {
  'hungry-house': [
    pick(w('Мал да удал', 'Small but mighty'), w('+2 за гостя с силой 1–2', '+2 for base 1–2')),
    pick(w('Скромный великан', 'Tiny giant'), w('+2 за гостя с силой 4–5', '+2 for base 4–5')),
  ],
  'carry-on': [
    pick(
      w('Честный контрабандист', 'Honest smuggler'),
      w('+1 за честную доставку', '+1 per honest delivery'),
    ),
    pick(w('Почётный лжец', 'Noble liar'), w('+3 за доставку с обманом', '+3 per dishonest delivery')),
  ],
  'first-line': [
    pick(
      w('Домашний курорт', 'Home resort'),
      w('+3 за 7 и более гостей у вас', '+3 for at least 7 visitors'),
    ),
    pick(
      w('Невыездной гид', 'Armchair guide'),
      w('+2 за всю группу с местами', '+2 for seating your full group'),
    ),
  ],
  'fine-print': [
    pick(
      w('Тайная знаменитость', 'Secret celebrity'),
      w('+2 если выбрали вашу строку', '+2 when your clause is signed'),
    ),
    pick(w('Вещий скептик', 'Psychic sceptic'), w('+1 за угаданную строчку', '+1 per correct prediction')),
  ],
  'on-air': [
    pick(
      w('Честный монтаж', 'Honest editing'),
      w('Чисто +1, один промах стоит 0', 'Perfect +1, one miss costs 0'),
    ),
    pick(
      w('Тихая сенсация', 'Quiet scandal'),
      w('Чисто +3, при ошибке ещё −1', 'Perfect +3, misses cost 1 extra'),
    ),
  ],
}
export function draft(s: Table) {
  return s.used && s.round === 2 && s.recap && !s.end ? perks[s.id] : undefined
}
export function bet(s: Table) {
  if (!draft(s)) return 0
  return die(s, 2)
}
export function award(s: Table) {
  if (!draft(s)) return
  s.traits =
    s.id === 'on-air'
      ? s.votes.map(() => Number(s.votes.filter((v) => v === 1).length > s.seats.length / 2))
      : s.votes.slice()
}
export function reminder(s: Table, i: number) {
  const n = s.traits?.[i]
  if (n === undefined) return
  const p = perks[s.id]?.[n]
  return p && join([p.title, p.detail!])
}
export const prompt = (id: Id) =>
  id === 'on-air'
    ? w(
        'Голосуйте за формат до финала. При ничьей — монтаж.',
        'Vote on the format for the rest of the game. Ties favour editing.',
      )
    : id === 'hungry-house'
      ? w(
          'Выберите дар до финала. Дом станет сильнее на 2 и ещё на 1 за игрока.',
          'Pick a lasting gift. House gains 2 plus 1 per player.',
        )
      : w('Выберите бонус до конца партии', 'Choose a perk for the rest of the match')
