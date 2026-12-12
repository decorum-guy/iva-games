import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { runCameraMatrix, until } from './camera-acceptance.mjs'

const [origin, udid, ...options] = process.argv.slice(2)
const cameraMatrix = options.includes('--camera')
const selection = options.filter((option) => option !== '--camera')
const sculptedGames = ['veil', 'synchro', 'paradox', 'umbra', 'echo', 'two-faced', 'doubles', 'borrowed-strike']
const compatible = [...sculptedGames, 'market', 'seam', 'impostor', 'chorus']
const registry = JSON.parse(await readFile(new URL('../game-registry/games.json', import.meta.url), 'utf8'))
const catalogue = registry.games.filter((game) => game.chess).map((game) => game.gameId)
const games = selection.length
  ? selection
  : cameraMatrix
    ? catalogue
    : compatible.filter((id) => catalogue.includes(id))
if (!origin || !udid || (!cameraMatrix && games.some((id) => !compatible.includes(id)))) {
  throw Error('Usage: node packages/chess-table/check-ios-simulator.mjs ORIGIN SIMULATOR_UDID [--camera] [game ...]')
}
const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' })
const { devices } = JSON.parse(simctl('list', 'devices', '--json', 'available'))
const phone = Object.entries(devices)
  .filter(([runtime]) => runtime.includes('.iOS-'))
  .flatMap(([, entries]) => entries)
  .find((item) => item.udid === udid && item.deviceTypeIdentifier?.includes('iPhone'))
assert.ok(phone, 'Pass the UDID of an available iPhone Simulator.')
const out = fileURLToPath(new URL('../../.qa/ios-simulator/' + Date.now() + '/', import.meta.url))
await mkdir(out, { recursive: true })
const socket = createServer()
await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve))
const port = socket.address().port
await new Promise((resolve) => socket.close(resolve))
const driver = spawn('/usr/bin/safaridriver', ['-p', String(port)], { stdio: 'inherit' })
const endpoint = 'http://127.0.0.1:' + port
let session
async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  const result = await fetch(endpoint + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Creating a cold Simulator session can outlast an ordinary WebDriver command.
    signal: AbortSignal.timeout(path === '/session' && method === 'POST' ? 100000 : 30000),
  })
  const { value } = await result.json()
  if (!result.ok) throw Error(value?.message ?? 'Safari WebDriver returned ' + result.status)
  return value
}
async function waitFor(probe, description) {
  const end = Date.now() + 30000
  while (Date.now() < end) {
    if (await probe()) return
    await sleep(200)
  }
  throw Error('Timed out waiting for ' + description)
}
const inPage = (script, ...args) => api('/session/' + session + '/execute/sync', { script, args })
const choose = async (...labels) => {
  const ok = await inPage(
    'const labels=arguments[0]; const b=[...document.querySelectorAll("button")].find(el=>labels.includes(el.textContent.trim())||labels.includes(el.getAttribute("aria-label"))); if(!b||b.disabled)return false; b.click();return true',
    labels,
  )
  assert.ok(ok, 'Missing board control: ' + labels.join(' / '))
}
const angleSelector = '.chess-camera-side select'
// A preset now travels across many rendered frames. Locate a board shader
// during a draw, then read its actual view matrix until it reaches the preset.
function settlePreset(canvasSelector, selector, value, target, done) {
  const gl = document.querySelector(canvasSelector).getContext('webgl2')
  let program, location
  const elements = gl.drawElements,
    arrays = gl.drawArrays
  function watch(draw) {
    return function (...args) {
      if (!location) {
        program = gl.getParameter(gl.CURRENT_PROGRAM)
        const candidate = program && gl.getUniformLocation(program, 'viewMatrix')
        const view = candidate && gl.getUniform(program, candidate)
        if (view && view[6] > 0.63 && view[6] < 0.89 && Math.abs(view[14] + 18) < 1) location = candidate
      }
      return draw.apply(gl, args)
    }
  }
  gl.drawElements = watch(elements)
  gl.drawArrays = watch(arrays)
  const select = document.querySelector(selector)
  select.value = value
  select.dispatchEvent(new Event('change', { bubbles: true }))
  const start = performance.now(),
    samples = new Set()
  function frame() {
    const view = location && gl.getUniform(program, location)
    const yaw = view ? (((Math.atan2(view[2], view[10]) * 180) / Math.PI + 270) % 180) - 90 : undefined
    if (yaw !== undefined) samples.add(yaw.toFixed(2))
    if ((yaw !== undefined && Math.abs(yaw - target) < 0.0001) || performance.now() - start > 10000) {
      gl.drawElements = elements
      gl.drawArrays = arrays
      done({ yaw, frames: samples.size })
    } else requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
async function setAngle(value, canvas) {
  const target = { right: 8, 'far-right': 16 }[value]
  const result = await api('/session/' + session + '/execute/async', {
    script: 'return (' + settlePreset.toString() + ')(...arguments)',
    args: [canvas, angleSelector, value, target],
  })
  assert.ok(
    Math.abs(result.yaw - target) < 0.0001,
    'Safari did not render the requested angle: ' + JSON.stringify(result),
  )
  return result.frames
}
async function capture(id, name, selector) {
  const element = await api('/session/' + session + '/element', { using: 'css selector', value: selector })
  const key = element['element-6066-11e4-a52e-4f735466cecf']
  const bytes = Buffer.from(await api('/session/' + session + '/element/' + key + '/screenshot'), 'base64')
  const css = await inPage(
    'const r=document.querySelector(arguments[0]).getBoundingClientRect();return [r.width,r.height,devicePixelRatio]',
    selector,
  )
  assert.ok(
    Math.abs(bytes.readUInt32BE(16) - css[0] * css[2]) <= 2 && Math.abs(bytes.readUInt32BE(20) - css[1] * css[2]) <= 2,
    'Board PNG is not at device density',
  )
  await writeFile(join(out, id + '-' + name + '-board.png'), bytes)
  simctl('io', udid, 'screenshot', '--type=png', join(out, id + '-' + name + '-screen.png'))
}
// The UDID passed to this command is reserved for the duration of this run.
let usedSimulator = false
function releaseSimulator() {
  if (!usedSimulator) return
  driver.kill()
  const states = () => Object.values(JSON.parse(simctl('list', 'devices', '--json')).devices).flat()
  if (states().some(device => device.udid === udid && ['Booted', 'Booting'].includes(device.state))) {
    simctl('shutdown', udid)
  }
  if (!states().some(device => ['Booted', 'Booting'].includes(device.state))) {
    execFileSync('osascript', ['-e',
      'if application id "com.apple.iphonesimulator" is running then tell application id "com.apple.iphonesimulator" to quit',
    ])
  }
  usedSimulator = false
}
process.once('SIGINT', () => process.exit(130))
process.once('SIGTERM', () => process.exit(143))
process.once('exit', releaseSimulator)
try {
  usedSimulator = true
  if (phone.state !== 'Booted') simctl('bootstatus', udid, '-b')
  await waitFor(async () => {
    if (driver.exitCode !== null) throw Error('safaridriver exited with ' + driver.exitCode)
    try {
      return (await api('/status')).ready
    } catch {
      return false
    }
  }, 'Safari WebDriver')
  const started = await api('/session', {
    capabilities: {
      alwaysMatch: {
        browserName: 'Safari',
        platformName: 'iOS',
        'safari:useSimulator': true,
        'safari:deviceUDID': udid,
      },
    },
  })
  session = started.sessionId
  const report = { phone: phone.deviceTypeIdentifier, safari: started.capabilities.browserVersion, games: [] }
  const orientation = process.env.CHESS_QA_ORIENTATION
  if (orientation && !['portrait', 'landscape'].includes(orientation)) throw Error('Unknown screen orientation')
  const failures = []
  // One WebDriver session shares camera preferences across all variants.
  await api('/session/' + session + '/url', { url: new URL('/', origin).href })
  for (const id of games) {
    await inPage("localStorage.removeItem('iva.chess.camera.v1')")
    if (cameraMatrix) {
      const folder = join(out, id)
      await mkdir(folder, { recursive: true })
      const evaluate = (fn, arg) =>
        api('/session/' + session + '/execute/async', {
          script:
            'const [arg,done]=arguments;Promise.resolve().then(()=>(' +
            fn.toString() +
            ')(arg)).then(data=>done({data}),error=>done({error:String(error)}))',
          args: [arg ?? null],
        }).then((result) => {
          if (result.error) throw Error(result.error)
          return result.data
        })
      const ui = {
        evaluate,
        goto: (pathname) => api('/session/' + session + '/url', { url: new URL(pathname, origin).href }),
        click: (selector) =>
          until(
            () =>
              evaluate((s) => {
                const e = [...document.querySelectorAll(s)].find((el) => el.getClientRects().length && !el.disabled)
                if (!e) return false
                e.click()
                return true
              }, selector),
            selector,
          ),
        button: (pattern) =>
          until(
            () =>
              evaluate((source) => {
                const re = new RegExp(source, 'i')
                const e = [...document.querySelectorAll('button')].find(
                  (el) =>
                    el.getClientRects().length &&
                    !el.disabled &&
                    re.test(el.getAttribute('aria-label') || el.textContent.trim()),
                )
                if (!e) return false
                e.click()
                return true
              }, pattern),
            pattern,
          ),
        tap: async (x, y) => {
          await api('/session/' + session + '/actions', {
            actions: [
              {
                type: 'pointer',
                id: 'finger',
                parameters: { pointerType: 'touch' },
                actions: [
                  { type: 'pointerMove', duration: 0, x: Math.round(x), y: Math.round(y), origin: 'viewport' },
                  { type: 'pointerDown', button: 0 },
                  { type: 'pause', duration: 80 },
                  { type: 'pointerUp', button: 0 },
                ],
              },
            ],
          })
          // Safari Simulator can keep the virtual finger down across requests.
          // Release at this square before moving the input source to the next.
          await api('/session/' + session + '/actions', undefined, 'DELETE')
        },
        select: (selector, value) =>
          evaluate(
            ([s, v]) => {
              const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length)
              el.value = v
              el.dispatchEvent(new Event('change', { bubbles: true }))
              return el.value
            },
            [selector, value],
          ),
        capture: async (name) => {
          if (id === 'remorse') {
            // Safari includes overflow descendants in an element screenshot. The
            // cinematic canvas deliberately overdraws the board. Capture the full
            // simulator display to retain its true visible crop and device pixels.
            const path = join(folder, name + '.png')
            simctl('io', udid, 'screenshot', '--type=png', path)
            const png = await readFile(path)
            const [w, h, dpr] = await inPage('return [screen.width,screen.height,devicePixelRatio]')
            assert.equal(png.readUInt32BE(16), w * dpr)
            assert.equal(png.readUInt32BE(20), h * dpr)
            return png
          }
          const element = await inPage(
            'const canvas=window.chessProbe.canvas;return canvas.closest(\'[data-renderer="3d"]\')||canvas',
          )
          const key = element['element-6066-11e4-a52e-4f735466cecf']
          const png = Buffer.from(await api('/session/' + session + '/element/' + key + '/screenshot'), 'base64')
          const expected = await inPage(
            'const r=arguments[0].getBoundingClientRect();return [r.width,r.height,devicePixelRatio]',
            element,
          )
          assert(
            Math.abs(png.readUInt32BE(16) - expected[0] * expected[2]) <= 2 &&
              Math.abs(png.readUInt32BE(20) - expected[1] * expected[2]) <= 2,
            'Canvas capture lost native pixels: ' +
              JSON.stringify({ actual: [png.readUInt32BE(16), png.readUInt32BE(20)], css: expected }),
          )
          await writeFile(join(folder, name + '.png'), png)
          if (name === 'medium-front') simctl('io', udid, 'screenshot', '--type=png', join(folder, 'screen.png'))
          return png
        },
      }
      try {
        const result = await runCameraMatrix(ui, id)
        const screen = await inPage(
          'return {screen:[innerWidth,innerHeight],dpr:devicePixelRatio,portrait:matchMedia("(orientation:portrait)").matches}',
        )
        if (orientation) assert.equal(screen.portrait, orientation === 'portrait')
        report.games.push({ ...result, ...screen })
        await writeFile(join(folder, 'measurements.json'), JSON.stringify({ ...result, ...screen }, null, 2))
        console.log('PASS iPhone', id, result.sequence.length + ' views')
      } catch (error) {
        failures.push({ id, error: error.message })
        await writeFile(join(folder, 'failure.txt'), String(error.stack))
        console.error('FAIL iPhone', id, error.message)
      }
      await writeFile(join(out, 'measurements.json'), JSON.stringify({ ...report, failures }, null, 2))
      continue
    }
    await api('/session/' + session + '/url', { url: new URL('/' + id + '/', origin).href })
    const sculpted = sculptedGames.includes(id)
    const chorus = id === 'chorus'
    const canvas = chorus ? 'canvas[data-chorus-pieces="32"]' : '[data-ready="true"] canvas'
    const entry = chorus ? 'Обучение' : '3D'
    await waitFor(
      () =>
        inPage('return [...document.querySelectorAll("button")].some(b=>b.textContent.trim()===arguments[0])', entry),
      id + ' controls',
    )
    if (orientation) {
      await waitFor(
        () => inPage('return matchMedia("(orientation: " + arguments[0] + ")").matches', orientation),
        orientation + ' viewport',
      )
    }
    await choose(entry)
    if (chorus) await choose('К первому упражнению')
    await waitFor(() => inPage('return !!document.querySelector(arguments[0])', canvas), id + ' models')
    const angles = await inPage(
      'const s=document.querySelector(arguments[0]);return [s.value,...Array.from(s.options,o=>o.value)]',
      angleSelector,
    )
    assert.deepEqual(angles, ['front', 'front', 'right', 'far-right'], id + ' camera choices')
    const metrics = await inPage(
      'const c=document.querySelector(arguments[0]),g=c.getContext("webgl2"),r=c.getBoundingClientRect();return {css:[r.width,r.height],buffer:[g.drawingBufferWidth,g.drawingBufferHeight],viewport:Array.from(g.getParameter(g.VIEWPORT)).slice(2),samples:g.getParameter(g.SAMPLES),dpr:devicePixelRatio,screen:[innerWidth,innerHeight]}',
      canvas,
    )
    if (sculpted)
      assert.equal(
        await inPage('return document.querySelector(arguments[0]).parentElement.dataset.sculptures', canvas),
        '12',
        id + ' native models',
      )
    else if (!chorus) {
      const edition = { market: 'assay-house', seam: 'travelling-loom', impostor: 'two-faced-theatre' }[id]
      assert.equal(
        await inPage('return document.querySelector(arguments[0]).parentElement.dataset.sculpture', canvas),
        edition,
        id + ' native models',
      )
    }
    assert.deepEqual(metrics.buffer, metrics.viewport)
    assert.ok(
      metrics.buffer.every((n, i) => n >= Math.floor(metrics.css[i] * metrics.dpr)) && metrics.samples > 0,
      id + ' framebuffer or multisampling',
    )
    const flip = () => choose('Развернуть доску', 'Повернуть доску', 'Flip board')
    await capture(id, '3d', canvas)
    const rightFrames = await setAngle('right', canvas)
    await capture(id, '3d-right', canvas)
    const farRightFrames = await setAngle('far-right', canvas)
    await capture(id, '3d-far-right', canvas)
    await flip()
    await capture(id, '3d-reverse', canvas)
    await choose('2D')
    const flat = chorus ? '.board-grid' : id === 'echo' ? '.flat-frame' : '.ct-flat'
    await waitFor(
      () =>
        inPage(
          `const e=document.querySelector(arguments[0]);if(!e)return false;
           if(arguments[1]){
             const icons=Array.from(e.querySelectorAll('img.piece-icon'));
             return icons.length===32 && icons.every(i=>i.complete && i.naturalWidth===640 && i.naturalHeight===640);
           }
           const imgs=Array.from(e.querySelectorAll('img'));return imgs.length>=8&&imgs.every(i=>i.complete&&(arguments[2] ? i.naturalWidth>=512&&i.currentSrc.includes('/sculpted-v1/') : i.naturalWidth>0))`,
          flat,
          chorus,
          sculpted,
        ),
      id + ' 2D artwork',
    )
    await capture(id, '2d-reverse', flat)
    await flip()
    await capture(id, '2d', flat)
    report.games.push({ id, ...metrics, rightFrames, farRightFrames })
    await writeFile(join(out, 'measurements.json'), JSON.stringify(report, null, 2))
    process.stdout.write(id + ' ' + metrics.buffer.join('×') + ' / ' + metrics.samples + ' MSAA\n')
  }
  process.stdout.write(out + '\n')
  if (failures.length) process.exitCode = 1
} finally {
  try {
    if (session) await api('/session/' + session, undefined, 'DELETE')
  } finally {
    releaseSimulator()
  }
}
