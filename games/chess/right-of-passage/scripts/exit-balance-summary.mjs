import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const profiles = ['current', 'engine', 'permit', 'nearby', 'reserve']
const score = { white: 1, black: 0, draw: .5 }
const decisive = game => game.outcome === 'white' || game.outcome === 'black'

function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return (sorted[middle] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2
}

function bootstrap(values) {
  if (!values.length) return null
  let seed = 3889
  const resampled = Array.from({ length: 4_000 }, () => {
    let sum = 0
    for (let i = 0; i < values.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      sum += values[Math.floor(seed / 2 ** 32 * values.length)]
    }
    return sum / values.length
  }).sort((a, b) => a - b)
  return [resampled[99], resampled[3899]]
}

function summarize(games, previous) {
  const wins = { white: 0, black: 0, draw: 0, limit: 0 }
  const reasons = {}, victory = {}, depths = {}
  const pairs = new Map()
  for (const game of games) {
    wins[game.outcome]++
    reasons[game.reason] = (reasons[game.reason] ?? 0) + 1
    if (game.victory) victory[game.victory] = (victory[game.victory] ?? 0) + 1
    for (const [depth, count] of Object.entries(game.depths ?? {})) depths[depth] = (depths[depth] ?? 0) + count
    const key = game.series + '/' + game.pair
    const legs = pairs.get(key) ?? []
    legs.push(game.outcome)
    pairs.set(key, legs)
  }
  const scores = [...pairs.values()].filter(pair => pair.length === 2 && !pair.includes('limit'))
    .map(pair => (score[pair[0]] + score[pair[1]]) / 2)
  return {
    games: games.length, wins, reasons, victory, depths,
    medianPlies: median(games.filter(game => game.outcome !== 'limit').map(game => game.sample === 'stalled' ? game.length : game.plies)),
    completedPairs: scores.length, whitePoints: scores.length ? scores.reduce((sum, points) => sum + points, 0) / scores.length : null,
    whiteInterval: bootstrap(scores), beforeRefill: games.filter(game => game.plies < 20 && decisive(game)).length,
    immediately: games.filter(game => game.length === 0 && decisive(game)).length,
    permitUses: games.reduce((sum, game) => sum + (game.permitMoves ?? 0), 0),
    convertedDraws: games.filter(game => decisive(game) && previous.get(game.id)?.outcome === 'draw').length,
  }
}

const folders = process.argv.slice(2)
if (!folders.length) throw Error('Pass one or more exit-balance output directories')
for (const folder of folders) {
  const names = await readdir(folder)
  const read = async file => JSON.parse(await readFile(join(folder, file), 'utf8'))
  const manifest = await read('manifest.json')
  const rows = await Promise.all(names.filter(name => /^(opening|stalled|fresh)\./.test(name)).map(read))
  if (rows.length !== manifest.jobs) throw Error('Expected ' + manifest.jobs + ' completed replays, found ' + rows.length)
  const baseline = (await read('baseline.json')).map(game => ({ ...game, id: [game.series, game.pair, game.leg].join('-') }))
  if (rows.some(game => game.sample === 'opening')) rows.push(...baseline.map(game => ({
    ...game, profile: 'current', sample: 'opening',
  })))
  const samples = [...new Set(rows.map(game => game.sample))]
  const summary = Object.fromEntries(samples.map(sample => {
    const reference = new Map(rows.filter(game => game.sample === sample && game.profile === 'current').map(game => [game.id, game]))
    return [sample, Object.fromEntries(profiles.map(profile => [
      profile, summarize(rows.filter(game => game.sample === sample && game.profile === profile), reference),
    ]))]
  }))
  await writeFile(join(folder, 'summary.json'), JSON.stringify(summary, null, 2))
  for (const [sample, results] of Object.entries(summary)) {
    console.log(sample, folder)
    for (const [profile, data] of Object.entries(results)) {
      console.log(profile, data.wins, 'median', data.medianPlies, 'white', data.whitePoints?.toFixed(3),
        'converted', data.convertedDraws, 'wins by new rule', data.victory)
    }
  }
}
