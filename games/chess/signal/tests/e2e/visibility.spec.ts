import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { expect, test } from '@playwright/test'
import type { CDPSession, Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { OrthographicCamera, Vector3 } from 'three'
import { createGame, legalMoves, square } from '../../src/core'
import type { GameState } from '../../src/core'
import { screenshotPixels } from '@iva-games/chess-table/testing/screenshot-pixels'

type View = '2d' | '3d'
async function point(page: Page, cell: string, dx = 0, height = 0.104, dz = 0) {
  const box = (await page.locator('canvas').boundingBox())!
  const camera = new OrthographicCamera()
  fitChessCamera(camera, box.width, box.height)
  const n = square(cell)
  const v = new Vector3((n % 8) - 3.5 + dx, height, 3.5 - Math.floor(n / 8) + dz).project(camera)
  return { x: box.x + ((v.x + 1) * box.width) / 2, y: box.y + ((1 - v.y) * box.height) / 2 }
}
async function click(page: Page, view: View, cell: string, piece = false) {
  if (view === '2d') await page.locator(`.board2d [data-square="${cell}"]`).click()
  else {
    const p = await point(page, cell, piece ? 0 : 0.4, piece ? 0.75 : 0.104)
    await page.mouse.click(p.x, p.y)
  }
}
type Mark = { cell: string; accent?: 'cyan' | 'coral'; flagHeight?: number }
type Clip = { x: number; y: number; width: number; height: number }
async function compositorFrame(session: CDPSession, clip: Clip) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      captureFrame(session, clip),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Chromium compositor did not return a screenshot')), 7_000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
async function captureFrame(session: CDPSession, clip: Clip) {
  const capture = async (scale: number) => Buffer.from((await session.send('Page.captureScreenshot', {
    format: 'png', fromSurface: true, captureBeyondViewport: false, optimizeForSpeed: true,
    clip: { ...clip, scale },
  })).data, 'base64')
  const png = await capture(1)
  // A separate debugger session can capture at CSS or native resolution,
  // including when the page itself emulates a higher devicePixelRatio.
  const width = png.readUInt32BE(16)
  return width === clip.width ? png : capture(clip.width / width)
}
async function assertMarkers(page: Page, view: View, marks: Mark[], path: string) {
  const clips: Clip[] = []
  for (const { cell, flagHeight } of marks) {
    if (view === '2d')
      clips.push((await page.locator(`.board2d [data-square="${cell}"]`).boundingBox())!)
    else if (flagHeight) {
      const a = await point(page, cell, -0.24, flagHeight),
        b = await point(page, cell, 0.24, flagHeight)
      clips.push({ x: a.x, y: a.y - (b.x - a.x) / 2, width: b.x - a.x, height: b.x - a.x })
    } else {
      const a = await point(page, cell, -0.49, 0.104, -0.49),
        b = await point(page, cell, 0.49, 0.104, 0.49)
      clips.push({ x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y })
    }
  }
  const viewport = page.viewportSize()!
  const x = Math.max(0, Math.floor(Math.min(...clips.map(clip => clip.x))))
  const y = Math.max(0, Math.floor(Math.min(...clips.map(clip => clip.y))))
  const right = Math.min(viewport.width, Math.ceil(Math.max(...clips.map(clip => clip.x + clip.width))))
  const bottom = Math.min(viewport.height, Math.ceil(Math.max(...clips.map(clip => clip.y + clip.height))))
  const capture = { x, y, width: right - x, height: bottom - y }
  const context = page.context()
  let compositor = view === '3d' && context.browser()?.browserType().name() === 'chromium'
    ? await context.newCDPSession(page) : undefined
  let diagnostics: Record<string, unknown> = { view, path, marks, clips, capture, source: compositor ? 'compositor' : 'page' }
  const started = Date.now()
  try {
    await mkdir(dirname(path), { recursive: true })
    await expect
      .poll(
        async () => {
          // Decode a single actual screenshot, never marker assets or DOM attributes.
          const capturing = Date.now()
          diagnostics = { ...diagnostics, phase: 'screenshot', elapsedMs: capturing - started }
          // Read the already-composited WebGL frame. Preparing a page screenshot
          // can stall a software renderer while synchronising unrelated layout.
          let png: Buffer | undefined
          if (compositor) {
            try {
              png = await compositorFrame(compositor, capture)
            } catch (error) {
              await compositor.detach().catch(() => undefined)
              compositor = undefined
              diagnostics = { ...diagnostics, source: 'page', compositorError: String(error) }
            }
          }
          png ??= await page.screenshot({ scale: 'css', clip: capture, timeout: 7_000 })
          const decoding = Date.now()
          await writeFile(path, png)
          diagnostics = {
            ...diagnostics,
            phase: 'decode',
            screenshotMs: decoding - capturing,
            bytes: png.length,
          }
          const frame = screenshotPixels(png)
          expect([frame.width, frame.height]).toEqual([capture.width, capture.height])
          const colors = {
            ink: [8, 44, 66],
            paper: [255, 253, 241],
            cyan: [0, 187, 197],
            coral: [196, 72, 39],
          }
          const counts = clips.map((clip) => {
            const result = { ink: 0, paper: 0, cyan: 0, coral: 0 }
            // Match CanvasRenderingContext2D.getImageData's integer rectangle.
            const left = Math.trunc(clip.x) - capture.x,
              top = Math.trunc(clip.y) - capture.y
            for (let y = top; y < top + Math.trunc(clip.height); y++) {
              for (let x = left; x < left + Math.trunc(clip.width); x++) {
                if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) continue
                const row = frame.rows[y],
                  offset = x * frame.channels
                for (const name of Object.keys(colors) as (keyof typeof colors)[]) {
                  if (colors[name].every((v, c) => Math.abs(row[offset + c] - v) <= 28))
                    result[name]++
                }
              }
            }
            return result
          })
          const evidence = marks.map(({ cell, accent, flagHeight }, i) => ({
            cell,
            flagHeight,
            clip: clips[i],
            pixels: counts[i],
            visible:
              counts[i].ink >= 5 && counts[i].paper >= 5 && (!accent || counts[i][accent] >= 4),
          }))
          diagnostics = {
            ...diagnostics,
            phase: 'compared',
            decodeMs: Date.now() - decoding,
            screenshot: {
              width: frame.width,
              height: frame.height,
              scale: 'css',
              viewport: page.viewportSize(),
            },
            evidence,
          }
          return evidence
        },
        {
          message: `${view}: actual source/target pixels must retain opaque light/dark contrast and their distinct accent`,
          timeout: 25000,
        },
      )
      .toEqual(marks.map(({ cell }) => expect.objectContaining({ cell, visible: true })))
    if (process.env.SIGNAL_PIXEL_DIAGNOSTICS === '1')
      console.info(
        'SIGNAL rendered-marker evidence:',
        JSON.stringify({ ...diagnostics, totalMs: Date.now() - started }),
      )
  } catch (error) {
    console.error(
      'SIGNAL rendered-marker evidence:',
      JSON.stringify({ ...diagnostics, totalMs: Date.now() - started }),
    )
    throw error
  } finally {
    await compositor?.detach()
  }
}
async function ready(page: Page, view: View) {
  if (view === '3d') {
    await page.locator('canvas').waitFor({ state: 'visible', timeout: 30000 })
    await page.locator('.three-loading').waitFor({ state: 'detached' })
  }
}
async function openPosition(page: Page, view: View, state: GameState) {
  await page.addInitScript(
    ({ view, state }) => {
      localStorage.setItem('signal:settings:1', JSON.stringify({ view, sound: false }))
      localStorage.setItem(
        'signal:save:1',
        JSON.stringify({ state, mode: 'local', color: 'white', level: 1, undo: [] }),
      )
    },
    { view, state },
  )
  await page.goto('/')
  await ready(page, view)
}
test('all eight flat ranks, files and connection marks fit in either orientation', async ({ page }) => {
  await openPosition(page, '2d', createGame())
  const grid = page.locator('.board-frame.flat .board2d')
  for (const flip of [false, true]) {
    if (flip) await page.getByRole('button', { name: 'Развернуть', exact: true }).click()
    const layout = await grid.evaluate(board => {
      const bounds = board.getBoundingClientRect()
      const cells = [...board.querySelectorAll<HTMLButtonElement>('[data-square]')]
      const outside = cells.filter(cell => {
        const r = cell.getBoundingClientRect()
        return Math.abs(r.width - bounds.width / 8) > 1 || Math.abs(r.height - bounds.height / 8) > 1 ||
          [...cell.querySelectorAll('.file-label, .rank-label, .piece-icon path')].some(mark => {
            const m = mark.getBoundingClientRect()
            return m.left < bounds.left - 1 || m.right > bounds.right + 1 ||
              m.top < bounds.top - 1 || m.bottom > bounds.bottom + 1
          })
      }).map(cell => cell.dataset.square)
      return { cells: cells.length, first: cells[0]?.dataset.square, last: cells.at(-1)?.dataset.square, outside }
    })
    expect(layout).toEqual({ cells: 64, first: flip ? 'h1' : 'a8', last: flip ? 'a8' : 'h1', outside: [] })
  }
})

for (const view of ['2d', '3d'] as const) {
  test(`${view} tutorial source and destination remain visibly marked through every selection`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === 'landscape',
      'This pixel audit covers desktop and 390 px phone.',
    )
    test.setTimeout(120000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(
      (view) => localStorage.setItem('signal:settings:1', JSON.stringify({ view, sound: false })),
      view,
    )
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.getByRole('button', { name: 'Обучение', exact: true }).click()
    await page.getByTestId('tutorial-start').click()
    await ready(page, view)
    const pairs = [
      ['c3', 'b1'],
      ['c3', 'd5'],
      ['h4', 'f5'],
      ['b2', 'b3'],
    ]
    for (const [i, [from, to]] of pairs.entries()) {
      await expect(page.getByRole('heading', { name: `Урок ${i + 1}/4` })).toBeVisible()
      await page.getByRole('button',{name:'Подсказка',exact:true}).click()
      if (i>=2) await click(page,view,from,true)
      if (view === '3d') await page.waitForTimeout(450) // settle the existing fixture transition
      const marks: Mark[] = [
        { cell: from, accent: 'cyan' },
        { cell: to, accent: 'coral' },
      ]
      if (view === '3d') marks.push({ cell: from, flagHeight: i === 3 ? 1.45 : 2 })
      await assertMarkers(page, view, marks, info.outputPath(`lesson${i + 1}-selected.png`))
      await click(page, view, from, true)
      await assertMarkers(page, view, marks, info.outputPath(`lesson${i + 1}-unselected.png`))
      if (view === '3d') {
        const flag = await point(page, from, 0, i === 3 ? 1.45 : 2)
        await page.mouse.click(flag.x, flag.y)
      } else await click(page, view, from, true)
      await click(page, view, to)
      if (i===1) await page.getByRole('button',{name:'Показать ответ чёрных'}).click()
      const next = page.getByRole('button', {
        name: i === 3 ? 'Завершить обучение' : 'Дальше',
        exact: true,
      })
      await expect(next).toBeVisible()
      await next.click()
    }
    expect(errors).toEqual([])
  })
  test(`${view} diagonal link crosses the selected pawn's frame on b3`, async ({ page }, info) => {
    const state: GameState = {
      ...createGame(),
      repetition: {},
      pieces: [
        { id: 'wk', kind: 'king', color: 'white', square: square('f1'), virgin: false },
        { id: 'bk', kind: 'king', color: 'black', square: square('h4'), virgin: false },
        { id: 'a', kind: 'pawn', color: 'white', square: square('a2'), virgin: false },
        { id: 'b', kind: 'pawn', color: 'white', square: square('b3'), virgin: false },
      ],
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openPosition(page, view, state)
    await click(page, view, 'b3', true)
    const toggle = page.getByRole('button', { name: 'Связи', exact: true })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    const off = screenshotPixels(await page.screenshot({ scale: 'css', path: info.outputPath('frame.png') }))
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    const on = screenshotPixels(
      await page.screenshot({ scale: 'css', path: info.outputPath('b3.png') }),
    )

    // Only count pixels that were the cyan selection frame before enabling the link.
    const cell = view === '2d'
      ? (await page.locator('.board2d [data-square="b3"]').boundingBox())!
      : null
    const left = cell
      ? { x: cell.x, y: cell.y + cell.height / 2 }
      : await point(page, 'b3', -0.5)
    const bottom = cell
      ? { x: cell.x + cell.width / 2, y: cell.y + cell.height }
      : await point(page, 'b3', 0, 0.104, 0.5)
    let crossed = 0
    for (let y = Math.ceil(left.y); y < bottom.y; y++) {
      for (let x = Math.ceil(left.x); x < bottom.x; x++) {
        const offset = x * off.channels
        const row = off.rows[y]
        const wasCyan = row[offset] < 30 &&
          Math.abs(row[offset + 1] - 187) < 25 && Math.abs(row[offset + 2] - 197) < 25
        // The warm island stroke reduces blue even when antialiased at phone scale.
        if (wasCyan && row[offset + 2] - on.rows[y][x * on.channels + 2] > 20) crossed++
      }
    }
    expect(crossed, 'The path must paint over the cyan frame towards a2').toBeGreaterThan(0)
  })

  test(`${view} normal quiet and occupied capture targets contrast on both square colors`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === 'landscape',
      'This pixel audit covers desktop and 390 px phone.',
    )
    const state: GameState = {
      ...createGame(),
      repetition: {},
      pieces: [
        { id: 'qa-king', kind: 'king', color: 'white', square: square('d3'), virgin: false },
        { id: 'qa-queen', kind: 'queen', color: 'white', square: square('d4'), virgin: false },
        { id: 'qa-enemy-king', kind: 'king', color: 'black', square: square('h8'), virgin: false },
        {
          id: 'qa-light-target',
          kind: 'pawn',
          color: 'black',
          square: square('d7'),
          virgin: false,
        },
        { id: 'qa-dark-target', kind: 'pawn', color: 'black', square: square('f4'), virgin: false },
      ],
    }
    for (const to of ['e4', 'e5', 'd7', 'f4'])
      expect(legalMoves(state)).toContainEqual({ from: square('d4'), to: square(to) })
    await openPosition(page, view, state)
    await click(page, view, 'd4', true)
    await assertMarkers(
      page,
      view,
      [
        { cell: 'd4', accent: 'cyan' },
        { cell: 'e4' },
        { cell: 'e5' },
        { cell: 'd7', accent: 'coral' },
        { cell: 'f4', accent: 'coral' },
      ],
      info.outputPath('ordinary-move-and-capture.png'),
    )
    await click(page, view, 'f4')
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('signal:save:1')!).state.ply))
      .toBe(1)
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      w: innerWidth,
      h: innerHeight,
    }))
    expect(dimensions.width).toBeLessThanOrEqual(dimensions.w)
    expect(dimensions.height).toBeLessThanOrEqual(dimensions.h)
  })
}

test('3d network toggle paints legible solid and dashed links across both tile colors', async ({
  page,
}, info) => {
  const state: GameState = {
    ...createGame(),
    repetition: {},
    pieces: [
      { id: 'wk', kind: 'king', color: 'white', square: square('a8'), virgin: false },
      { id: 'bk', kind: 'king', color: 'black', square: square('h2'), virgin: false },
      { id: 'relay', kind: 'rook', color: 'black', square: square('c2'), virgin: false },
      { id: 'island', kind: 'rook', color: 'black', square: square('b5'), virgin: false },
      { id: 'pawn', kind: 'pawn', color: 'black', square: square('g5'), virgin: false },
    ],
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openPosition(page, '3d', state)
  const toggle = page.getByRole('button', { name: 'Связи', exact: true })
  for (const [source, rank] of [['h2', '2'], ['g5', '5']]) {
    const solid = rank === '2'
    await click(page, '3d', source, true)
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    const off = screenshotPixels(await page.screenshot({ scale: 'css' }))
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    const on = screenshotPixels(await page.screenshot({
      scale: 'css', path: info.outputPath(solid ? 'connected.png' : 'island.png'),
    }))
    for (const file of ['e', 'f']) {
      const cell = file + rank
      const left = await point(page, cell, -0.44, 0.21)
      const right = await point(page, cell, 0.44, 0.21)
      // Between piece bases, measure the visible stroke against the same
      // unpainted tile. Shadows, tile color and selection are present in both frames.
      let visible = 0, columns = 0
      for (let x = Math.ceil(left.x); x < right.x; x++) {
        let changed = 0, contrast = 1
        const along = (x + .5 - left.x) / (right.x - left.x)
        const center = Math.round(left.y + along * (right.y - left.y))
        for (let y = center - 5; y <= center + 5; y++) {
          const a = relativeLuminance(off.rows[y], x * off.channels)
          const b = relativeLuminance(on.rows[y], x * on.channels)
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
          if (ratio > 1.4) changed++
          contrast = Math.max(contrast, ratio)
        }
        if (changed >= 4 && contrast >= 3) visible++
        columns++
      }
      const coverage = visible / columns
      expect(coverage, cell + ' visible stroke coverage').toBeGreaterThan(solid ? 0.9 : 0.35)
      if (!solid) expect(coverage, cell + ' dashed gaps').toBeLessThan(0.85)
    }
  }
})

function relativeLuminance(row: Uint8Array, offset: number) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, channel) => {
    const value = row[offset + channel] / 255
    return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  }, 0)
}

async function blackPawnTop(page: Page, cell: string) {
  // Read only the middle of the pawn's crown, above the square overlays.
  // Blender measures the pawn at .7336 cells; its seated crown reaches .8186.
  const top = await point(page, cell, 0, 1.06)
  const bottom = await point(page, cell, 0, .63)
  const frame = screenshotPixels(await page.screenshot({ scale: 'css' }))
  // The polished crown has a moving highlight across its centre. Sample a
  // strip inside its measured radius so the navy glaze defines the silhouette.
  const left = Math.round((await point(page, cell, -.07, 1.06)).x)
  const right = Math.round((await point(page, cell, .07, 1.06)).x)
  for (let y = Math.floor(top.y); y <= Math.ceil(bottom.y); y++) {
    const row = frame.rows[y]
    let adjacent = 0
    for (let x = left; x <= right; x++) {
      const i = x * frame.channels
      const navy = row[i] < 70 && row[i + 1] < 86 && row[i + 2] > row[i + 1] + 12
      adjacent = navy ? adjacent + 1 : 0
      if (adjacent >= 2) return y
    }
  }
  return null
}

test('3d selection keeps the opposing pawn still until its actual move', async ({ page }) => {
  const state: GameState = {
    ...createGame(),
    repetition: {},
    pieces: [
      { id: 'wk', kind: 'king', color: 'white', square: square('d1'), virgin: false },
      { id: 'white-pawn-4', kind: 'pawn', color: 'white', square: square('e2'), virgin: true },
      { id: 'bk', kind: 'king', color: 'black', square: square('f7'), virgin: false },
      { id: 'bp', kind: 'pawn', color: 'black', square: square('e6'), virgin: false },
    ],
  }
  const start = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: start })
  await openPosition(page, '3d', state)
  await page.clock.pauseAt(new Date(start.getTime() + 3600000))
  await page.clock.runFor(400)
  const resting = await blackPawnTop(page, 'e6')
  expect(resting).not.toBeNull()
  for (const cell of ['e6', 'e2']) {
    await click(page, '3d', cell, true)
    await page.clock.runFor(160)
    await expect(page.locator(`.board-access [data-square="${cell}"]`)).toHaveAttribute('aria-pressed', 'true')
    expect(await blackPawnTop(page, 'e6'), `mid-selection of ${cell}`).toBe(resting)
    await page.clock.runFor(240)
    expect(await blackPawnTop(page, 'e6'), `after selecting ${cell}`).toBe(resting)
  }
  await click(page, '3d', 'e4')
  await page.clock.runFor(400)
  await expect(page.locator('.board-access [data-square="e4"] svg')).toHaveCount(1)
  await click(page, '3d', 'e6', true)
  await click(page, '3d', 'e5')
  await page.clock.runFor(400)
  await expect(page.locator('.board-access [data-square="e5"] svg')).toHaveCount(1)
  expect(await blackPawnTop(page, 'e6')).toBeNull()
  expect(await blackPawnTop(page, 'e5')).not.toBeNull()
})

for (const density of [1, 2, 3]) {
  test.describe(`at ${density}x display density`, () => {
    test.use({ deviceScaleFactor: density })
    test('3d pieces render at display resolution with antialiasing', async ({ page }, info) => {
      test.setTimeout(120000)
      await openPosition(page, '3d', createGame())
      const readBuffer = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const gl = canvas.getContext('webgl2')!
        const rect = canvas.getBoundingClientRect()
        return {
          width: gl.drawingBufferWidth / rect.width,
          height: gl.drawingBufferHeight / rect.height,
          antialias: gl.getContextAttributes()?.antialias,
          samples: gl.getParameter(gl.SAMPLES) as number,
        }
      })
      const rect = (await page.locator('canvas').boundingBox())!
      // At 3× on a wide desktop, the pixel budget can be reached before 4.5×.
      const minimum = Math.min(Math.max(2, 1.5 * density), Math.sqrt(8_000_000 / (rect.width * rect.height)))
      await expect.poll(async () => (await readBuffer()).width, { timeout: 30000 })
        .toBeGreaterThanOrEqual(minimum - .01)
      const initial = await readBuffer()
      expect(initial.height).toBeGreaterThanOrEqual(minimum - .01)
      expect(initial.width).toBeGreaterThanOrEqual(density - .01)
      await click(page, '3d', 'e2', true)
      await expect(page.locator('.board-access [data-square="e2"]')).toHaveAttribute('aria-pressed', 'true')
      await click(page, '3d', 'e4')
      await expect(page.locator('.board-access [data-square="e4"] svg')).toHaveCount(1)
      const buffer = await readBuffer()
      const centre = await point(page, 'e4', 0, .7)
      const edge = await point(page, 'e4', 1, .7)
      const radius = Math.ceil(Math.abs(edge.x - centre.x))
      const clip = { x: Math.floor(centre.x) - radius, y: Math.floor(centre.y) - radius, width: radius * 2, height: radius * 2 }
      const portrait = screenshotPixels(await page.screenshot({ scale: 'device', path: info.outputPath('pieces.png'), clip }))
      expect(portrait.width).toBe(clip.width * density)
      expect(portrait.height).toBe(clip.height * density)
      expect(buffer.width).toBeCloseTo(initial.width, 2)
      expect(buffer.height).toBeCloseTo(initial.height, 2)
      expect(buffer.antialias).toBe(true)
      expect(buffer.samples).toBeGreaterThan(0)
    })
  })
}

test('the cold 3D board keeps both back ranks reachable while its sculpture loads', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'The rectangular desktop board exercises the loading layout.')
  let resume!: () => void
  const gate = new Promise<void>(resolve => { resume = resolve })
  await page.route(url => url.pathname === '/assets/signal/atelier/pieces.glb', async route => {
    await gate
    await route.continue()
  })
  try {
    await page.goto('/')
    await page.getByRole('button', { name: 'Начать партию', exact: true }).click()
    const loading = page.locator('.three-loading .board2d')
    for (const cell of ['a8', 'h8', 'a1', 'h1']) {
      const square = loading.locator('[data-square="' + cell + '"]')
      expect(await square.evaluate(el => {
        const r = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      })).toBe(true)
    }
    await loading.locator('[data-square="e2"]').click()
    await expect(loading.locator('[data-square="e4"]')).toHaveClass(/target/)
    resume()
    await page.locator('.three-loading').waitFor({ state: 'detached', timeout: 30000 })
    await expect(page.locator('.board-access [data-square="e2"]')).toHaveAttribute('aria-pressed', 'true')
  } finally { resume() }
})
