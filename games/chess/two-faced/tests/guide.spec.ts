import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { Bishop, King, Knight, Pawn, Queen, Rook } from '@chess-2/engine-sdk/geometry'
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
  await expect(guide.getByRole('cell',{name:'d8–b8'})).toBeVisible()
  await expect(guide.getByRole('table').getByRole('row')).toHaveCount(5)
  await guide.getByText('Pawn advances and promotion',{exact:true}).click()
  await expect(guide.getByText(/There is no en passant/)).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
  await guide.getByRole('button',{name:'Close',exact:true}).click()
  await expect(rules).toBeFocused()
})
