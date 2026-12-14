import { forecast, type City, type LedgerItem, type Offer } from '../core/city'
import { coordinate } from '../core/board'
import { animationMS, contacts } from '../art/motion'

// Every value shown during the film comes from the same clock as the feet.
// The wallet belongs to the city at departure, including in an archived
// replay. An actual live settlement delivers a fresh city with time = -1.
export function receipt(city: City, path: number[], offers: Offer[], time: number) {
  const film = time >= 0
  const paid = time >= animationMS
  const count = film ? contacts.filter((ms) => time >= ms).length : path.length
  const prefix = path.slice(0, count)
  const { net, items } = forecast(city, prefix, offers)
  const balances = paid ? city.cash.map((c, i) => c + net[i]) : city.cash
  return { net, items, count, balances, film, paid }
}

// Collapse only matching guide fees. A hotel and a booth in its yard,
// differing prices and the owner's cut always keep distinct lines.
export type Row = { item: LedgerItem; owners: number[]; amount: number }
export function rows(items: LedgerItem[], player: number) {
  const list: Row[] = []
  for (const item of items) {
    if (item.payee !== player || item.step < 0) continue
    const match = item.source === 'tip' && list.find(({ item:a }) =>
      a.source === 'tip' && a.tile === item.tile && a.amount === item.amount)
    if (match) {
      match.owners.push(item.owner)
      match.amount += item.amount
    } else list.push({ item,owners:[item.owner],amount:item.amount })
  }
  return list
}

type Label = (ru:string, en:string) => string
export function feeLine({item,owners}: Row, t: Label) {
  const n = owners.length
  return n + t(' будки по ', ' booths × ') + item.amount
}

export function detail(row: Row, t: Label) {
  const { item,amount } = row
  const at = coordinate(item.tile)
  const what = item.source === 'hotel' ? t('вид','view') :
    item.source === 'booth' ? t('будка','booth') :
    item.source === 'festival' ? t('фестиваль','festival') :
    row.owners.length === 1 ? t('гиду','fee') : feeLine(row,t)
  return row.owners.length > 1 ? at + ' · ' + what + ' → +' + amount : at + ' ' + what + ' +' + amount
}

export function gains(list: Row[], t: Label) {
  return list.filter((a) => a.amount > 0).map((a) => detail(a,t)).join(' · ')
}

// Use only the steps already taken. A later foot can still cancel a view.
// Once the party stops, keep explaining a crushed room even on a quiet
// final step. Positive rows always describe the same prefix as the total.
export function caption(bill:ReturnType<typeof receipt>, path:number[], names:string[], t:Label) {
  const { count,items,net } = bill
  const current = items.filter((a) => count > 0 && a.step === count - 1)
  const hit = current.find((a) => a.reason === 'fold')
  const booths = current.filter((a) => a.source === 'booth')
  const finalHit = count === 3 && !booths.length && items.find((a) => a.reason === 'fold')
  const folded = hit || finalHit
  const title = hit ? coordinate(hit.tile) + t(' под лапой',' squashed') :
    booths.length ? t('Снимок на ','Photo at ') + coordinate(booths[0].tile) :
    count ? path.slice(0,count).map(coordinate).join(' → ') : t('Поднимает лапу','Foot in the air')
  if (folded) {
    const i = folded.owner
    const plot = coordinate(folded.tile)
    const why = names[i] + t(' · Плюш смял отель на ' + plot + '. За этот отель 0 за всю прогулку.',
      ' · Plush squashed the hotel at ' + plot + '. That hotel earns 0 for this walk.')
    const label = count < 3 ? t('Пока +','So far +') : t('Итого +','Total +')
    const other = net[i] > 0 ? label + net[i] + ' · ' + gains(rows(items,i),t) : ''
    return { title,why,other }
  }
  if (booths.length) {
    const fees = current.filter((a) => a.source === 'tip')
    const who = booths.map((a) => names[a.owner] + ' +' + a.amount).join(' · ')
    const share = fees.reduce((sum,a) => sum + a.amount,0)
    return { title,why:who,other:t('Гид · ','Guide · ') + names[fees[0].payee] + ' +' + share }
  }
  const why = count === 3 ? t('Прогулка окончена. Считаем по одному разу за отель.','Walk complete. Count each hotel once.') :
    t('Отель рядом с шагом получит за вид, если Плюш не наступит на него позже.','A hotel next to a step earns room income unless Plush squashes it later.')
  return { title,why,other:'' }
}
