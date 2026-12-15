import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { OrthographicCamera, Vector3 } from 'three'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { screenshotPixels } from '@iva-games/chess-table/testing/screenshot-pixels'
import { name, square } from '@chess-2/engine-sdk/geometry'
import { choose } from '../src/engine'
import { actor, view } from '../src/rules'
import { titles } from '../src/themes'
import type { Action, Game, State } from '../src/types'

const all = ['market','seam','impostor'] as const
const btn = (p: Page, label: string) => p.getByRole('button',{name:label,exact:true})
const cell = (p: Page, at: string) => p.locator('[data-square='+at+']')
const move = (from: string, to: string, kind: 'move' | 'reveal' = 'move'): Action => ({ kind, from:square(from), to:square(to) })
const recruit = (at: string): Action => ({ kind:'recruit',origin:square(at) })
function saved(p: Page, game: Game): Promise<{state:State;revision:number}> {
  return p.evaluate(g => JSON.parse(localStorage.getItem('iva-table.'+g+'.match.v1')!),game)
}
async function input(p: Page, a: Action) {
  const localGame = await p.locator('main').getAttribute('data-page') === 'local' ? new URL(p.url()).pathname.split('/')[1] as Game : null
  const revision = localGame ? (await saved(p,localGame)).revision : -1
  const mustConfirm = a.kind === 'recruit' || a.kind === 'reveal'
  if (a.kind === 'recruit') await cell(p,name(a.origin)).click()
  else {
    await cell(p,name(a.from)).click()
    await expect(cell(p,name(a.to)).locator('i')).toBeVisible()
    await cell(p,name(a.to)).click()
    if (a.promotion) {
      const byKind = [0,5,4,3,2].indexOf(a.promotion)-1
      await p.locator('.ct-promotion button').nth(byKind).click()
    }
  }
  if (mustConfirm) await btn(p,'Подтвердить').click()
  else await expect(btn(p,'Подтвердить')).toHaveCount(0)
  if (localGame) await expect.poll(async()=> (await saved(p,localGame)).revision).toBeGreaterThan(revision)
}
async function uncover(p: Page) {
  if (new URL(p.url()).pathname.includes('/impostor/')) await btn(p,'Открыть доску').click()
}
const fools = [move('f2','f3'),move('e7','e5'),move('g2','g4'),move('d8','h4')]

async function playRematchMechanic(g: Game, w: Page, b: Page) {
  if (g === 'impostor') {
    await input(w, recruit('g8'))
    await expect(b.locator('.ct-panel h2')).toHaveText('Выберите агента')
    await input(b, recruit('b1'))
    await expect(cell(w,'g8').locator('img')).toHaveAttribute('src', /\/sculpted-v1\/b-knight\.webp(?:\?|$)/)
    await expect(cell(b,'g8').locator('img')).toHaveAttribute('src', /\/sculpted-v1\/b-knight-reverse\.webp(?:\?|$)/)
  }
  const lines = {
    market: [move('e2','e4'), move('d7','d5'), move('e4','d5'), move('d8','d5')],
    seam: [move('a2','a4'), move('d7','d5'), move('a1','a3'), move('g8','f6'), move('b2','b3'), move('b8','c6'), move('a3','h3')],
    impostor: [move('e2','e4'), move('a7','a6'), move('e4','e5'), move('b7','b6'), move('g8','f6','reveal')],
  }
  for (const [ply, action] of lines[g].entries()) {
    const white = ply % 2 === 0, page = white ? w : b
    await expect(page.locator('.ct-panel h2')).toHaveText(white ? 'Ход · Белые' : 'Ход · Чёрные')
    await input(page, action)
  }
  for (const page of [w, b]) {
    if (g === 'market') {
      await expect(page.locator('.match-quotes b').first()).toHaveText('3')
      await expect.poll(async () => (await page.locator('.match-score').allTextContents()).sort()).toEqual(['1 очк.', '2 очк.'])
    } else if (g === 'seam') {
      await expect(page.locator('.match-thread')).toContainText('a3 ↔ h3')
      await expect(cell(page,'h3')).toHaveAttribute('aria-label', /Белые, ладья/)
      await expect(cell(page,'b3')).toHaveAttribute('aria-label', /Белые, пешка/)
      const left = page === w ? 'a3' : 'h3', right = page === w ? 'h3' : 'a3'
      await expect(cell(page,left).locator('.ct-tag')).toHaveText('‹')
      await expect(cell(page,right).locator('.ct-tag')).toHaveText('›')
      await btn(page,'Развернуть доску').click()
      await expect(cell(page,left).locator('.ct-tag')).toHaveText('›')
      await expect(cell(page,right).locator('.ct-tag')).toHaveText('‹')
      await btn(page,'Развернуть доску').click()
    } else {
      await expect(page.locator('.ct-panel h2')).toHaveText('Шах · Чёрные')
      await expect(cell(page,'f6')).toHaveAttribute('aria-label', /Белые, конь/)
      const herald = cell(page,'f6').locator('img')
      const front = /\/sculpted-v1\/w-knight\.webp(?:\?|$)/, reverse = /\/sculpted-v1\/w-knight-reverse\.webp(?:\?|$)/
      await expect(herald).toHaveAttribute('src', page === w ? front : reverse)
      await btn(page,'Развернуть доску').click()
      await expect(herald).toHaveAttribute('src', page === w ? reverse : front)
      await expect.poll(() => herald.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(704)
      await btn(page,'Развернуть доску').click()
    }
  }
}

test('market · printed ranks follow the viewing side through a capture and a manual flip', async ({page}) => {
  await page.goto('/market/')
  await btn(page,'2D').click()
  await btn(page,'С другом').click()
  await btn(page,'На одном устройстве').click()
  async function photo(at: string, file: string) {
    const img = cell(page,at).locator('img')
    await expect.poll(() => img.evaluate(async (el: HTMLImageElement) => {
      await el.decode()
      return [new URL(el.currentSrc).pathname.split('/').pop(), el.naturalWidth]
    })).toEqual([file + '.webp',704])
  }
  await photo('b1','w-knight')
  await photo('b8','b-knight')
  await input(page,move('e2','e4'))
  await photo('b1','w-knight-reverse')
  await photo('b8','b-knight-reverse')
  await btn(page,'Развернуть доску').click()
  await photo('b8','b-knight')
  await input(page,move('d7','d5'))
  await cell(page,'e4').click()
  await expect(cell(page,'d5')).toHaveAccessibleName(/\+1/)
  await cell(page,'d5').click()
  await photo('d5','w-pawn')
  await expect(page.locator('.match-last')).toContainText('e4×d5 (+1)')
})

test('market · +5 remains legible on a turned 3D phone board and the same tap earns five', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 360, height: 640 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  })
  try {
    const page = await context.newPage()
    await page.goto('/market/', { waitUntil: 'domcontentloaded' })
    await btn(page,'2D').tap()
    await btn(page,'Обучение').tap()
    await page.getByTestId('tutorial-start').tap()
    await expect(page.locator('.ct-panel p[role="status"]')).toContainText('метку +5')
    await cell(page,'a4').tap()
    await expect(cell(page,'a6').locator('.ct-price')).toHaveText('+5')
    await btn(page,'Развернуть доску').tap()
    await btn(page,'3D').tap()
    const canvas = page.locator('.ct-canvas[data-ready=true] canvas')
    await expect(canvas).toBeVisible({timeout:60_000})
    const rect = await canvas.boundingBox()
    if (!rect) throw Error('Missing Market board')
    const camera = new OrthographicCamera()
    fitChessCamera(camera, rect.width, rect.height, 'front', { flipped:true })
    const pawn = new Vector3(-3.5, .053, -1.5).project(camera)
    const x = rect.x + (1+pawn.x)*rect.width/2
    const y = rect.y + (1-pawn.y)*rect.height/2
    const w = camera.zoom
    // Look for both light glyphs on the dark quote near the foot of the
    // pawn. Its green body and the gold brackets cannot pass on their own.
    await expect.poll(async () => {
      const {rows,channels} = screenshotPixels(await page.screenshot({ scale:'css' }))
      const glyphs = [0,0]
      let ink = 0
      for (let j = Math.round(y+w*.21); j <= y+w*.46; j++) {
        for (let i = Math.round(x-w*.27); i <= x+w*.27; i++) {
          const [red,green,blue] = rows[j].subarray(i*channels,i*channels+3)
          if (red<60 && green>red+14 && green<97 && blue<80) ink++
          if (red>180 && green>175 && blue>140) glyphs[Number(i>=x)]++
        }
      }
      return Math.min(...glyphs, ink/5)
    }).toBeGreaterThan(3)
    await page.touchscreen.tap(x,y)
    await expect(page.locator('.ct-panel p[role="status"]')).toContainText('7 + 5 = 12')
    await btn(page,'Назад').tap()
    await btn(page,'2D').tap()
    await expect(cell(page,'a6').locator('.ct-price')).toHaveText('+5')
  } finally { await context.close() }
})

test('a tutorial never carries a pending replacement into Back, Restart or a reload', async ({page}) => {
  await page.goto('/market/')
  await btn(page,'2D').click()
  await btn(page,'С другом').click()
  await btn(page,'На одном устройстве').click()
  await input(page,move('e2','e4'))
  const original = await saved(page,'market')
  await btn(page,'Меню').click()
  await btn(page,'Обучение').click()
  await page.getByTestId('tutorial-start').click()
  await input(page,move('a4','a6'))
  await btn(page,'Дальше').click()
  await input(page,move('f8','f2'))
  await btn(page,'Завершить урок').click()
  const trial = btn(page,'Сыграть из этой позиции')
  const ask = page.getByRole('heading',{name:'Заменить текущую партию?'})
  await trial.click()
  await expect(ask).toBeVisible()
  await btn(page,'Назад').click()
  await expect(trial).toBeVisible()
  expect(await saved(page,'market')).toEqual(original)
  await trial.click()
  await expect(ask).toBeVisible()
  await page.reload()
  await btn(page,'Продолжить обучение').click()
  await expect(trial).toBeVisible()
  await trial.click()
  await btn(page,'Начать обучение заново').click()
  await expect(ask).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'Почему пешка стоит пять?'})).toBeVisible()
  await btn(page,'Выйти из обучения').click()
  expect(await saved(page,'market')).toEqual(original)
})

test('market · an en passant target shows the pawn price and pays once on the board click', async ({page}) => {
  await page.goto('/market/')
  await btn(page,'2D').click(); await btn(page,'С другом').click(); await btn(page,'На одном устройстве').click()
  for (const action of [move('e2','e4'), move('a7','a6'), move('e4','e5'), move('d7','d5')]) await input(page,action)
  await cell(page,'e5').click()
  await expect(cell(page,'d6')).toHaveAccessibleName(/\+1/)
  await expect(cell(page,'d6').locator('img')).toHaveCount(0)
  await expect(cell(page,'d6').locator('.ct-capture')).toBeVisible()
  await expect(cell(page,'d6').locator('.ct-price')).toHaveText('+1')
  await cell(page,'d6').click()
  await expect.poll(async () => (await saved(page,'market')).state.history.length).toBe(5)
  await expect(btn(page,'Подтвердить')).toHaveCount(0)
  await expect(cell(page,'d6')).toHaveAccessibleName(/Белые, пешка/)
  await expect(cell(page,'d5').locator('img')).toHaveCount(0)
  await expect(page.locator('.match-last')).toContainText('e5×d6 (+1)')
  await expect(page.locator('.match-quotes b').first()).toHaveText('2')
})

for (const g of all) {
  test(g + ' · catalogue, mobile lesson, continuation and English', async ({ browser, baseURL }) => {
    const context=await browser.newContext({baseURL,viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true})
    const page=await context.newPage()
    await page.goto('/')
    await page.getByRole('article').filter({hasText:titles[g][0]}).getByRole('link',{name:'Играть'}).click()
    await expect(page.locator('.ct-brand')).toHaveText(titles[g][0])
    await btn(page,'2D').click()
    await btn(page,'English').click(); await expect(btn(page,'Tutorial')).toBeVisible()
    await btn(page,'Settings').click(); await btn(page,'Rules').click()
    await expect(page.getByRole('link',{name:'Full rulebook and studies'})).toHaveAttribute('href',new RegExp('THREE_CHESS_RULES_EN[.]md#'+g+'$'))
    await btn(page,'Back to menu').click()
    await btn(page,'Русский').click()
    await btn(page,'Обучение').click()
    await page.getByTestId('tutorial-start').click()
    const steps = g==='market' ? [move('a4','a6'),move('f8','f2')] : g==='seam' ?
      [move('e3','e4'),move('a4','h4'),move('e2','e3')] : [recruit('b8'),move('e3','g5','reveal'),move('c3','a2','reveal')]
    for (const [i,a] of steps.entries()) {
      if (i === 0 && a.kind === 'move') {
        await cell(page,name(a.from)).click()
        if (g === 'market') await expect(cell(page,name(a.to))).toHaveAccessibleName(/\+5/)
        if (g === 'seam') {
          await expect(page.locator('.match-sitter')).toContainText('e4 → a4 ↔ h4')
          await expect(cell(page,'a4')).toHaveClass(/ct-accent/)
          await expect(cell(page,'h4')).toHaveClass(/ct-accent/)
        }
        await cell(page,name(a.to)).tap()
        await expect(btn(page,'Подтвердить')).toHaveCount(0)
      } else await input(page,a)
      if (g === 'seam' && i === 0) await btn(page,'Показать ответ чёрных').click()
      await btn(page,i===steps.length-1 ? 'Завершить урок' : 'Дальше').click()
    }
    await expect(page.getByRole('heading',{name:'Урок завершён'})).toBeVisible()
    await btn(page,'Сыграть из этой позиции').click()
    await expect(page.locator('main')).toHaveAttribute('data-page','local')
    const game=await saved(page,g); expect(game.state.history).toHaveLength(1)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await context.close()
  })

  test(g + ' · full hotseat mate, saved position, replay and rematch', async ({page}) => {
    await page.goto('/'+g+'/')
    await btn(page,'2D').click(); await btn(page,'С другом').click(); await btn(page,'На одном устройстве').click()
    if(g==='impostor') {
      for(const at of ['b8','b1']) { await uncover(page); await input(page,recruit(at)) }
      await expect(page.locator('.match-cover')).toBeVisible()
      await expect(page.locator('.match-agent')).toHaveCount(0)
    }
    await uncover(page); await input(page,fools[0])
    await expect.poll(async()=> (await saved(page,g)).state.history.length).toBe(1)
    const stored=await saved(page,g)
    await page.reload(); await btn(page,'Продолжить').click()
    await uncover(page); expect((await saved(page,g)).state).toEqual(stored.state)
    await btn(page,'Меню').click()
    await btn(page,'Обучение').click()
    await page.getByTestId('tutorial-start').click()
    await btn(page,'Выйти из обучения').click()
    expect((await saved(page,g)).state).toEqual(stored.state)
    await btn(page,'Продолжить').click()
    for(const a of fools.slice(1)){await uncover(page);await input(page,a)}
    await expect(page.locator('.ct-panel h2')).toHaveText('Чёрные победили · Мат')
    await page.getByText('Действия партии',{exact:true}).click(); await btn(page,'Повтор партии').click()
    await page.locator('input[type=range]').fill('0'); await expect(cell(page,'d8')).toHaveAttribute('aria-label',/ферзь/)
    await btn(page,'К партии').click(); await btn(page,'Реванш').click()
    await expect.poll(async()=> (await saved(page,g)).state.history.length).toBe(0)
  })

  test(g + ' · search worker plays a complete game from the opening', async ({page}) => {
    test.setTimeout(300_000)
    await page.goto('/'+g+'/')
    await btn(page,'2D').click(); await btn(page,'Новая партия').click()
    const levels=page.getByLabel('Сложность'); await expect(levels.locator('option')).toHaveCount(10)
    await levels.selectOption('1'); await btn(page,'Начать партию').click()
    for(let i=0;i<230;i++) {
      const {state,revision}=await saved(page,g)
      if(state.result) break
      if(actor(state)==='white') {
        const {command}=choose(view(state,'white'),8,{nodeLimit:2400,now:()=>0,random:()=>0.43})
        expect(command).toBeTruthy(); await input(page,command!)
      }
      await expect.poll(async()=> (await saved(page,g)).revision).toBeGreaterThan(revision)
    }
    const {state}=await saved(page,g)
    expect(state.history.some(e=>e.side==='black')).toBe(true)
    expect(state.result).toBeTruthy()
    console.log(g, 'browser bot', JSON.stringify(state.result), state.history.length)
    await expect(btn(page,'Реванш')).toBeVisible()
  })

  test(g + ' · invitation, lost acknowledgement, two seats, mate and rematch', async ({browser,baseURL}) => {
    const host=await browser.newContext({baseURL,permissions:['clipboard-read','clipboard-write']})
    const guest=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true})
    const w=await host.newPage(), b=await guest.newPage()
    await w.goto('/'+g+'/')
    await btn(w,'2D').click(); await btn(w,'С другом').click(); await btn(w,'Создать комнату').click()
    await btn(w,'Скопировать ссылку').click()
    const link=await w.evaluate(()=>navigator.clipboard.readText())
    expect(link).toBe(await w.getByLabel('Пригласительная ссылка').inputValue())
    await b.goto(link); await btn(b,'2D').click()
    await expect(w.getByRole('heading',{name:g==='impostor'?'Выберите агента':'Ход · Белые'})).toBeVisible()
    const first = g==='impostor' ? recruit('b8') : fools[0]
    let lost=false
    await w.route('**/commands', async route=>{
      if(!lost){ lost=true; await route.fetch(); await route.abort() } else await route.continue()
    })
    await input(w,first)
    await expect.poll(()=>lost).toBe(true)
    await w.reload()
    await expect(w.locator('.ct-panel h2')).toHaveText(g==='impostor'?'Соперник выбирает агента':'Ход · Чёрные')
    if(g==='impostor'){
      await expect(b.locator('.ct-panel h2')).toHaveText('Выберите агента')
      await expect(b.locator('.match-agent')).toHaveCount(0)
      await input(b,recruit('b1')); await expect(w.locator('.ct-panel h2')).toHaveText('Ход · Белые')
      await input(w,fools[0])
    }
    for(const [i,a] of fools.slice(1).entries()) {
      const p=i%2===0?b:w
      await expect(p.locator('.ct-panel h2')).toHaveText(i%2===0?'Ход · Чёрные':'Ход · Белые')
      if(i===1){ await p.reload(); await expect(p.locator('.ct-panel h2')).toHaveText('Ход · Белые') }
      await input(p,a)
    }
    for(const p of [w,b]) await expect(p.locator('.ct-panel h2')).toHaveText('Чёрные победили · Мат')
    await btn(w,'Реванш').click(); await btn(b,'Реванш').click()
    for(const p of [w,b]) await expect(p.locator('.ct-panel h2')).toHaveText(g==='impostor' ? (p===w ? 'Выберите агента' : 'Соперник выбирает агента') : 'Ход · Белые')
    await playRematchMechanic(g, w, b)
    await host.close(); await guest.close()
  })
}
