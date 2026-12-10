import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = process.env.CHESS_CAMERA_URL ?? 'http://127.0.0.1:54681'
const registry = JSON.parse(await readFile(new URL('../game-registry/games.json', import.meta.url), 'utf8'))
const games = process.argv.length > 2 ? process.argv.slice(2) : registry.games.filter(g => g.chess).map(g => g.gameId)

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
      if (pitch > 40 && pitch < 60 && draws.length < 512) draws.push({ canvas: this.canvas, pitch, yaw })
    }
    return upload.call(this, location, transpose, matrix, ...range)
  }
  window.chessProbe = {
    reset() { draws.length = 0 },
    camera(angle) {
      return draws.findLast(row => row.canvas.isConnected && Math.abs(((row.yaw - angle + 270) % 180) - 90) < .3)
    },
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
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
try {
  for (const [label, width, height] of [['laptop',1280,720], ['phone',390,844]]) {
    for (const game of games) {
      const ctx = await browser.newContext({viewport:{width,height}, hasTouch:label==='phone', isMobile:label==='phone', reducedMotion:'reduce'})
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
        const observed = []
        for (const [side, angle] of [['front',0],['right',8],['far-right',16]]) {
          await page.evaluate(() => window.chessProbe.reset())
          await select.selectOption(side)
          try { await page.waitForFunction(a => Boolean(window.chessProbe.camera(a)), angle, {timeout:12_000}) }
          catch { throw Error(game+' '+label+' '+side+' missed on the GPU: '+await page.evaluate(()=>window.chessProbe.values().join(', '))) }
          observed.push(await page.evaluate(a => {
            const {yaw,pitch} = window.chessProbe.camera(a); return [Math.round(yaw),Math.round(pitch)]
          }, angle))
        }
        assert(observed[0][1] > observed[1][1] && observed[1][1] === observed[2][1],game+' should lower the second and third views')
        // Each new opening returns to the second view, even after a deliberate choice in another game.
        if (game === games[0]) {
          const next = registry.games.find(entry => entry.chess && entry.gameId !== game && ['two-faced', 'veil', 'seam'].includes(entry.gameId))
          await page.goto(new URL(next.chess.route, origin).href)
          assert.equal(await page.getByRole('combobox',{name:'Ракурс доски'}).inputValue(),'right')
          await page.reload()
          assert.equal(await page.getByRole('combobox',{name:'Ракурс доски'}).inputValue(),'right')
        }
        console.log(JSON.stringify({game,label,observed}))
      } finally { await ctx.close() }
    }
  }
} finally { await browser.close() }
