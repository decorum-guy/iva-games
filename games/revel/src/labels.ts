import { capacity, END, FINALE, HZ, intercept, isStage, near, venue, type Site } from './engine';
import type { Session } from './session';
type Phrase = [string, string];
const kinds: Record<Site['kind'], Phrase> = {
  theatre: ['Театр', 'Theatre'],
  square: ['Площадь', 'Square'],
  song: ['Партитура', 'Score'],
  artist: ['Артисты', 'Artists'],
  workshop: ['Мастерская', 'Workshop'],
  wardrobe: ['Ателье', 'Tailor'],
};
export const melodies = ['Solo', 'Bolero', 'Canal', 'Fiamma'];
export function address(v: Site) {
  return String.fromCharCode(65 + (v.id % 5)) + (1 + Math.floor(v.id / 5));
}
export const name = (v: Site, i: number) =>
  address(v) + ' · ' + kinds[v.kind][i] + (v.tune ? ' ' + melodies[v.tune] : '');
export function clock(tick: number) {
  const n = Math.ceil(Math.max(0, tick) / HZ);
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
const messages: Record<string, Phrase> = {
  arrived: ['Остановка. Откройте «Дело»', 'At a stop. Open Business'],
  show: ['Билеты проданы', 'Tickets sold'],
  join: ['Зрители с вами', 'Joined your parade'],
  full: ['Нет мест. Дайте шоу', 'Parade full. Put on a show'],
  star: ['Аншлаг! Двойная касса', 'Sold out! Double gross'],
  stage: ['Найдите театр или площадь', 'Find a theatre or square'],
  busy: ['Сцена на перерыве', 'Stage on break'],
  few: ['Соберите хотя бы 10 зрителей', 'Gather at least 10 fans'],
  late: ['Салют стоит 600 в финале', 'Fireworks cost 600 in the finale'],
  duet: ['Совместное шоу', 'Duet'],
  rest: ['Дайте оркестру передышку', 'Let the band catch its breath'],
  royalty: ['Не хватает на мелодию. Выберите Solo', 'Cannot pay royalties. Pick Solo'],
  empty: ['Выберите место со зрителями', 'Pick a spot with fans'],
  lost: ['Зрители ушли к сопернику', 'Poached by a rival'],
  steal: ['Вы увели зрителей', 'Fans won over'],
  dash: ['Рывок! Оркестр отдыхает', 'Sprint! Band resting'],
  music: ['Новая мелодия', 'New tune'],
  buy: ['Вы купили права', 'Rights purchased'],
  funds: ['Не хватает монет или место занято', 'Need coins or a free spot'],
  rate: ['Новый тариф', 'Rate updated'],
  shop: ['Посетите мастеров', 'Visit the makers'],
  up: ['Оркестр стал сильнее', 'Parade upgraded'],
  invalid: ['Условия изменились. Проверьте доли', 'Terms changed. Check shares'],
  offer: ['Предложение отправлено', 'Offer sent'],
  deal: ['Сделка заключена', 'Deal closed'],
  refused: ['Сделка отменена', 'Deal declined'],
  loan: ['Получен заём', 'Loan received'],
  repay: ['Долг погашен', 'Loan repaid'],
};
export function hint(s: Session, i: number) {
  const a = s.state,
    p = s.player,
    v = venue(a, p),
    wait = Math.ceil((p.ready - a.tick) / HZ);
  if (s.tut >= 0) {
    const steps: Phrase[] = [
      ['Соберите зрителей. Нажмите «Играть»', 'Gather fans. Press Music'],
      ['Нажмите на театр D3 справа', 'Tap theatre D3 on the right'],
      near(p, 13) > 0
        ? ['Идём к театру D3…', 'On the way to D3…']
        : ['Заработайте на билетах. Нажмите «Шоу»', 'Earn ticket money. Press Show'],
      wait > 0
        ? ['Вы на хвосте. Передышка ' + wait + ' с', 'You crossed the tail! Rest for ' + wait + 's']
        : ['Соперник рядом. Нажмите «Играть»', 'Rival in reach. Press Music'],
    ];
    return (s.retry ? ['Ещё раз · ', 'Retry · '][i] : '') + (steps[s.tut]?.[i] ?? '');
  }
  if (a.tick - p.when < 25 && messages[p.notice])
    return messages[p.notice][i] + (p.amount ? (p.amount > 0 ? ' +' : ' ') + p.amount : '');
  if (s.map) return ['Выберите место на карте', 'Choose your next stop'][i];
  if (
    a.players.some((q) => q.team !== p.team && q.guard <= a.tick && intercept(p, q) >= 0) &&
    wait <= 0 &&
    p.crowd < capacity(p)
  )
    return ['Хвост рядом! Сыграйте перехват', 'Tail in reach! Play to steal'][i];
  if (p.target >= 0 && near(p, p.target) > 0)
    return ['Идём · ', 'Heading to '][i] + name(a.sites[p.target], i);
  if (v && !v.fans && !p.crowd)
    return ['Здесь пусто. Нажмите на место со зрителями', 'Empty. Tap a stop with fans'][i];
  if (!p.crowd) return ['Нажмите «Играть», чтобы собрать зрителей', 'Press Music to attract fans'][i];
  if (!p.shows && p.crowd < 10) return ['Выберите место с 10 зрителями', 'Choose a spot with 10 fans'][i];
  if (!p.shows)
    return v && isStage(v) && v.until <= a.tick
      ? ['Нажмите «Шоу» для продажи билетов', 'Press Show to sell tickets'][i]
      : ['Идите в театр или к фонтану', 'Head to a theatre or fountain'][i];
  if (v?.id === a.star) {
    if (v.until > a.tick) return ['Перерыв · ', 'Intermission · '][i] + clock(v.until - a.tick);
    if (p.crowd < 50) return ['Для ×2 соберите 50 зрителей', 'Gather 50 fans for ×2'][i];
    if (p.tune !== a.festival)
      return ['Для ×2 выберите в «Деле» ', 'For ×2 choose in Business · '][i] + melodies[a.festival];
    return ['Двойная касса! Нажмите «Шоу»', 'Double sales! Press Show'][i];
  }
  if (a.tick >= FINALE && END > a.tick)
    return ['Финал! Купите салют в «Деле»', 'Finale! Buy fireworks in Business'][i];
  if (v && !isStage(v)) return ['Откройте «Дело» на этой остановке', 'Open Business at this stop'][i];
  if (v && p.crowd >= 10 && a.tick >= v.until)
    return ['Сыграйте шоу или соберите ещё зрителей', 'Stage a show or attract more fans'][i];
  return ['Выберите место · в моде ', 'Choose a stop · trending '][i] + melodies[a.festival];
}
