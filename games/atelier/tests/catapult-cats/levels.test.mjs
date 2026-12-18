import {test} from 'vitest'
import assert from 'node:assert/strict'
import { land, possible } from '../../src/catapult-cats/rules.ts'

const columns = [1, 2, 3, 4, 5, 6, 7]
const fromLevel = level => level.cats.map((cat, i) => ({ ...cat, id: i + 1, status: 'sheet' }))
const after = (cats, heights, blankets) => cats.map(cat => land(cat, heights, blankets)?.cat ?? cat)
const saved = cats => cats.filter(cat => cat.status === 'saved').length
const distance = cats => cats.reduce((sum, cat) => sum + (cat.status === 'stuck' ? 100 :
  cat.status === 'saved' ? 0 : Math.abs(cat.x - cat.window)), 0)
const options = new Map()
for (const left of [0, 1, 2]) for (const right of [0, 1, 2]) options.set(left * 3 + right, possible([left, right]))
const nextPairs = ([left, right]) => options.get(left * 3 + right)
const sequences = nextPairs([1, 1]).flatMap(a => nextPairs(a).flatMap(b => nextPairs(b).map(c => [a, b, c])))
export function solutions(level) {
  const start = fromLevel(level)
  let count = 0
  // Share first and second throws across all their possible continuations.
  for (const a of nextPairs([1, 1])) {
    const first = after(start, a, level.blankets)
    for (const b of nextPairs(a)) {
      const second = after(first, b, level.blankets)
      for (const c of nextPairs(b)) {
        if (saved(after(second, c, level.blankets)) === 2) count++
      }
    }
  }
  return count
}
function greedyCanWin(level) {
  function search(cats, current, left) {
    if (saved(cats) === 2) return true
    if (left === 0 || cats.some(cat => cat.status === 'stuck')) return false
    const choices = nextPairs(current).map(heights => {
      const next = after(cats, heights, level.blankets)
      return { heights, next, saved: saved(next), distance: distance(next) }
    })
    const most = Math.max(...choices.map(choice => choice.saved))
    const best = Math.min(...choices.filter(choice => choice.saved === most).map(choice => choice.distance))
    return choices.some(choice => choice.saved === most && choice.distance === best &&
      search(choice.next, choice.heights, left - 1))
  }
  return search(fromLevel(level), [1, 1], 3)
}
function mirror(level) {
  return {
    cats: level.cats.map(cat => ({ x: 8 - cat.x, window: 8 - cat.window })).reverse(),
    blankets: level.blankets.map(x => 8 - x).reverse()
  }
}
function key(level) {
  return JSON.stringify(level)
}
function canonical(level) {
  return [key(level), key(mirror(level))].sort()[0]
}
function enumerate() {
  const rows = { clean: [], ordinary: [], traps: [] }
  const counts = { clean: 0, solvable: 0, one: 0, two: 0 }
  for (const a of columns) for (const b of columns) {
    if (a >= b) continue
    for (const u of columns) for (const v of columns) {
      if (u === a || v === b || u === v) continue
      const cats = [{ x: a, window: u }, { x: b, window: v }]
      const empty = { cats, blankets: [] }
      counts.clean++
      const n = solutions(empty)
      if (n > 0) counts.solvable++
      if (n >= 6) rows.clean.push(empty)
      const unused = columns.filter(x => x !== u && x !== v)
      const covers = unused.flatMap((x, i) => [[x], ...unused.slice(i + 1).map(y => [x, y])])
      for (const blankets of covers) {
        const level = { cats, blankets }
        if (solutions(level) < 6) continue
        if (greedyCanWin(level)) rows.ordinary.push(level)
        else {
          rows.traps.push(level)
          counts[blankets.length === 1 ? 'one' : 'two']++
        }
      }
    }
  }
  return { rows, counts }
}
function generate({ clean, ordinary, traps }) {
  const used = new Set()
  function pick(pool, offset, available) {
    for (let i = 0; i < pool.length; i++) {
      const level = pool[(offset + i) % pool.length]
      const id = canonical(level)
      if (used.has(id) || !available(level)) continue
      used.add(id)
      return level
    }
    throw new Error('insufficient levels')
  }
  return Array.from({ length: 5 }, (_, i) => [
    pick(clean, 17 * i, () => true),
    pick(clean, 17 * i + 9, () => true),
    pick(traps, 7 * i, () => true),
    pick(traps, 7 * i + 3, level => level.blankets.length === 2),
    pick(ordinary, 59 * i, level => level.blankets.length === 1),
    pick(ordinary, 59 * i + 21, level => level.blankets.length === 2)
  ])
}
if (process.argv.includes('--generate')) {
  const { rows, counts } = enumerate()
  assert.deepEqual(counts, { clean: 651, solvable: 359, one: 6, two: 30 })
  process.stdout.write(JSON.stringify(generate(rows)))
} else {
  test('offline search reproduces complete counts and the shipped level table', async () => {
    const { yards } = await import('../../src/catapult-cats/levels.ts')
    assert.equal(sequences.length, 289)
    assert.equal(new Set(sequences.map(sequence => JSON.stringify(sequence))).size, 289)
    const { rows, counts } = enumerate()
    assert.deepEqual(counts, { clean: 651, solvable: 359, one: 6, two: 30 })
    assert.deepEqual(yards, generate(rows))
    assert.equal(solutions({ cats: [{ x: 1, window: 4 }, { x: 5, window: 7 }], blankets: [3] }), 18)
    for (const yard of yards) {
      assert.equal(new Set(yard.map(canonical)).size, 6)
      assert.equal(yard.filter(level => !greedyCanWin(level) && level.blankets.length > 0).length, 2)
      for (const [i, level] of yard.entries()) {
        assert.ok(solutions(level) >= 6)
        assert.ok(i < 2 ? level.blankets.length === 0 : [1, 2].includes(level.blankets.length))
      }
    }
  })
}
