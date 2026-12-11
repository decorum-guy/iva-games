import { devices, expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const game = '/fms/'
const cell = (page: Page, at: string) => page.locator('.ct-cell[data-square="' + at + '"]')
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const ply = (page: Page, number: number) => expect(page.getByTestId('match-status')).toHaveAttribute('data-ply', String(number))
async function move(page: Page, from: string, to: string, touch = false) {
  if (touch) {
    await cell(page, from).tap()
    await cell(page, to).tap()
  } else {
    await cell(page, from).click()
    await cell(page, to).click()
  }
}
async function flat(page: Page) {
  await btn(page, '2D').click()
  await expect(page.locator('.ct-canvas canvas')).toHaveCount(0)
}
async function hotseat(page: Page) {
  await btn(page, 'С другом').click()
  await btn(page, 'На одном устройстве').click()
}

const course = ['e4e5','e5f5','g6e5','e5f5','e4f5','c4c5','b4c5']
async function exercise(page: Page, index: number, en: boolean, touch: boolean) {
  const turn = course[index]
  await move(page,turn.slice(0,2),turn.slice(2),touch)
  const click = (ru:string, english:string) => {
    const button = btn(page, en ? english : ru)
    return touch ? button.tap() : button.click()
  }
  if ([0,1,5].includes(index)) await click('Показать ответ чёрных','Show Black’s reply')
  if (index === 1) await expect(page.getByTestId('score-white')).toHaveText('1 / 2')
  if (index === 3) await expect(cell(page,'e5')).toHaveAccessibleName(/Конь|Knight/)
  if (index === 6) {
    await expect(page.getByTestId('score-white')).toHaveText('2 / 2')
    await click('Завершить обучение','Finish tutorial')
  } else await click('Следующее упражнение','Next exercise')
}
test('opens the actual catalogue card, resumes a lesson and leaves the saved match intact',async ({page})=>{
  await page.goto('/')
  const title = page.getByRole('heading', {name:'ФМС',exact:true})
  await page.getByRole('article').filter({has:title}).getByRole('link',{name:'Играть'}).click()
  await expect(page).toHaveURL(/\/fms\/$/)
  await flat(page)
  await hotseat(page)
  await move(page,'e2','e4')
  await ply(page,1)
  const saved = () => page.evaluate(() => localStorage.getItem('iva-table.fms.local'))
  const initial = await saved()
  expect(initial).toBeTruthy()
  await btn(page,'Меню').click()
  await btn(page,'Обучение').click()
  const intro=page.getByRole('dialog')
  await expect(intro).toContainText('устройте двух разных пешек')
  await intro.getByRole('button',{name:'Назад'}).click()
  await expect(btn(page,'Обучение')).toBeFocused()
  await btn(page,'Правила').click()
  await btn(page,'Обучение').click()
  await btn(page,'К первому упражнению').click()
  await cell(page,'a1').click()
  await expect(page.getByRole('status')).toContainText('открытая диагональ')
  await move(page,'e4','e5')
  await btn(page,'Выйти из обучения').click()
  await btn(page,'Продолжить').click()
  await ply(page,1)
  await btn(page,'Меню').click()
  await page.reload()
  await btn(page,'Продолжить обучение').click()
  await btn(page,'Показать ответ чёрных').click()
  await btn(page,'Следующее упражнение').click()
  for (let i=1;i<course.length;i++) await exercise(page,i,false,false)
  expect(await saved()).toEqual(initial)
  await btn(page,'Продолжить').click()
  await ply(page,1)
  await move(page,'e7','e5')
  await ply(page,2)
})
test('plays the English course with a flipped board on a short touch screen',async ({browser,baseURL})=>{
  const context = await browser.newContext({...devices['iPhone SE'],baseURL,viewport:{width:375,height:590}})
  try {
    const page=await context.newPage()
    await page.goto(game)
    await btn(page,'English').tap()
    await flat(page)
    await btn(page,'Tutorial').tap()
    await expect(page.getByRole('dialog')).toContainText('quarterly bonus')
    await page.getByRole('dialog').getByRole('button',{name:'Back',exact:true}).tap()
    await expect(btn(page,'Tutorial')).toBeFocused()
    await btn(page,'Tutorial').tap()
    await btn(page,'Start the first exercise').tap()
    await btn(page,'Flip board').tap()
    for (let i=0;i<course.length;i++) await exercise(page,i,true,true)
    await expect(btn(page,'Tutorial')).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally { await context.close() }
})
test('completes both hiring lines from move one and resets the quota', async ({page})=>{
  await page.goto(game)
  await flat(page)
  await hotseat(page)
  const white=['d2d3','c1e3','f2f4','f4f5','g2g3','f1g2','g1h3','e1g1','b1a3','a1c1','c2c4','c4c5']
  for (const [i,turn] of white.entries()) {
    await move(page,turn.slice(0,2),turn.slice(2))
    await ply(page,2*i+1)
    if (i===7 || i===11) await expect(page.getByTestId('match-status')).toContainText('заявление подано')
    await move(page,i%2 ? 'c6' : 'b8', i%2 ? 'b8' : 'c6')
    await ply(page,2*i+2)
  }
  await expect(page.getByTestId('score-white')).toHaveText('2 / 2')
  await expect(page.getByTestId('match-status')).toContainText('Квартальная премия')
  await btn(page,'Реванш').click()
  await ply(page,0)
  await expect(page.getByTestId('score-white')).toHaveText('0 / 2')
})
test('both armies can promote using the four office portraits',async ({page})=>{
  await page.goto(game)
  await flat(page)
  await hotseat(page)
  for(const t of ['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2','b7a8','g2h1']){
    await move(page,t.slice(0,2),t.slice(2))
    if (t[3]==='8' || t[3]==='1') {
      await expect(page.locator('.fms-promotion img')).toHaveCount(4)
      await expect(page.locator('.fms-promotion img').first()).toHaveAttribute('src',new RegExp('sculpted-v1/'+(t[3]==='8'?'w':'b')+'-queen'))
      await btn(page,'Ферзь').click()
    }
  }
  await ply(page,10)
})
test('starts a normal engine game and makes a reply in the background worker', async ({ page }) => {
  await page.goto(game)
  await flat(page)
  await btn(page, 'Новая партия').click()
  await btn(page, 'Начать партию').click()
  await move(page, 'e2', 'e4')
  await ply(page, 2)
  await btn(page, 'Меню').click()
  await page.reload()
  await btn(page, 'Продолжить').click()
  await ply(page, 2)
  await expect(cell(page, 'e4')).toHaveAccessibleName(/Белые · Пешка/)
})

for (const [profile,label] of [['standard','Квартальный план'],['sponsor','Поручительство']] as const) {
  test('keeps the ' + profile + ' profile across a copied invitation, reconnect and rematch', async ({ browser, baseURL }) => {
    const hostContext = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] })
    const guestContext = await browser.newContext({ baseURL })
    const host = await hostContext.newPage()
    const guest = await guestContext.newPage()
    try {
      await host.goto(game)
      await flat(host)
      await btn(host, 'С другом').click()
      await host.getByText('Правила партии · Квартальный план', { exact: true }).click()
      await host.getByRole('combobox', { name: 'Режим', exact: true }).selectOption(profile, { timeout: 5000 })
      await btn(host, 'Создать комнату').click()
      await btn(host, 'Скопировать ссылку').click()
      const link = await host.evaluate(() => navigator.clipboard.readText())
      await guest.goto(link)
      await flat(guest)
      await ply(host, 0)
      await ply(guest, 0)
      for (const page of [host, guest]) {
        await expect(page.getByTestId('match-status')).toContainText(label)
        await expect(cell(page,'d8')).toHaveAccessibleName(/Ферзь/)
      }
      await move(host, 'e2', 'e4')
      await ply(guest, 1)
      await move(guest, 'e7', 'e5')
      await ply(host, 2)
      await guestContext.setOffline(true)
      await expect(guest.getByRole('alert')).toContainText('Связь прервалась')
      await move(host, 'd2', 'd4')
      await ply(host, 3)
      await guestContext.setOffline(false)
      await ply(guest, 3)
      await guest.reload()
      await ply(guest, 3)
      await expect(guest.getByTestId('match-status')).toContainText(label)
      await guest.getByText('Правила', { exact: true }).click()
      await btn(guest, 'Обучение').click()
      await btn(guest, 'К первому упражнению').click()
      await move(guest, 'e4', 'e5')
      await btn(guest, 'English').click()
      await btn(guest, 'Leave tutorial').click()
      await btn(guest, 'Continue').click()
      await ply(guest, 3)
      await expect(cell(guest,'d4')).toHaveAccessibleName(/White · Pawn/)
      await btn(guest, 'Русский').click()
      await expect(guest.getByTestId('match-status')).toContainText(label)
      await move(guest, 'e5', 'd4')
      await ply(host, 4)
      await guest.getByText('Действия партии', { exact: true }).click()
      await btn(guest, 'Сдаться').click()
      await btn(guest, 'Подтвердить сдачу').click()
      await expect(host.getByRole('heading', { name: 'Белые выиграли' })).toBeVisible()
      await btn(host, 'Реванш').click()
      await btn(guest, 'Реванш').click()
      await ply(host, 0)
      await ply(guest, 0)
      await expect(host.getByTestId('match-status')).toContainText(label)
    } finally { await Promise.all([hostContext.close(), guestContext.close()]) }
  })
}
test('keeps the active game and keyboard moves when WebGL is lost', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({width: 900, height: 640})
  await page.goto(game)
  await hotseat(page)
  const canvas = page.locator('.ct-canvas canvas')
  await expect(canvas).toBeVisible()
  await expect(page.locator('.ct-canvas')).toHaveAttribute('data-sculptures', '12')
  const board = page.getByRole('group', { name: 'Шахматная доска' })
  await board.focus()
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter']) {
    await page.keyboard.press(key)
  }
  await ply(page, 1)
  await canvas.evaluate(node => {
    const gl = (node as HTMLCanvasElement).getContext('webgl2')
    const loss = gl?.getExtension('WEBGL_lose_context')
    if (!loss) throw Error('Cannot exercise actual WebGL context loss')
    loss.loseContext()
  })
  await expect(btn(page, '2D')).toHaveAttribute('aria-pressed', 'true')
  await expect(canvas).toHaveCount(0)
  await expect(cell(page, 'e4')).toHaveAccessibleName(/Белые · Пешка/)
  await expect.poll(() => page.locator('.ct-cell img').evaluateAll(nodes =>
    nodes.every(node => node instanceof HTMLImageElement && node.naturalWidth === 640 &&
      node.naturalHeight === 640 && node.currentSrc.includes('/sculpted-v1/')) && nodes.length)).toBe(32)
  await move(page, 'e7', 'e5')
  await ply(page, 2)
})
