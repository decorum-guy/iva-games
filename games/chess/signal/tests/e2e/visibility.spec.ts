import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'
import { createGame, legalMoves, square } from '../../src/core'
import type { GameState } from '../../src/core'

type View = '2d' | '3d'
async function point(page: Page, cell: string, dx = 0, height = 0.104, dz = 0) {
  const box = (await page.locator('canvas').boundingBox())!
  const camera = new OrthographicCamera(
    -box.width / 2,
    box.width / 2,
    box.height / 2,
    -box.height / 2,
    0.1,
    50,
  )
  camera.position.set(0, 12, 7)
  camera.zoom = Math.min(box.width / 10.2, box.height / 9.8)
  camera.lookAt(0, 0, 0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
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
async function assertMarkers(page: Page, view: View, marks: Mark[], path: string) {
  const clips: { x: number; y: number; width: number; height: number }[] = []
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
  await expect
    .poll(
      async () => {
        // Decode a single actual screenshot, never marker assets or DOM attributes.
        const png = await page.screenshot({ path })
        const counts = await page.evaluate(
          async ({ base64, clips }) => {
            const image = new Image()
            image.src = `data:image/png;base64,${base64}`
            await image.decode()
            const canvas = document.createElement('canvas')
            canvas.width = image.width
            canvas.height = image.height
            const ctx = canvas.getContext('2d')!
            ctx.drawImage(image, 0, 0)
            const colors = {
              ink: [8, 44, 66],
              paper: [255, 253, 241],
              cyan: [0, 187, 197],
              coral: [196, 72, 39],
            }
            return clips.map((clip) => {
              const pixels = ctx.getImageData(clip.x, clip.y, clip.width, clip.height).data
              const result = { ink: 0, paper: 0, cyan: 0, coral: 0 }
              for (let i = 0; i < pixels.length; i += 4)
                for (const name of Object.keys(colors) as (keyof typeof colors)[]) {
                  if (colors[name].every((v, c) => Math.abs(pixels[i + c] - v) <= 28))
                    result[name]++
                }
              return result
            })
          },
          { base64: png.toString('base64'), clips },
        )
        return marks.map(({ cell, accent }, i) => ({
          cell,
          visible:
            counts[i].ink >= 5 && counts[i].paper >= 5 && (!accent || counts[i][accent] >= 4),
        }))
      },
      {
        message: `${view}: actual source/target pixels must retain opaque light/dark contrast and their distinct accent`,
        timeout: 10000,
      },
    )
    .toEqual(marks.map(({ cell }) => ({ cell, visible: true })))
}
async function ready(page: Page, view: View) {
  if (view === '3d') {
    await expect(page.locator('canvas')).toBeVisible()
    await page.locator('.three-loading').waitFor({ state: 'detached' })
  }
}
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
    await page.goto('/')
    await page.getByRole('button', { name: 'Обучение', exact: true }).click()
    await ready(page, view)
    const pairs = [
      ['c3', 'b1'],
      ['c3', 'd5'],
      ['h4', 'f5'],
      ['e2', 'e4'],
    ]
    for (const [i, [from, to]] of pairs.entries()) {
      await expect(page.getByRole('heading', { name: `Урок ${i + 1}/4` })).toBeVisible()
      if (view === '3d') await page.waitForTimeout(450) // settle the existing fixture transition
      const marks: Mark[] = [
        { cell: from, accent: 'cyan' },
        { cell: to, accent: 'coral' },
      ]
      if (view === '3d') marks.push({ cell: from, flagHeight: i === 3 ? 1.45 : 2 })
      await assertMarkers(page, view, marks, info.outputPath(`lesson${i + 1}-selected.png`))
      await click(page, view, 'a8')
      await assertMarkers(page, view, marks, info.outputPath(`lesson${i + 1}-unselected.png`))
      if (view === '3d') {
        const flag = await point(page, from, 0, i === 3 ? 1.45 : 2)
        await page.mouse.click(flag.x, flag.y)
      } else await click(page, view, from, true)
      await click(page, view, to)
      const next = page.getByRole('button', {
        name: i === 3 ? 'Завершить обучение' : 'Дальше',
        exact: true,
      })
      await expect(next).toBeVisible()
      await next.click()
    }
    expect(errors).toEqual([])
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
