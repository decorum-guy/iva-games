import { actions, next, start } from '@chess-2/echo/core'
import type { Supply } from '@chess-2/echo/core'
import { choose, seeded } from '@chess-2/echo/engine'
import { initialPosition, notation } from '@chess-2/echo/position'

const pairs = Number(process.argv[2] ?? 32),
  cap = 240,
  level = Number(process.argv[3] ?? 1)
const supplies: Record<string, Supply> = {
  one: { start: 1, awards: [] },
  four: { start: 4, awards: [] },
  staged: { start: 2, awards: [8, 16] },
}
for (const [profile, supply] of Object.entries(supplies)) {
  const total = {
    white: 0,
    black: 0,
    draw: 0,
    capped: 0,
    plies: 0,
    echoes: 0,
    withThird: 0,
    firstUse: 0,
    users: 0,
  }
  for (let seed = 1; seed <= pairs; seed++)
    for (let flip = 0; flip < 2; flip++) {
      let s = start(initialPosition(), supply)
      const open = seeded(seed * 193),
        seats = [seeded(seed * 97 + 11), seeded(seed * 227 + 41)]
      const first: Partial<Record<'white' | 'black', number>> = {}
      while (!s.result && s.journal.length < cap) {
        const side = s.pos.turn,
          player = (side === 'white' ? 0 : 1) ^ flip
        const opening = s.journal.length < 4
        const moves = opening ? actions(s).filter((a) => a.kind === 'move') : null
        const pick = moves
          ? moves[Math.floor(open() * moves.length)]
          : choose(s, level + player, seats[player])
        if (!pick) throw Error('missing legal decision ' + notation(s.journal.at(-1)!.action))
        if (pick.kind === 'echo' && first[side] === undefined) first[side] = s.ordinary[side] + 1
        s = next(s, pick)
      }
      total[s.result ? (s.result.winner ?? 'draw') : 'capped']++
      total.plies += s.journal.length
      total.echoes += s.spent.white + s.spent.black
      total.withThird += Number(s.spent.white >= 3) + Number(s.spent.black >= 3)
      for (const n of Object.values(first)) {
        total.firstUse += n
        total.users++
      }
    }
  console.log(JSON.stringify({ profile, pairs, level, cap, ...total }))
}
