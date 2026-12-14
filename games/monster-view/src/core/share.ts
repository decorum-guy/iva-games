import { branches, fountain, includes, neighbours, onBoard } from './board'
import { guide, seats, venues, version, walks, type City, type Offer } from './city'
import { summary, type Trip } from './play'

// A postcard is one revealed walk only. No account data, original names,
// presence, bot strategy, seed, clocks, room or future hidden festivals.
export function share(trip: Trip) {
  return { version, city:trip.city, offers:trip.offers, path:trip.path, result:summary(trip) }
}

const object = (v: unknown): v is Record<string,unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const shape = (v: unknown, keys: string[]): v is Record<string,unknown> =>
  object(v) && keys.length === Object.keys(v).length && keys.every(k => Object.hasOwn(v,k))
const index = (n: unknown, bound: number): n is number => Number.isInteger(n) && Number(n) >= 0 && Number(n) < bound
const distinct = (a: unknown[]) => new Set(a).size === a.length

function validCity(c: unknown): c is City {
  if (!shape(c,['cash','hotels','trail','turn','guides','festivals','priority'])) return false
  const {cash,hotels,trail,turn,guides,festivals,priority} = c
  if (!Array.isArray(cash) || cash.length < 2 || cash.length > 4 || !index(turn,walks)) return false
  const n = cash.length
  const player = (i: unknown) => index(i,n)
  if (!cash.every(x => index(x,31*turn+1)) || !Array.isArray(priority) ||
      priority.length !== n || !priority.every(player) || !distinct(priority)) return false
  if (!Array.isArray(hotels) || hotels.length !== n*3 ||
      !hotels.every(h => shape(h,['id','tile','owner','floors']) && index(h.id,n*3) &&
        h.owner === Math.floor(h.id/3) && onBoard(h.tile) && h.tile !== fountain && (h.floors===1 || h.floors===2)) ||
      !distinct(hotels.map(h => h.id)) || !distinct(hotels.map(h => h.tile))) return false
  if (!Array.isArray(trail) || !trail.length || trail.length>5 || !distinct(trail) ||
      !trail.every((t,i) => onBoard(t) && (!i || neighbours[t].includes(trail[i-1])))) return false
  if (turn%4===0 && (trail.length!==1 || trail[0]!==fountain)) return false
  if (!Array.isArray(guides) || guides.length!==walks || !guides.every(player) ||
      !seats(n).every(i => guides.filter(g => g===i).length===walks/n)) return false
  return Array.isArray(festivals) && festivals.length === Math.min(6,Math.floor(turn/4)+2) &&
    festivals.every(f => venues.includes(f)) && distinct(festivals)
}

// A downloaded file never becomes a session. Validate geometry before any
// model is created and recompute the receipt locally, including every zero.
export function readPostcard(text: string): Trip | undefined {
  if (text.length > 32768) return
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return }
  if (!shape(raw,['version','city','offers','path','result']) || raw.version!==version || !validCity(raw.city)) return
  const { city,offers,path } = raw
  if (!Array.isArray(path) || path.length!==3 || !path.every(onBoard) || !branches(city.trail,path).count) return
  const { targets } = branches(city.trail,[])
  const bid = (b: unknown): b is Offer => shape(b,['owner','tile','tip']) &&
    index(b.owner,city.cash.length) && b.owner !== guide(city) && index(b.tip,5) && !!b.tip &&
    onBoard(b.tile) && includes(targets,b.tile)
  if (!Array.isArray(offers) || offers.length>=city.cash.length ||
      !offers.every(bid) || !distinct(offers.map(b => b.owner))) return
  const trip = { city,offers,path,covered:[],timedOut:[] }
  try {
    if (JSON.stringify(summary(trip)) !== JSON.stringify(raw.result)) return
  } catch { return }
  return trip
}
