import { expect,test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { Bishop, King, Knight, Pawn, Rook } from '@chess-2/engine-sdk/geometry'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { screenshotPixels } from '@iva-games/chess-table/testing/screenshot-pixels'
import { OrthographicCamera, Vector3 } from 'three'
import { create, positionFrom } from '../src/core/rules'

const button = (page:Page,name:string) => page.getByRole('button',{name,exact:true})
const cell = (page:Page,at:string) => page.locator('[data-square="' + at + '"]')
async function aim(page:Page,move:string) {
  await cell(page,move.slice(0,2)).click()
  const dest = cell(page,move.slice(2))
  await expect(dest).toHaveAccessibleName(/цель|destination/)
  await dest.click()
}
test('six linked-piece exercises keep the local game and its actual draw',async ({page}) => {
  await page.goto('/doubles/')
  await button(page,'2D').click()
  await button(page,'С другом').click()
  await button(page,'На одном устройстве').click()
  await expect(page.locator('.db-pairs li')).toHaveCount(6)
  const deal = await page.locator('.db-pairs li').allTextContents()
  await page.locator('.db-pairs button').first().click()
  await expect(page.locator('.ct-grid svg path')).toHaveCount(2)
  await button(page,'К доске').click()
  await aim(page,'f2f3')
  await button(page,'Меню').click()
  await button(page,'Обучение').click()
  await page.getByTestId('tutorial-start').click()
  const viewport = page.viewportSize()!
  await page.setViewportSize({width:568, height:320})
  await cell(page,'c6').click()
  await expect(page.getByRole('status')).toContainText('За пешку вы отдадите ферзя')
  await expect(button(page,'Отмена')).toBeInViewport({ratio:1})
  await expect(page.locator('.db-loss')).toHaveText([/Пешка a4/,/Ферзь h5/])
  await expect(page.locator('.ct-grid svg path')).toHaveCount(2)
  await expect(cell(page,'h5')).toHaveAccessibleName(/Чёрные, ферзь/)
  await button(page,'Отмена').click()
  await expect(cell(page,'h5')).toHaveAccessibleName(/Чёрные, ферзь/)
  await aim(page,'c6a4')
  await expect(cell(page,'h5')).toHaveAccessibleName(/пусто/)
  await button(page,'Следующий этюд').click()
  await cell(page,'c3').click()
  await expect(page.locator('.db-loss')).toHaveText([/Конь d5/,/Слон e3/])
  await cell(page,'d5').click()
  await expect(cell(page,'e8')).toHaveClass(/ct-danger/)
  await button(page,'Следующий этюд').click()
  await cell(page,'c3').click()
  await expect(button(page,'Оставить заслон')).toHaveCount(0)
  await cell(page,'d5').click()
  await expect(page.locator('.db-preview').getByRole('status')).toContainText('Ладья e8 будет атаковать вашего короля на e1')
  await expect(button(page,'Подтвердить взятие')).toHaveCount(0)
  await expect(button(page,'Оставить заслон')).toBeInViewport({ratio:1})
  await expect(button(page,'Отмена')).toBeInViewport({ratio:1})
  await button(page,'Оставить заслон').click()
  await expect(cell(page,'e2')).toHaveAccessibleName(/Белые, ладья/)
  await button(page,'Следующий этюд').click()
  await aim(page,'b7a8')
  await expect(page.locator('.ct-promotion')).toHaveCount(0)
  await expect(cell(page,'a8')).toHaveAccessibleName(/пусто/)
  await button(page,'Следующий этюд').click()
  await cell(page,'e5').click()
  await expect(page.locator('.db-loss')).toHaveText([/Пешка d5/,/Ладья a1/])
  await cell(page,'d6').click()
  await expect(cell(page,'d6')).toHaveAccessibleName(/Белые, пешка/)
  await expect(cell(page,'a1')).toHaveAccessibleName(/пусто/)
  await button(page,'Следующий этюд').click()
  await aim(page,'a7a8')
  await expect(button(page,'Отмена')).toBeInViewport({ratio:1})
  await page.setViewportSize(viewport)
  await button(page,'Конь').click()
  await expect(page.getByRole('status')).toContainText('Связь с пешкой h7 сохранилась, но шаха нет')
  await button(page,'Назад').click()
  await button(page,'Ладья').click()
  await expect(cell(page,'h8')).toHaveClass(/ct-danger/)
  await button(page,'Назад').click()
  await button(page,'Ферзь').click()
  await expect(cell(page,'a8')).toHaveAccessibleName('a8, Белые, ферзь, Пара 1')
  await expect(cell(page,'h7')).toHaveAccessibleName('h7, Чёрные, пешка, Пара 1')
  await button(page,'К своей партии').click()
  await expect(cell(page,'f3')).toHaveAccessibleName(/Белые, пешка/)
  await page.getByText('Живые пары · 6').click()
  await button(page,'Начальный жребий').click()
  expect(await page.locator('.db-pairs li').allTextContents()).toEqual(deal)
  await button(page,'К доске').click()
  await page.reload()
  await button(page,'Продолжить').click()
  await expect(cell(page,'f3')).toHaveAccessibleName(/Белые, пешка/)
  for (const move of ['e7e5','g2g4','d8h4']) await aim(page,move)
  await expect(page.getByRole('heading',{name:'Чёрные победили'})).toBeVisible()
  await expect(page.getByText('Мат.',{exact:true})).toBeVisible()
  await button(page,'Реванш').click()
  await expect(page.locator('.db-pairs li')).toHaveCount(6)
  await expect(cell(page,'f2')).toHaveAccessibleName(/Белые, пешка/)
})

test('inspect either capture before playing directly on the board', async ({page}) => {
  const state = create(positionFrom({
    g1:King, d4:Rook, a2:Pawn, b2:Pawn, h8:-King, d6:-Bishop, f4:-Knight,
  }, 'white', 0, [['a2','d6'],['b2','f4']]))
  await page.goto('/doubles/')
  await page.evaluate(state => localStorage.setItem('iva-table.doubles.local.v1', JSON.stringify({
    id:'two-targets', revision:0, mode:'hotseat', side:'white', level:1, dealSeen:true, state,
  })), state)
  await page.reload()
  await button(page,'2D').click()
  await button(page,'Продолжить').click()
  await cell(page,'d4').click()
  const costs = page.getByRole('group',{name:'Посмотреть цену взятия'})
  await expect(costs.getByRole('button',{name:/d6.*a2/})).toBeVisible()
  await costs.getByRole('button',{name:/f4.*b2/}).click()
  await expect(page.locator('.db-loss')).toHaveText([/Конь f4/,/Пешка b2/])
  await expect(cell(page,'f4')).toHaveAccessibleName(/Чёрные, конь/)
  await cell(page,'d6').click()
  await expect(cell(page,'d6')).toHaveAccessibleName(/Белые, ладья/)
  await expect(cell(page,'a2')).toHaveAccessibleName(/пусто/)
  await expect(cell(page,'b2')).toHaveAccessibleName(/Белые, пешка/)
  await expect(cell(page,'f4')).toHaveAccessibleName(/Чёрные, конь/)
})

test('the turned 3D board shows the same pair on the capture target and its partner', async ({ browser, baseURL }) => {
  const ctx=await browser.newContext({
    baseURL,viewport:{ width:360,height:640 },deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce',
  })
  try {
    const page=await ctx.newPage()
    await page.goto('/doubles/', { waitUntil:'domcontentloaded' })
    await button(page,'2D').tap()
    await button(page,'Обучение').tap()
    await page.getByTestId('tutorial-start').tap()
    await cell(page,'c6').tap()
    await button(page,'Развернуть доску').tap()
    for (const at of ['a4','h5']) {
      const badge=cell(page,at).locator('.ct-tag')
      await expect(cell(page,at)).toHaveAccessibleName(/Пара 1/)
      await expect(badge).toHaveText('1')
      expect(await badge.evaluate(node=>parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThan(10)
    }
    await button(page,'3D').tap()
    const canvas=page.locator('.ct-canvas[data-ready=true] canvas')
    await expect(canvas).toBeVisible({timeout:60_000})
    const rect=await canvas.boundingBox()
    if (!rect) throw Error('Missing Doubles board')
    const camera=new OrthographicCamera()
    fitChessCamera(camera,rect.width,rect.height,'front',{flipped:true})
    const point=(x:number,z:number)=>{
      const p=new Vector3(x,.038,z).project(camera)
      return [rect.x+(1+p.x)*rect.width/2,rect.y+(1-p.y)*rect.height/2]
    }
    // Read the digit and its dark backing inside the lower right of each
    // cell. The gold target corners used to cover the number on a4.
    await expect.poll(async ()=>{
      const {rows,channels}=screenshotPixels(await page.screenshot({scale:'css'}))
      const results=[]
      for (const [x,z] of [[-3.5,.5],[3.5,-.5]]) {
        const [cx,cy]=point(x-.23,z-.19)
        let ink=0,glyph=0
        for (let j=Math.round(cy)-4;j<=cy+4;j++) for(let i=Math.round(cx)-4;i<=cx+4;i++) {
          const [red,green,blue]=rows[j].subarray(i*channels,i*channels+3)
          if (red<60 && green>red+20 && green<110 && blue<105) ink++
          if (red>180 && green>170 && blue>140) glyph++
        }
        results.push(Math.min(ink/10,glyph))
      }
      return Math.min(...results)
    }).toBeGreaterThan(2)
    const [x,y]=point(-3.5,.5)
    await page.touchscreen.tap(x,y)
    await button(page,'2D').tap()
    for (const at of ['a4','h5']) await expect(cell(page,at).locator('.ct-tag')).toHaveCount(0)
    await expect(cell(page,'h5')).toHaveAccessibleName(/пусто/)
    await button(page,'Назад').tap()
    for (const at of ['a4','h5']) await expect(cell(page,at).locator('.ct-tag')).toHaveText('1')
  } finally { await ctx.close() }
})
