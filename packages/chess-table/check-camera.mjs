import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = process.env.CHESS_CAMERA_URL ?? 'http://127.0.0.1:54681'
const registry = JSON.parse(await readFile(new URL('../game-registry/games.json', import.meta.url), 'utf8'))
const games = process.argv.length > 2 ? process.argv.slice(2) : registry.games.filter(g => g.chess && !['remorse', 'colossus'].includes(g.gameId)).map(g => g.gameId)

// Observe matrices actually sent to the GPU on each fresh draw, including games
// with their own renderer. No application camera state or QA-only DOM attributes.
function observeCamera() {
  const names = new WeakMap(), draws = []
  const proto = WebGL2RenderingContext.prototype
  const get = proto.getUniformLocation, upload = proto.uniformMatrix4fv
  proto.getUniformLocation = function(program, name) {
    const location = get.call(this, program, name)
    if (location && name === 'viewMatrix') names.set(location, name)
    return location
  }
  proto.uniformMatrix4fv = function(location, transpose, matrix, ...range) {
    if (names.has(location)) {
      const i = range[0] ?? 0, rad = 180 / Math.PI
      const pitch = Math.asin(Math.max(-1, Math.min(1, matrix[i + 6]))) * rad
      const yaw = Math.atan2(matrix[i + 2], matrix[i + 10]) * rad
      const last = draws.at(-1)
      if (pitch > 40 && pitch < 60 && (last?.yaw !== yaw || last?.pitch !== pitch || last?.canvas !== this.canvas)) {
        draws.push({ canvas: this.canvas, pitch, yaw })
        if (draws.length > 1024) draws.shift()
      }
    }
    return upload.call(this, location, transpose, matrix, ...range)
  }
  window.chessProbe = {
    reset() { draws.length = 0 },
    camera(angle) {
      return draws.findLast(row => row.canvas.isConnected && Math.abs(((row.yaw - angle + 270) % 180) - 90) < .0001)
    },
    angles() { return draws.filter(row => row.canvas.isConnected).map(row => (row.yaw + 270) % 180 - 90) },
    values() { return [...new Set(draws.map(r => [r.yaw.toFixed(1),r.pitch.toFixed(1)].join('/')))] },
  }
}
async function enter(page, game) {
  await page.goto(origin + '/' + game + '/')
  const start = game === 'colossus' ? page.getByTestId('start-game') : game === 'overdrive'
    ? page.getByRole('button', { name: 'Начать партию', exact: true })
    : page.getByRole('button', { name: /^Обучение/ }).first()
  await start.click()
}
async function checkInterruption(page, select) {
  // Reverse in the first half, using the last real GPU frame to time the second choice.
  const interruptedAt = await select.evaluate(element => new Promise((resolve, reject) => {
    const start = performance.now()
    const change = value => {
      element.value = value
      element.dispatchEvent(new Event('change', {bubbles:true}))
    }
    window.chessProbe.reset()
    change('front')
    function poll() {
      const current = window.chessProbe.angles().at(-1)
      if (current > 2 && current < 11) {
        window.chessProbe.reset()
        change('far-right')
        resolve(current)
      } else if (performance.now() - start > 10000) reject(new Error('No intermediate orbit frame before reversal'))
      else requestAnimationFrame(poll)
    }
    requestAnimationFrame(poll)
  }))
  await page.waitForFunction(() => window.chessProbe.camera(16))
  const angles = await page.evaluate(() => window.chessProbe.angles())
  assert(Math.abs(angles[0] - interruptedAt) < 4, 'Retarget jumped away from the displayed camera')
  assert(angles.some(angle => angle > interruptedAt + 1 && angle < 15), 'Return travel must contain intermediate frames')
}

const browser = await chromium.launch({ channel:process.env.CHESS_CAMERA_CHANNEL, args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
try {
  for (const [label, width, height] of [['laptop',1280,720], ['phone',390,844]]) {
    for (const game of games) {
      const ctx = await browser.newContext({viewport:{width,height}, hasTouch:label==='phone', isMobile:label==='phone', reducedMotion:'no-preference'})
      try {
        await ctx.addInitScript(observeCamera)
        const page = await ctx.newPage()
        await enter(page, game)
        const select = page.getByRole('combobox', { name: 'Ракурс доски' })
        await select.waitFor()
        assert.equal(await select.inputValue(),'right',game)
        assert.deepEqual(await select.locator('option').allTextContents(),['Прямо','Чуть справа','Ещё правее'],game)
        const frame = await select.boundingBox()
        assert(frame && frame.x >= 0 && frame.x + frame.width <= width + 1 && frame.y >= 0 && frame.y + frame.height <= height + 1, game+' camera control outside the viewport')
        await page.waitForFunction(() => window.chessProbe.camera(8))
        let previous = 8
        const samples = [], observed = []
        for (const [side, angle] of [['front',0],['right',8],['far-right',16]]) {
          await page.evaluate(() => window.chessProbe.reset())
          await select.selectOption(side)
          try { await page.waitForFunction(a => Boolean(window.chessProbe.camera(a)), angle, {timeout:12_000}) }
          catch { throw Error(game+' '+label+' '+side+' missed on the GPU: '+await page.evaluate(()=>window.chessProbe.values().join(', '))) }
          const angles = await page.evaluate(() => window.chessProbe.angles())
          const intermediate = new Set(angles.filter(a => a > Math.min(previous, angle) + .1 && a < Math.max(previous, angle) - .1).map(a => a.toFixed(2)))
          assert(intermediate.size >= 2, game + ' ' + label + ' snapped from ' + previous + ' to ' + angle)
          samples.push(intermediate.size)
          previous = angle
          observed.push(await page.evaluate(a => {
            const {yaw,pitch} = window.chessProbe.camera(a); return [Math.round(yaw),Math.round(pitch)]
          }, angle))
        }
        assert(observed[0][1] > observed[1][1] && observed[1][1] === observed[2][1],game+' should lower the second and third views')
        await checkInterruption(page, select)
        await page.emulateMedia({reducedMotion:'reduce'})
        await page.evaluate(() => window.chessProbe.reset())
        await select.selectOption('front')
        await page.waitForFunction(() => window.chessProbe.camera(0))
        const reducedAngles = await page.evaluate(() => window.chessProbe.angles())
        assert(reducedAngles.every(a => a < .01 || a > 15.99), game + ' animated despite reduced motion')
        // Each new opening returns to the second view, even after a deliberate choice in another game.
        if (game === games[0]) {
          await page.goto(origin + (game === 'market' ? '/seam/' : '/market/'))
          assert.equal(await page.getByRole('combobox',{name:'Ракурс доски'}).inputValue(),'right')
          await page.reload()
          assert.equal(await page.getByRole('combobox',{name:'Ракурс доски'}).inputValue(),'right')
        }
        console.log(JSON.stringify({game,label,observed,intermediateFrames:samples}))
      } finally { await ctx.close() }
    }
  }
} finally { await browser.close() }
