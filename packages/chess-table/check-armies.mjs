// Run against the assembled client on loopback. One fresh profile per registry entry.
// node packages/chess-table/check-armies.mjs http://127.0.0.1:4173
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import registry from '../game-registry/games.json' with { type: 'json' }

function observe() {
  window.__THREE_DEVTOOLS__ = new EventTarget()
  window.armies = []
  window.__THREE_DEVTOOLS__.addEventListener('observe', event => {
    if (event.detail.isScene) window.armies.push(event.detail)
  })
}

// Project the vertices used by the visible scene. World Y alone misses a wide
// foot, particularly on a low rook when viewed from above.
function sculptures(squares) {
  const result = []
  const pitch = 54 * Math.PI / 180
  for (const square of squares) {
    const x = square.charCodeAt(0) - 100.5, z = 4.5 - Number(square[1])
    let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity
    for (const scene of window.armies) scene.traverseVisible(mesh => {
      const positions = mesh.geometry?.attributes.position
      if (!positions || mesh.isInstancedMesh || mesh.material?.isShaderMaterial || mesh.isSprite || positions.count < 45) return
      let piece = mesh
      while (piece && (piece.position.x !== x || piece.position.z !== z || Math.abs(piece.position.y) > .25)) piece = piece.parent
      if (!piece) return
      const point = mesh.position.clone()
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, crown = 0
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
        const y = point.y * Math.cos(pitch) - point.z * Math.sin(pitch)
        a = Math.min(a, point.x)
        b = Math.max(b, point.x)
        c = Math.min(c, y)
        d = Math.max(d, y)
        crown = Math.max(crown, point.y)
      }
      if (crown < .14 || crown > 2.5 || b - a > 1.04) return
      left = Math.min(left, a)
      right = Math.max(right, b)
      bottom = Math.min(bottom, c)
      top = Math.max(top, d)
    })
    result.push([right - left, top - bottom])
  }
  return result
}

async function portraits(squares) {
  const result = []
  for (const square of squares) {
    const cell = [...document.querySelectorAll('[data-square="' + square + '"]')].find(el => el.clientWidth > 5)
    const box = cell.getBoundingClientRect()
    const army = [...document.querySelectorAll('.flat-piece-position')].find(el => {
      const r = el.getBoundingClientRect()
      return Math.abs(r.x - box.x) < 3 && Math.abs(r.y - box.y) < 3
    })
    const host = army ?? cell
    const image = host.querySelector('img:not(.square-marker),svg image')
    if (!image) {
      // The engraved Colossus and Remorse icons use inline vector paths.
      const svg = host.querySelector('svg.piece-icon')
      const visible = svg.querySelector('g[stroke],path')
      const rect = visible.getBoundingClientRect()
      result.push([rect.width / box.width, rect.height / box.width])
      continue
    }
    const asset = new Image()
    asset.src = image.currentSrc || image.href.baseVal
    await asset.decode()
    const canvas = document.createElement('canvas')
    const n = canvas.width = canvas.height = 512
    const context = canvas.getContext('2d')
    context.drawImage(asset, 0, 0, n, n)
    const { data } = context.getImageData(0, 0, n, n)
    let l = n, r = -1, t = n, b = -1
    for (let i = 0; i < n * n; i++) if (data[i * 4 + 3] >= 96) {
      const x = i % n, y = Math.floor(i / n)
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
    }
    const rect = image.getBoundingClientRect()
    result.push([(r - l + 1) * rect.width / n / box.width, (b - t + 1) * rect.height / n / box.width])
  }
  return result
}

function check(game, view, side, sizes) {
  const name = [game, view, side].join(' ')
  const [pawn, bishop, rook] = sizes
  console.log(name, JSON.stringify(sizes.map(pair => pair.map(value => +value.toFixed(3)))))
  for (const [width, height] of sizes) assert.ok(width > .20 && height > .31, name + ' missing or unreadable silhouette')
  for (const [width, height] of [bishop, rook]) {
    const area = pawn[0] * pawn[1] / (width * height)
    const ratio = pawn[1] / height
    // Allow a squat but unmistakably short base. Never accept the near-equal
    // projected height/width pair that escaped the old bishop-only comparison.
    assert.ok(ratio < .82 && area < .80, name + ' pawn too large for adjacent pieces')
    if (game === 'borrowed-strike') assert.ok(ratio < .73 && area < .56 && pawn[0] < width * .86, name + ' plumb bob')
  }
}

async function inspect(page, game, route) {
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' }).first()
  const cell = square => page.locator('[data-square="' + square + '"]:visible').first()
  const toggle = async view => {
    if (game === 'chorus') await page.locator('.game-header button:visible').filter({ hasText: view }).first().click()
    else if (game === 'colossus') await page.locator('.board-view-toggle button:visible').click()
    else await button(game === 'signal' ? new RegExp(': ' + view + '$') : view).click()
  }
  const settings = {
    echo: ['echo.prefs', { language: 'ru', three: false }],
    signal: ['signal:settings:1', { lang: 'ru', view: '2d', mode: 'local', color: 'white', level: 4, flipped: false }],
    chimera: ['chimera.settings.v1', { lang: 'ru', view: '2d', volume: 0, level: 4, color: 'white' }],
    remorse: ['remorse-settings-v1', { board: '2d', locale: 'ru', sound: false }],
    overdrive: ['overdrive-settings-v1', { version: 1, settings: { lang: 'ru', view: '2d', volume: 0, mute: true, reduced: true } }],
    colossus: ['colossus.settings.v1', { lang: 'ru', view: '2d', sound: false, reduced: true, theme: 'ivory' }],
    wildcard: ['iva.wildcard.preferences.v1', { lang: 'ru', view: '2d', volume: 0, level: 1 }],
    chorus: ['iva.chorus.preferences.v1', { language: 'ru', sound: false, view: '2d' }],
  }[game] ?? ['iva-table.' + game + '.settings', { ru: true, sound: false, three: false, level: 4, side: 'white' }]
  await page.addInitScript(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), settings)
  await page.addInitScript(observe)
  await page.goto(route)
  if (game === 'colossus') await page.getByTestId('start-game').click()
  else if (game === 'remorse') {
    for (const id of ['mode-friend', 'mode-hotseat', 'setup-start']) await page.getByTestId(id).click()
  } else if (game === 'overdrive') {
    await button('На одном устройстве').click()
    await button('Начать партию').click()
  } else {
    await button(/^С другом/).click()
    await button('На одном устройстве').click()
    if (game === 'wildcard') await button('Показать мою руку').click()
    if (game === 'doubles') await button('К доске').click()
    if (['chorus', 'signal'].includes(game)) await button('Начать партию').click()
    if (game === 'echo') await page.locator('.instruction').filter({ hasText: 'Выберите фигуру' }).waitFor()
    if (['veil', 'impostor', 'synchro'].includes(game)) {
      const open = button(/^Открыть (карту|доску)/)
      if (await open.isVisible()) await open.click()
    }
  }

  const camera = page.locator('.chess-camera-side select:visible').first()
  await page.locator('[data-square], .chess-camera-side select:visible').first().waitFor({ state: 'attached' })
  if (await camera.isVisible()) await toggle('2D')
  const ready = {
    remorse: '.remorse-scene[data-scene-ready=true]', overdrive: '.od-board-host[data-army=ready]',
    colossus: '.scene-hp', wildcard: '.wc-board-3d[data-model=sculpted]',
    signal: '.board-frame.three:not(:has(.three-loading)) canvas', chimera: '.three-board[data-model=sculpted]',
    echo: '.echo-three[data-ready=true]', chorus: '.chorus-webgl canvas[data-army=ready]',
  }[game] ?? '.ct-canvas[data-ready=true]'
  const both = game !== 'colossus'
  const sides = both ? ['white', 'black'] : ['white']
  const squares = side => game === 'colossus' ? ['c2', 'c1', 'a1'] : side === 'white' ? ['a2', 'c1', 'a1'] : ['a7', 'c8', 'a8']
  for (const side of sides) {
    if (game === 'veil' && side === 'black') {
      await cell('e2').click()
      await cell('e4').click()
      await button(/^Открыть карту/).click()
    }
    await cell(squares(side)[0]).waitFor()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await page.waitForTimeout(350)
    check(game, '2d', side, await page.evaluate(portraits, squares(side)))
    if (game === 'veil' || !both || side === 'black') {
      await toggle('3D')
      await page.locator(ready).first().waitFor()
      await camera.waitFor()
      await page.waitForTimeout(550)
      for (const seat of game === 'veil' ? [side] : sides) check(game, '3d', seat, await page.evaluate(sculptures, squares(seat)))
      if (game === 'veil' && side === 'white') await toggle('2D')
    }
  }
}

const [url, ...filter] = process.argv.slice(2)
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname))
const browser = await chromium.launch({ args: process.env.CHESS_NATIVE ? ['--enable-gpu', '--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'] })
try {
  for (const { gameId, chess } of registry.games) {
    if (!chess || filter.length && !filter.includes(gameId)) continue
    const page = await browser.newPage({ baseURL: url, viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })
    try {
      page.setDefaultTimeout(25000)
      await inspect(page, gameId, chess.route)
    } catch (error) {
      console.error(gameId, error)
      process.exitCode = 1
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
