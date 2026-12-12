import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import registry from '../game-registry/games.json' with { type: 'json' }
import { installCameraProbe } from './camera-probe.mjs'

export const sideSelector = '.chess-camera-side select'
export const heightSelector = '.chess-camera-height select'
const sides = { front: 0, right: 8, 'far-right': 16 }
const heights = { low: 48, medium: 54, high: 60 }

export async function until(read, description, ms = 20000) {
  const end = Date.now() + ms
  let value
  do {
    value = await read()
    if (value) return value
    await sleep(100)
  } while (Date.now() < end)
  throw Error('Timed out waiting for ' + description)
}

// Find real, visible controls. In particular Remorse has another set in its
// settings dialog and its oversized cinematic canvas is clipped by the board.
export async function enterBoard(ui, game) {
  const route = registry.games.find(entry => entry.gameId === game)?.chess?.route
  assert.ok(route, 'Missing chess route for ' + game)
  await ui.goto(route)
  await ui.evaluate(installCameraProbe, true)
  if (game === 'remorse') {
    for (const id of ['mode-friend', 'mode-hotseat', 'setup-start']) await ui.click('[data-testid="' + id + '"]')
    // The preview already draws on this canvas while the new match opens in IndexedDB.
    await until(() => ui.evaluate(() => Boolean(document.querySelector('.playfield[data-view="game"]'))
      && document.documentElement.classList.contains('in-match')
      && Boolean(document.querySelector('.playfield[data-view="game"] .remorse-scene[data-scene-ready="true"]'))
      && !document.querySelector('dialog[open]')), 'Remorse match to open')
    await ui.evaluate(async () => { await document.fonts.ready; return true })
  } else if (game === 'wildcard') {
    for (const label of ['С другом', 'На одном устройстве', 'Показать мою руку']) await ui.button('^' + label + '$')
  } else if (game === 'colossus') await ui.click('[data-testid="start-game"]')
  else if (game === 'overdrive') await ui.button('^Начать партию$')
  else {
    await ui.button('^Обучение')
    await ui.click('[data-testid="tutorial-start"]')
  }
  await until(
    () =>
      ui.evaluate(
        () =>
          document.querySelectorAll('canvas').length > 0 ||
          [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '3D'),
      ),
    game + ' board',
  )
  const flat = await ui.evaluate(
    () =>
      !document.querySelector('.chess-camera-side select') &&
      [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '3D'),
  )
  if (flat) await ui.button('^3D$')
  await until(
    () => ui.evaluate(() => !!document.querySelector('.chess-camera-side select, .chess-camera-choice select')),
    game + ' controls',
  )
  const actual = await ui.evaluate(() =>
    [...document.querySelectorAll('.chess-camera-choice select')]
      .filter((s) => s.getClientRects().length)
      .map((s) => ({
        label: s.getAttribute('aria-label'),
        value: s.value,
        options: [...s.options].map((o) => o.value),
      })),
  )
  assert.deepEqual(
    actual,
    [
      { label: 'Ракурс доски', value: 'front', options: Object.keys(sides) },
      { label: 'Высота камеры', value: 'medium', options: Object.keys(heights) },
    ],
    game + ' initial controls',
  )
  await until(() => ui.evaluate(installCameraProbe), game + ' visible WebGL2 canvas')
  await ui.evaluate(() => {
    window.chessDisarm()
    return true
  })
}

const readFrames = (ui) =>
  ui.evaluate(() =>
    window.chessProbe.history.map(({ yaw, pitch, rawYaw, margin, time, cellScale, canvas, buffer, devicePixelRatio }) => ({ yaw, pitch, rawYaw, margin, time, cellScale, canvas, buffer, devicePixelRatio })),
  )
async function settle(ui, yaw, pitch) {
  try {
    await until(
      () =>
        ui.evaluate(
          ([a, b]) => {
            const p = window.chessProbe.history.at(-1)
            return p && Math.abs(p.yaw - a) < 0.00015 && Math.abs(p.pitch - b) < 0.00015
          },
          [yaw, pitch],
        ),
      'GPU ' + yaw + '° / ' + pitch + '°',
      12000,
    )
  } catch (e) {
    throw Error(e.message + '; observed ' + JSON.stringify((await readFrames(ui)).slice(-4)), { cause: e })
  }
  return readFrames(ui)
}

const minimumSteps = (from, to, rows, axis) =>
  new Set(
    rows
      .filter((r) => r[axis] > Math.min(from, to) + 0.1 && r[axis] < Math.max(from, to) - 0.1)
      .map((r) => r[axis].toFixed(2)),
  ).size
async function change(ui, before, after, reduced = false) {
  const beforeDraw = await ui.evaluate(() => window.chessProbe.history.at(-1))
  const initialScale = beforeDraw.cellScale
  await ui.evaluate(() => window.chessProbe.reset())
  const horizontal = before.side !== after.side
  await ui.select(horizontal ? sideSelector : heightSelector, horizontal ? after.side : after.height)
  const rows = await settle(ui, sides[after.side], heights[after.height])
  if (!horizontal) {
    // Includes intermediate GPU frames. A subpixel tolerance allows tiny
    // perspective-centre drift while an off-centre target moves on its orbit.
    assert(rows.every(r => Math.abs(r.cellScale - initialScale) < .5),
      'Changing height zoomed the board: ' + JSON.stringify({before:beforeDraw,samples:rows.slice(0,6),last:rows.at(-1)}))
  }
  const axis = horizontal ? 'yaw' : 'pitch',
    fixed = horizontal ? 'pitch' : 'yaw'
  const from = (horizontal ? sides : heights)[horizontal ? before.side : before.height]
  const to = (horizontal ? sides : heights)[horizontal ? after.side : after.height]
  const invariant = horizontal ? heights[after.height] : sides[after.side]
  const intermediate = minimumSteps(from, to, rows, axis)
  assert(
    rows.every((r) => Math.abs(r[fixed] - invariant) < 0.06),
    fixed + ' drifted while changing ' + axis + ': ' + JSON.stringify(rows),
  )
  assert(
    reduced ? intermediate === 0 : intermediate >= 2,
    axis + ' ' + from + '→' + to + ' rendered ' + intermediate + ' intermediate values',
  )
  const margin = Math.min(...rows.map((r) => r.margin))
  assert(margin >= -0.5, 'Playing square clipped by ' + (-margin).toFixed(1) + ' CSS pixels')
  return { ...rows.at(-1), intermediate, margin }
}

// Retarget while a previously chosen angle is actually visible on the GPU.
async function interrupt(ui, selector, start, end, back, field, lo, hi) {
  return ui.evaluate(
    async ({ selector, start, end, back, field, lo, hi }) => {
      const el = [...document.querySelectorAll(selector)].find((s) => s.getClientRects().length)
      function move(v) {
        el.value = v
        el.dispatchEvent(new Event('change', { bubbles: true }))
      }
      const history = window.chessProbe.history
      const began = performance.now()
      if (el.value !== start) throw Error('Unexpected starting value ' + el.value)
      window.chessProbe.reset()
      move(end)
      return new Promise((resolve, reject) => {
        function frame() {
          const v = history.at(-1)?.[field]
          if (v > lo && v < hi) {
            window.chessProbe.reset()
            move(back)
            resolve(v)
          } else if (performance.now() - began > 12000) reject(Error('No intermediate ' + field + ' for reversal'))
          else requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      })
    },
    { selector, start, end, back, field, lo, hi },
  )
}

async function flipAndSettle(ui, button, start, target) {
  await ui.evaluate(() => window.chessProbe.reset())
  await ui.button(button)
  const distance = (a, b) => Math.abs(((a - b + 540) % 360) - 180)
  await until(
    () =>
      ui.evaluate(([expected, medium]) => {
        const r = window.chessProbe.history.at(-1)
        return r && Math.abs(((r.rawYaw - expected + 540) % 360) - 180) < 0.00015 && Math.abs(r.pitch - medium) < 0.00015
      }, [target, heights.medium]),
    'completed board rotation to ' + target,
    14000,
  )
  const frames = await readFrames(ui)
  const travel = frames.filter((r) => distance(r.rawYaw, start) > 2 && distance(r.rawYaw, target) > 2)
  assert(travel.length >= 2, 'Board reversal snapped')
  const tightest = frames.reduce((a, b) => (a.margin < b.margin ? a : b))
  if (tightest.margin < -0.5) {
    const detail = await ui.evaluate(() => window.chessProbe.history.reduce((a, b) => (a.margin < b.margin ? a : b)))
    throw Error('Playing square clipped during board reversal: ' + JSON.stringify(detail))
  }
  return travel.length
}

export async function runCameraMatrix(ui, game) {
  await enterBoard(ui, game)
  // Wait for the opening GPU frame and the model loader before sending a choice.
  await settle(ui, sides.front, heights.medium)
  if (ui.keyboard) await ui.keyboard(sideSelector, heightSelector)
  if (game === 'remorse') {
    // The preview and match reuse a canvas but size it through separate grids.
    // Wait for a rendered projection at the live canvas geometry.
    await until(() => ui.evaluate(() => {
      const probe = window.chessProbe
      const frame = probe.history.at(-1), rect = probe.canvas.getBoundingClientRect()
      if (!frame) return false
      // The canvas and its buffer can still agree on the menu size while
      // the match layout has already resized the surrounding Fiber host.
      const host = probe.canvas.closest('.remorse-scene > div')?.getBoundingClientRect()
      if (!host || Math.abs(rect.width - host.width) > 1 || Math.abs(rect.height - host.height) > 1) return false
      const drawn = frame.canvas
      return Math.abs(drawn[2] - drawn[0] - rect.width) < 0.5
        && Math.abs(drawn[3] - drawn[1] - rect.height) < 0.5
        && Math.abs(frame.projectionAspect - rect.width / rect.height) < 0.01
        && Math.abs(frame.buffer[0] / frame.buffer[1] - rect.width / rect.height) < 0.01
    }), 'Remorse match framebuffer after resize')
  }
  const sequence = []
  let previous = { side: 'front', height: 'medium' }
  // Cover the full 3 by 3 grid, changing one axis per selection.
  for (const height of ['low', 'medium', 'high']) {
    const row = height === 'medium' ? ['far-right', 'right', 'front'] : ['front', 'right', 'far-right']
    const start = { side: previous.side, height }
    if (previous.height !== height) {
      const measured = await change(ui, previous, start)
      if (start.side === row[0]) {
        sequence.push({ ...start, ...measured })
        await ui.capture(height + '-' + start.side)
      }
      previous = start
    }
    for (const side of row) {
      if (previous.side === side) continue
      const next = { side, height },
        measured = await change(ui, previous, next)
      sequence.push({ ...next, ...measured })
      await ui.capture(height + '-' + side)
      previous = next
    }
  }
  assert.equal(new Set(sequence.map((r) => r.height + '/' + r.side)).size, 9)
  const middle = { side: 'far-right', height: 'medium' }
  await change(ui, previous, middle)
  const at = await interrupt(ui, sideSelector, 'far-right', 'front', 'far-right', 'yaw', 3, 13)
  const after = await settle(ui, 16, heights.medium)
  assert(Math.abs(after[0].yaw - at) < 4 && minimumSteps(at, 16, after, 'yaw') >= 1, 'Interrupted yaw jumped')
  const up = await interrupt(ui, heightSelector, 'medium', 'high', 'medium', 'pitch', heights.medium + 0.6, heights.high - 0.6)
  const down = await settle(ui, 16, heights.medium)
  assert(Math.abs(down[0].pitch - up) < 4 && minimumSteps(heights.medium, up, down, 'pitch') >= 1, 'Interrupted elevation jumped')
  await change(ui, middle, { side: 'right', height: 'medium' })
  const flipPattern = '^(Развернуть( доску)?|Перевернуть доску|Повернуть доску|Flip board)$'
  const canFlip = await ui.evaluate(
    (pattern) =>
      [...document.querySelectorAll('button')].some(
        (b) =>
          b.getClientRects().length &&
          new RegExp(pattern, 'i').test(b.getAttribute('aria-label') || b.textContent.trim()),
      ),
    flipPattern,
  )
  if (canFlip) {
    // Editions flip either the board geometry or the camera. In both cases the
    // selected elevation and the yaw relative to the facing side must survive.
    const raw = (await readFrames(ui)).at(-1).rawYaw
    await ui.capture('before-flip')
    await flipAndSettle(ui, flipPattern, raw, raw + 180)
    await ui.capture('flipped')
    const low = { side: 'right', height: 'low' }
    await change(ui, { side: 'right', height: 'medium' }, low)
    await change(ui, low, { side: 'right', height: 'medium' })
    await flipAndSettle(ui, flipPattern, raw + 180, raw)
    await ui.capture('returned')
  } else if (game === 'wildcard') {
    // Wildcard turns the board when the next player reveals their hand. Exercise
    // two ordinary hotseat turns, using projected pawn heads and empty squares in both views.
    const hand = '^Показать мою руку$'
    const raw = (await readFrames(ui)).at(-1).rawYaw
    for (const [from, to, start, target, example] of [
      ['e2', 'e4', raw, raw + 180, 'hand-to-black'],
      ['e7', 'e5', raw + 180, raw, 'hand-to-white'],
    ]) {
      for (const square of [from, to]) {
        const xy = await ui.evaluate(
          ([s, occupied]) =>
            window.chessProbe.project(s.charCodeAt(0) - 100.5, occupied ? 0.51 : 0.065, 4.5 - Number(s[1])),
          [square, square === from],
        )
        await ui.tap(...xy)
        if (square === from) {
          await until(() => ui.evaluate(s => document.querySelector('.keyboard-board [data-square="' + s + '"]')?.getAttribute('aria-selected') === 'true', square), 'selected ' + square)
        }
      }
      await flipAndSettle(ui, hand, start, target)
      await ui.capture(example)
    }
  } else assert.equal(game, 'colossus', game + ' missing flip control')
  if (ui.reduce) {
    await ui.reduce()
    const start = { side: 'right', height: 'medium' },
      flat = { side: 'front', height: 'medium' },
      raised = { side: 'front', height: 'high' }
    await change(ui, start, flat, true)
    await change(ui, flat, raised, true)
  }
  return { game, sequence, interruption: { yaw: at, pitch: up }, manualFlip: canFlip, reducedMotion: !!ui.reduce }
}
