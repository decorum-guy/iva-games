import { describe, expect, it } from 'vitest'
import { DECK, frozen, inCheck, legalActions, validateState } from '../../src/core'
import type { CardAction } from '../../src/core'
import { challenge, deal, deals, followUps, lessonState, lessonText, matchesLesson, readDeal, replayDeal } from '../../src/ui/tutorial'

const cards = (i: number) => legalActions(lessonState(i)).filter(
  (a): a is CardAction => a.type === 'play' && matchesLesson(i, a))
const played = (i: number) => ({...deal(i), played: cards(i)[0]})

describe('Wildcard table practice', () => {
  it('covers the current deck plus Mirror in its original edition', () => {
    const current = new Set(Object.keys(DECK).filter(k => DECK[k as keyof typeof DECK]))
    const used = new Set<string>()
    for (const [i, l] of deals.entries()) {
      const s = lessonState(i)
      expect(validateState(s)).toBe(true)
      expect(cards(i).length).toBeGreaterThan(0)
      expect(s.hands.white.map(c => c.type)).toContain(l.card)
      if (l.card === 'mirror') {
        expect(s.decks.white.length + s.hands.white.length).toBe(31)
        expect(s.lastMove).toMatchObject({from:'f6',to:'d5'})
      } else used.add(l.card)
      for (const pair of [l.task,l.retry,l.after]) {
        expect(pair[0]).toMatch(/[а-я]/i)
        expect(pair[1]).not.toMatch(/[а-я]/i)
      }
    }
    expect(used).toEqual(current)
  })
  it('makes every guided reply on the board and restores previews without trusting stored moves', () => {
    for (const [i] of deals.entries()) {
      const options = cards(i)
      const action = options[0]
      const preview = {...deal(i),cardId:action.cardId,pending:[action]}
      expect(readDeal(JSON.parse(JSON.stringify(preview)))).toEqual(preview)
      expect(readDeal({...preview,pending:[{...action,cardId:'elsewhere'}]})).toBeNull()
      for (const candidate of i === 0 ? [action, options.find(a => a.target === 'g6')!] : options) {
        const f = {...deal(i),played:candidate}
        expect(readDeal(f)).toEqual(f)
        expect(readDeal({...f,step:followUps(f).length + 1})).toBeNull()
        for (let k=0;k<=followUps(f).length;k++) {
          const frame = k ? {...f,step:k} : f
          const s = replayDeal(readDeal(frame)!)
          expect(validateState(s)).toBe(true)
          expect(lessonText(frame,s,'ru')).toMatch(/[а-я]/i)
          expect(lessonText(frame,s,'en')).not.toMatch(/[а-я]/i)
        }
      }
    }
  })
  it('shows thaw, ordinary capture, blood debt and a real overflow at the next draw', () => {
    const ice = played(2)
    expect(frozen(replayDeal({...ice,step:2}),'br')).toBe(true)
    const thaw = replayDeal({...ice,step:3})
    expect(frozen(thaw,'br')).toBe(false)
    expect(inCheck(thaw,'white')).toBe(true)
    expect(replayDeal({...played(3),step:1}).hands.white).toHaveLength(1)
    expect(replayDeal({...played(4),step:1}).outcome?.reason).toBe('bareKings')
    const after = replayDeal({...played(6),step:1})
    expect(after.turnSerial).toBe(6)
    expect(after.hands.white).toHaveLength(1)
    expect(after.hands.black).toHaveLength(5)
    expect(after.discards.black).toHaveLength(1)
  })
  it('accepts both ways to freeze the checking rook and no ordinary move', () => {
    const s = lessonState(challenge)
    expect(inCheck(s,'white')).toBe(true)
    expect(legalActions(s).every(a => a.type === 'play')).toBe(true)
    const options = cards(challenge)
    expect(options).toHaveLength(3)
    const solved = options.map(a => replayDeal({...deal(challenge), played:a}))
    expect(solved.every(result => !inCheck(result,'white'))).toBe(true)
    expect(new Set(solved.map(result => result.lastTurn?.cardType))).toEqual(new Set(['front','cryo']))
  })
})
