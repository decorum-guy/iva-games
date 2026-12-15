import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { Bishop, King, Knight, Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { OrthographicCamera, Vector3 } from 'three'
import { checked, create, legalMoves, positionFrom } from '../src/core/rules'

const shared = {
  a8: -Rook, b8: -Knight, c8: -Bishop, d8: -King, g8: -Rook,
  a7: -Pawn, b7: -Pawn, c7: -Pawn, d7: -Pawn, f7: -Pawn, d6: -Pawn, h6: -Pawn,
  a1: Rook, e1: King, g1: Knight, c3: Knight, a2: Pawn, b2: Pawn, c2: Pawn,
  d2: Pawn, f2: Pawn, d3: Pawn, g3: Pawn,
}
const pinned = positionFrom({ ...shared, e8: -Queen, f4: -Knight, e3: Bishop, d1: Queen, g2: Pawn })
const mated = positionFrom({ ...shared, e3: -Queen, f3: Pawn })

async function openSaved(page: Page, position: typeof pinned) {
  const state = create(position)
  await page.addInitScript(saved => {
    localStorage.setItem('iva-table.two-faced.local.v1', JSON.stringify({
      id: 'guide-game', revision: 0, mode: 'hotseat', side: 'white', level: 4, state: saved,
    }))
  }, state)
  await page.goto('/two-faced/')
  await page.getByRole('button', { name: '2D', exact: true }).click()
  await page.getByRole('button', { name: state.end ? 'Последняя партия' : 'Продолжить', exact: true }).click()
}
test('the e3 bishop explains its pin and the guide returns to the selected square', async ({ page }) => {
  expect(checked(pinned)).toBe(false)
  expect(legalMoves(pinned)).toHaveLength(21)
  await openSaved(page, pinned)
  const saved = () => page.evaluate(() => localStorage.getItem('iva-table.two-faced.local.v1'))
  const before = await saved()
  await page.locator('[data-square=e3]').click()
  await expect(page.getByText('Связка. Ферзь e8 даст шах королю e1, если освободить e3.')).toBeVisible()
  await expect(page.locator('.ct-target, .ct-capture')).toHaveCount(0)
  const trigger = page.getByRole('button', { name: 'Справочник ходов' })
  await trigger.click()
  const guide = page.getByRole('dialog', { name: 'Справочник ходов' })
  await expect(guide.getByRole('button', { name: 'Слон', exact: true })).toHaveAttribute('aria-pressed','true')
  await expect(guide.getByRole('button', { name: 'Тёмная клетка' })).toHaveAttribute('aria-pressed','true')
  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(page.locator('.tf-selected-form')).toContainText('Слон · e3')
  expect(await saved()).toBe(before)
})
test('the dark queen on e3 accounts for every neighbouring king square at mate', async ({ page }) => {
  expect(create(mated).end).toEqual({ winner: 'black', reason: 'checkmate' })
  await openSaved(page, mated)
  await page.getByText('Почему мат?', { exact: true }).click()
  const detail = page.locator('.tf-mate')
  await expect(detail).toContainText('Король e1 под шахом')
  await expect(detail).toContainText('Ферзь e3 · ⚫ тёмная клетка')
  await expect(detail).toContainText('d1, e2, f1')
  await expect(detail).toContainText('d2, f2')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(detail).toContainText('The king on e1 is in check')
  await expect(detail).toContainText('occupied by friendly pieces')
  await page.locator('[data-square=e3]').click()
  await expect(page.getByRole('region', {name:'Piece moves'})).toContainText('Black · ⚫ Dark square')
  await expect(page.locator('.ct-target, .ct-capture')).toHaveCount(0)
})
test('pointing and keyboard focus inspect either army without changing the saved move or selection', async ({ page }) => {
  await openSaved(page, pinned)
  const saved = () => page.evaluate(() => localStorage.getItem('iva-table.two-faced.local.v1'))
  const before = await saved()
  const card = page.getByRole('region', {name:'Ходы фигуры'})
  await page.locator('[data-square=e1]').click()
  const legal = await page.locator('.ct-target, .ct-capture').count()
  expect(legal).toBeGreaterThan(0)
  await page.locator('[data-square=c3]').hover()
  await expect(card).toContainText('Конь · c3')
  await page.locator('[data-square=e8]').hover()
  await expect(card).toContainText('Ферзь · e8')
  await expect(card).toContainText('Чёрные · ⚪ Светлая клетка')
  await expect(card.locator('.origin img')).toHaveAttribute('src', /b-queen\.webp/)
  await expect(card.locator('[data-at=e1]')).toHaveAttribute('data-mark', 'both')
  await page.locator('[data-square=a7]').click()
  await expect(card).toContainText('Пешка · a7')
  await expect(card.locator('[data-at=a6]')).toHaveAttribute('data-mark','capture')
  await expect(card.locator('[data-at=b6]')).toHaveAttribute('data-mark','quiet')
  await expect(page.locator('[data-square=e1]')).toHaveClass(/ct-selected/)
  await expect(page.locator('.ct-target, .ct-capture')).toHaveCount(legal)
  await page.getByRole('button', {name:'Развернуть доску'}).click()
  await expect(card.locator('[data-at]').first()).toHaveAttribute('data-at','h1')
  const stage = page.getByRole('group', {name:'Шахматная доска'})
  await stage.focus()
  await page.keyboard.press('ArrowRight')
  await expect(card).toContainText('Ладья · g8')
  expect(await saved()).toBe(before)
})
test('the 3D pointer picks the sculpture above the board as well as a piece on its square', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'reduce'})
  await openSaved(page, pinned)
  await page.getByRole('button', {name:'3D',exact:true}).click()
  const canvas = page.locator('[data-ready=true] canvas')
  await expect(canvas).toBeVisible({timeout:45_000})
  await page.getByRole('combobox', {name:'Ракурс доски'}).selectOption('front')
  const box = (await canvas.boundingBox())!
  const camera = new OrthographicCamera()
  fitChessCamera(camera, box.width, box.height, 'front')
  for (const [address, height, title] of [['c3', .18, 'Конь · c3'], ['e8', .83, 'Ферзь · e8']] as const) {
    const at = square(address)
    const point = new Vector3(at % 8 - 3.5, height, 3.5 - Math.floor(at / 8)).project(camera)
    await page.mouse.move(box.x + (1 + point.x) * box.width / 2, box.y + (1 - point.y) * box.height / 2)
    await expect(page.getByRole('region', {name:'Ходы фигуры'})).toContainText(title)
  }
  await expect(page.getByRole('button', {name:'Отмена',exact:true})).toHaveCount(0)
})
test('holding a capturable enemy on a phone inspects it; a subsequent tap captures it once', async ({ browser, baseURL }) => {
  const phone = await browser.newContext({baseURL, viewport:{width:390,height:844}, deviceScaleFactor:3, isMobile:true, hasTouch:true})
  try {
    const page = await phone.newPage()
    await page.goto('/two-faced/')
    await page.getByRole('button', {name:'2D',exact:true}).tap()
    await page.getByRole('button', {name:'Обучение',exact:true}).tap()
    await page.getByTestId('tutorial-start').tap()
    await page.locator('[data-square=e3]').tap()
    const enemy = page.locator('[data-square=e4]')
    await expect(enemy).toHaveAccessibleName(/цель/)
    const box = (await enemy.boundingBox())!
    const touch = await phone.newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]})
    const card = page.getByRole('region', {name:'Ходы фигуры'})
    await expect(card).toContainText('Пешка · e4')
    await expect(card).toContainText('Чёрные · ⚪')
    expect(await enemy.boundingBox()).toEqual(box)
    await page.waitForTimeout(550) // Hold beyond the board's long-press gesture.
    await touch.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]})
    await expect(enemy).toHaveAccessibleName(/Чёрные, пешка.*цель/)
    await expect(page.locator('[data-square=e3]')).toHaveClass(/ct-selected/)
    await enemy.tap()
    await expect(enemy).toHaveAccessibleName(/Белые, пешка/)
    await expect(page.getByRole('status')).toContainText('Сыграйте за чёрных')
    await page.getByRole('button', {name:'Назад',exact:true}).tap()
    await expect(card).toContainText('Пешка · e4')
    await page.reload()
    await page.getByRole('button', {name:'Продолжить обучение'}).tap()
    await expect(card).toContainText('Пешка · e4')
    await expect(page.locator('[data-square=e3]')).toHaveClass(/ct-selected/)
    await enemy.tap()
    await expect(enemy).toHaveAccessibleName(/Белые, пешка/)
  } finally { await phone.close() }
})
test('the handheld guide illustrates all twelve forms, both pawn directions and the four castles', async ({ page }) => {
  await page.setViewportSize({width: 320,height: 650})
  await page.goto('/two-faced/')
  await page.getByRole('button', {name:'English'}).click()
  const rules = page.getByRole('button', {name:'Rules',exact:true})
  await rules.click()
  const guide = page.getByRole('dialog',{name:'Move guide'})
  const forms = [['Pawn',3,3],['Knight',8,14],['Bishop',17,8],['Rook',14,12],['Queen',27,24],['King',8,8]] as const
  for (const [role, lightCount, darkCount] of forms) {
    await guide.getByRole('button',{name:role,exact:true}).click()
    for (const [label,count] of [['Light square', lightCount],['Dark square', darkCount]] as const) {
      await guide.getByRole('button',{name:label}).click()
      await expect(guide.locator('[data-mark]')).toHaveCount(count)
      if (role === 'Queen' && label === 'Dark square') {
        await expect(guide.locator('[data-at=d6]')).toHaveAttribute('data-mark','both')
        await expect(guide.locator('[data-at=c2]')).toHaveAttribute('data-mark','both')
        await expect(guide.locator('[data-at=d7]')).not.toHaveAttribute('data-mark','both')
      }
    }
  }
  await guide.getByRole('button',{name:'Pawn',exact:true}).click()
  await guide.getByRole('button',{name:'Black',exact:true}).click()
  await expect(guide.locator('[data-at=d3]')).toHaveAttribute('data-mark','capture')
  await expect(guide.locator('[data-at=e3]')).toHaveAttribute('data-mark','quiet')
  await guide.locator('summary').filter({hasText:'Castling'}).click()
  await expect(guide.getByRole('cell',{name:'e8–c8'})).toBeVisible()
  await expect(guide.getByRole('table').getByRole('row')).toHaveCount(5)
  await guide.getByText('Pawn advances and promotion',{exact:true}).click()
  await expect(guide.getByText(/There is no en passant/)).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
  await guide.getByRole('button',{name:'Close',exact:true}).click()
  await expect(rules).toBeFocused()
})

test('closing the lesson goal over a pawn waits for a new pointer movement before inspecting it', async ({page}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/two-faced/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', {name:'2D',exact:true}).click()
  await page.getByRole('button', {name:'Обучение',exact:true}).click()
  await page.getByTestId('tutorial-start').click()
  const card = page.getByRole('region', {name:'Ходы фигуры'})
  const pawn = page.locator('[data-square=e3]')
  const box = (await pawn.boundingBox())!
  await page.getByRole('button', {name:'Назад',exact:true}).click()
  const goal = page.locator('dialog.chess-tutorial-intro')
  await expect(goal).toBeVisible()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('Escape')
  await expect(goal).toHaveCount(0)
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await expect(card).toHaveCount(0)
  await page.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2)
  await expect(card).toContainText('Пешка · e3')
  await page.locator('[data-square=e4]').hover()
  await expect(card).toContainText('Пешка · e4')
})

test('lesson prompts and the last move keep the real colours of e3 and e4', async ({page}) => {
  await page.goto('/two-faced/', { waitUntil:'domcontentloaded' })
  await page.getByRole('button', {name:'2D',exact:true}).click()
  await page.getByRole('button', {name:'Обучение',exact:true}).click()
  await page.getByTestId('tutorial-start').click()
  const at = (name:string) => page.locator('[data-square='+name+']')
  const colour = (name:string) => at(name).evaluate(n => getComputedStyle(n).backgroundColor)
  const dark = await colour('c3')
  const light = await colour('c4')
  expect(dark).not.toBe(light)
  const check = async () => {
    expect(await colour('e3')).toBe(dark)
    expect(await colour('e4')).toBe(light)
  }
  await expect(at('e3')).toHaveClass(/ct-accent/)
  await expect(at('e3')).toHaveAccessibleName(/тёмн/i)
  await check()
  await at('e3').click()
  await expect(at('e4')).toHaveClass(/ct-accent/)
  await expect(at('e4')).toHaveAccessibleName(/светл/i)
  await check()
  await page.setViewportSize({ width: 320, height: 568 })
  const badge = at('e4').locator('.ct-tag')
  await expect(badge).toBeVisible()
  expect(await badge.evaluate(node => {
    const rect = node.getBoundingClientRect()
    const cell = node.parentElement!.getBoundingClientRect()
    const frame = node.parentElement!.querySelector('.ct-capture')!
    return rect.width < cell.width * .4 && Number(getComputedStyle(node).zIndex) > (Number(getComputedStyle(frame).zIndex) || 0)
  })).toBe(true)
  await check()
  await at('e4').click()
  await expect(at('e4')).toHaveClass(/ct-marked/)
  await check()
  await page.getByRole('button', {name:'Назад',exact:true}).click()
  await expect(at('e3')).toHaveClass(/ct-selected/)
  await check()
})
