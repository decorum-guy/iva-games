import { rotate } from './board'
import { forecast } from './city'
import { practice, corner, original, promenade, shortcut } from './postcard'
import { act, type Match } from './play'

export const chapters = ['fold','first','views','second','corner','past','hit'] as const
export type Chapter = typeof chapters[number]
export const placing = (p: Chapter) => p === 'first' || p === 'second'
export const test = (p: Chapter) => p === 'past' || p === 'hit'
export const comparing = (p: Chapter) => p === 'views' || p === 'corner'
export const tariff = (p: Chapter) => p === 'second' || p === 'corner' ? corner : original

export function school(names: string[], p: Chapter, angle: number) {
  return practice(names, test(p) ? angle : 0, placing(p) ? undefined : tariff(p))
}

export function twoBills(m: Match) {
  const b = m.booths[1]
  if (!b) return []
  return [promenade,shortcut].map((path) => ({
    ...forecast(m.city,path,[{ ...b,owner:1 }]), path,
  }))
}

export function acceptBooth(m: Match, page: Chapter) {
  const b = m.booths[1], asked = tariff(page)
  return placing(page) && b?.tile === asked.tile && b.tip === asked.tip &&
    act(m,1,{ kind:'bid',value:b,lock:true },0)
}

export function grade(m: Match, p: Chapter, angle: number, guess?: number) {
  const b = m.booths[1]
  if (!b || !test(p) || !Number.isInteger(guess) || m.draft.length !== 3) return false
  const bill = forecast(m.city,m.draft,[{ ...b,owner:1 }])
  const room = bill.items.find((a) => a.source === 'hotel' && a.owner === 1)
  return m.draft[0] === rotate(original.tile,angle) && bill.net[1] === guess &&
    (p === 'past' ? room?.amount === 4 : room?.reason === 'fold' && room.step === 1)
}
