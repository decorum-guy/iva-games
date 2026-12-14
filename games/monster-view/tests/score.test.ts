import { expect, it } from 'vitest'
import { Band, makeNote, sampleRate, soundtrack } from '../src/foley'
import { contacts } from '../src/art/motion'
import { original, postcard, postcardOffer, promenade, shortcut } from '../src/core/postcard'

it('triggers booth, foot and fold by shared step, not sound duration', () => {
  const bid = postcardOffer(original)
  const score = soundtrack(postcard(), shortcut, [bid])
  const same = soundtrack(postcard(), shortcut, [bid, { ...bid, owner: 2 }])
  expect(score.filter((e) => e.ms === contacts[0]).map((e) => e.kind)).toEqual(['step1','shutter'])
  expect(same.filter((e) => e.ms === contacts[0])).toHaveLength(2)
  expect(score.filter((e) => e.kind === 'accordion').map((e) => e.step)).toEqual([1])
  expect(soundtrack(postcard(), promenade, [bid]).some((e) => e.kind === 'accordion')).toBe(false)
  const band = new Band()
  const sounds: string[] = []
  band.play = (kind) => sounds.push(kind)
  for (const ms of [1549,1550,1550,1549,1557,3210,3291,5130]) band.sync('a',ms,score)
  expect(sounds).toEqual(['step1','shutter','step2','accordion'])
  band.sync('a', 7563, score)
  expect(sounds).toHaveLength(4)
})

it('has headroom even on a combined deal, festival and fold', () => {
  const city = postcard()
  city.festivals[0] = 8
  const soundtrackMix = new Float32Array(sampleRate * 8)
  const events = soundtrack(city, shortcut, [{ tile: 8, tip: 2, owner: 1 }])
  for (const { ms, kind } of events) {
    const samples = makeNote(kind)
    expect(Math.abs(samples[0])).toBe(0)
    expect(Math.abs(samples[samples.length - 1])).toBe(0)
    expect(samples.some((v) => Math.abs(v) > 0.02)).toBe(true)
    samples.forEach((v, i) => { soundtrackMix[Math.round(ms * sampleRate / 1000) + i] += v * 0.81 })
  }
  expect(soundtrackMix.every((v) => Number.isFinite(v) && Math.abs(v) < 0.95)).toBe(true)
})
