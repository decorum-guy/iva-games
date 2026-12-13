import type { Id } from './meta'
export type Words = readonly [string, string]
export const w = (r: string, e = r): Words => [r, e]
export const join = (rows: Words[], sep = ' · '): Words =>
  w(rows.map((a) => a[0]).join(sep), rows.map((a) => a[1]).join(sep))
export type Level = 'easy' | 'normal' | 'hard'
export type Seat = { name: string; bot?: Level; label?: Words }
export type Option = { title: Words; detail?: Words; sign?: string }
export const pick = (title: Words, detail?: Words, sign?: string): Option => ({ title, detail, sign })
export type Panel = {
  label: Words
  headline: Words
  help: Words
  options: Option[]
  notes?: Words[]
  stat?: Words
  labels?: Words[]
}
export type Recap = {
  feedback?: Words[]
  headline: Words
  help: Words
  notes: Words[]
  labels?: Words[]
  positive: boolean
}
export type End = { won?: boolean; headline: Words; help: Words; winners: number[] }
// The scene has no access to the private game data, even in a local match.
export type World = {
  rail?: import('./nightline/rules').RailView
  cast?: string[]
  served?: number[]
  marks?: number[]
  routes?: number[]
  variant?: number
  props?: string[]
}
export interface Table<D = unknown> {
  id: Id
  seats: Seat[]
  data: D
  seed: number
  round: number
  total: number
  phase: number
  step: number
  revision: number
  opened: number
  scores: number[]
  traits?: number[]
  used?: number[]
  votes: number[]
  railCover?: { step: number; night: number; seats: number[] }
  recap?: Recap
  end?: End
  history: Recap[]
}
export interface Game<D> {
  setup: (s: Table<D>) => D
  deal: (s: Table<D>) => void
  options: (s: Table<D>, i: number) => Panel
  recapOptions?: (s: Table<D>, i: number) => Option[] | undefined
  bot: (s: Table<D>, i: number, level: Level) => number
  resolve: (s: Table<D>) => Recap | undefined
  end: (s: Table<D>) => End | undefined
  world: (s: Table<D>, i: number) => World
  goal: Words
  special?: {
    description: Words
    offered: (s: Table<D>, i: number) => boolean
    bot: (s: Table<D>, i: number, n: number) => boolean
  }
  guide: Words[]
  extraGuide?: Words[]
  tagline: Words
  action: Words
  unit: Words
}
export interface View extends Panel {
  special?: Words
  active?: boolean
  review?: Words
  draft?: Words
  trait?: Words
  legacy?: boolean
  id: Id
  round: number
  total: number
  step: number
  revision: number
  seats: Seat[]
  scores: number[]
  locked: boolean[]
  mine: number
  selected: number
  waiting: boolean
  result?: Recap
  end?: End
  history: Recap[]
  world: World
  opened: number
}
export const played = (s: Table, i: number) => s.used?.[i] === s.round
export function die(s: Table, n: number) {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0
  let t = s.seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
}
export function shuffle<T>(s: Table, list: T[]) {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = die(s, i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export const sum = (ns: number[]) => ns.reduce((x, y) => x + y, 0)
export const count = (ns: number[], n: number) => ns.filter((x) => x === n).length
export const delta = (i: number) => (i > 0 ? '+' + i : String(i))
export const best = (values: number[]) => values.indexOf(Math.max(...values))
export function earnings(value: number, unit: Words): Words {
  const n = Math.abs(value)
  const variants = unit[0] === 'монет' ? ['монета', 'монеты'] : ['душа', 'души']
  const ru =
    n % 100 >= 11 && n % 100 <= 14
      ? unit[0]
      : n % 10 === 1
        ? variants[0]
        : n % 10 >= 2 && n % 10 <= 4
          ? variants[1]
          : unit[0]
  return w(value + ' ' + ru, value + ' ' + (n === 1 ? unit[1].slice(0, -1) : unit[1]))
}
export const rank = (s: Table, unit: Words): End | undefined => {
  if (s.round < s.total) return
  const v = Math.max(...s.scores)
  const winners = s.scores.flatMap((x, i) => (x === v ? [i] : []))
  const team = winners.map((i) => s.seats[i].name).join(', ')
  return {
    winners,
    headline: w(
      winners.length === 1 ? 'Победа · ' + team : 'Ничья · ' + team,
      winners.length === 1 ? team + ' wins' : 'Draw · ' + team,
    ),
    help: join([w('Лучший результат', 'Top score'), earnings(v, unit)], ' — '),
  }
}
export const setGame = <D>(game: Game<D>) => game as unknown as Game<unknown>
