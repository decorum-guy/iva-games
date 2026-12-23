import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { tutorialOpenings, type TutorialGame } from '../src/tutorial-openings'

const catalogue = JSON.parse(readFileSync(new URL('../../game-registry/games.json', import.meta.url), 'utf8')) as {
  games: { gameId: string; collectionId: string }[]
}
const ids = catalogue.games.filter(game => game.collectionId === 'chess').map(game => game.gameId).sort()

it('offers a distinct introduction for every chess game on the site', () => {
  expect(Object.keys(tutorialOpenings).sort()).toEqual(ids)
  for (const language of [0, 1]) {
    const openings = Object.values(tutorialOpenings)
    expect(new Set(openings.map(game => game.title[language])).size).toBe(ids.length)
    expect(new Set(openings.map(game => game.exercise[language])).size).toBe(ids.length)
  }
})

// The introduction precedes the board. Name the objective and introduce
// the mechanic that the first position asks a player to use.
const objectives = {
  tricky: [/мат/i, /checkmate/i, /слон и ферзь.*f7/i, /bishop and queen.*f7/i],
  remorse: [/мат/i, /checkmate/i, /кубик/i, /die roll/i],
  overdrive: [/мат/i, /checkmate/i, /импульс.*три.*форсаж.*шесть/i, /three.*Impulse.*six.*Overdrive/i],
  colossus: [/здоровь/i, /health/i, /три команды/i, /three commands/i],
  wildcard: [/мат/i, /checkmate/i, /Карта \+ ход/, /Card \+ move/],
  chorus: [/мат/i, /checkmate/i, /приказ/i, /order/i],
  chimera: [/мат/i, /checkmate/i, /объедин/i, /join/i],
  signal: [/мат/i, /checkmate/i, /связ/i, /connect/i],
  echo: [/мат/i, /checkmate/i, /два жетона/i, /two echo tokens/i],
  veil: [/берёте короля/i, /capturing the king/i, /разведка.*3 × 3/i, /scouting.*3 × 3/i],
  synchro: [/возьмите чужого короля.*своего/i, /capture.*king.*own/i, /оба.*тайно/i, /both.*secretly/i],
  paradox: [/мат/i, /checkmate/i, /монет/i, /coin/i],
  umbra: [/мат/i, /checkmat/i, /Явь и Тень/, /Waking and Shadow/],
  market: [/восемь очков/i, /eight-point/i, /цен/i, /price/i],
  seam: [/мат/i, /checkmate/i, /сшивает/i, /stitch/i],
  impostor: [/мат/i, /checkmate/i, /тайно/i, /secretly/i],
  'two-faced': [/мат/i, /checkmate/i, /светлой.*тёмной/i, /light.*dark/i],
  doubles: [/мат/i, /checkmate/i, /шесть.*пар/i, /six.*pairs/i],
  'borrowed-strike': [/мат/i, /checkmate/i, /жертв/i, /victim/i],
  'right-of-passage': [/b8.*g8.*b1.*g1/, /b8.*g8.*b1.*g1/, /иммунитет/i, /immunity/i],
  fms: [/мат.*двух разных пешек/i, /checkmate.*two different pawns/i, /c5.*f5.*c4.*f4/, /c5.*f5.*c4.*f4/],
} satisfies Record<TutorialGame, [RegExp, RegExp, RegExp, RegExp]>

it.each(Object.keys(objectives) as TutorialGame[])('%s explains the stakes before its first task in RU and EN', id => {
  const opening = tutorialOpenings[id]
  const [goal, goalEn, mechanic, mechanicEn] = objectives[id]
  const ru = [opening.change[0], opening.rule[0]].join(' ')
  const en = [opening.change[1], opening.rule[1]].join(' ')
  expect(ru).toMatch(goal)
  expect(en).toMatch(goalEn)
  expect(ru).toMatch(mechanic)
  expect(en).toMatch(mechanicEn)
  for (const [russian, english] of Object.values(opening)) {
    expect(russian).toMatch(/\p{Script=Cyrillic}/u)
    expect(english).not.toMatch(/\p{Script=Cyrillic}/u)
    expect(english).toMatch(/[A-Za-z]/)
    for (const text of [russian, english]) {
      expect(text).toBe(text.trim())
      expect(text).not.toMatch(/\s{2}|�|undefined|\{.+\}/)
      expect(text.length).toBeLessThanOrEqual(210)
    }
  }
  for (const prompt of opening.exercise) {
    // A task should still make sense with the move notation covered up.
    expect(prompt.replace(/[a-h][1-8]/g, '').match(/\p{L}{3,}/gu)?.length).toBeGreaterThan(5)
    expect(prompt.length).toBeLessThanOrEqual(165)
  }
})
