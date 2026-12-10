import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

const game = '/two-faced/'
const cell = (page: Page, at: string) => page.locator('[data-square="' + at + '"]')
async function move(page: Page, notation: string) {
  await cell(page, notation.slice(0, 2)).click()
  const to = cell(page, notation.slice(2))
  await expect(to).toHaveAccessibleName(/цель|destination/)
  await to.click()
}

test('plays each lesson, returns to the saved board and finishes a local match', async ({ page }) => {
  await page.goto(game)
  await page.getByRole('button', {name:'2D', exact:true}).click()
  await page.getByRole('button', {name:'С другом'}).click()
  await page.getByRole('button', {name:'На одном устройстве'}).click()
  await move(page, 'c1b3')
  await page.getByRole('button', {name:'Меню'}).click()
  await page.getByRole('button', {name:'Обучение'}).click()

  await cell(page, 'a8').click()
  await expect(page.getByRole('status')).toContainText('Попробуйте')
  await cell(page, 'e3').click()
  await expect(cell(page, 'e4')).toHaveAccessibleName(/○, цель/)
  await page.getByRole('button', {name:'Отмена', exact:true}).click()
  await expect(cell(page, 'e4')).not.toHaveAccessibleName(/цель/)
  for (const [index, moves] of [
    ['e3e4', 'g8h8', 'e4d5'], ['b1c3', 'd7c7'], ['d1d4', 'b8c8', 'd4c6'],
  ].entries()) {
    for (const action of moves) await move(page, action)
    if (index < 2) await page.getByRole('button', {name:'Следующий этюд'}).click()
  }

  await page.getByRole('button', {name:'К своей партии'}).click()
  await expect(cell(page, 'b3')).toHaveAccessibleName(/Белые, слон/)
  await page.reload()
  await page.getByRole('button', {name:'Продолжить'}).click()
  await expect(cell(page, 'b3')).toHaveAccessibleName(/Белые, слон/)
  await page.getByRole('button', {name:'Развернуть доску'}).click()
  for (const action of ['f7f6','c2c3','f8e6','d2e3','c7b6','d1d6','e8h5','e1d2','h5e5','d2c2','e5e3']) {
    await move(page,action)
  }
  await expect(page.getByRole('heading', {name:'Чёрные победили'})).toBeVisible()
  await expect(page.getByText('Мат.', {exact:true})).toBeVisible()
  await page.getByText('История · 12').click()
  await expect(page.locator('.tf-history li')).toHaveCount(12)
  await page.getByRole('button', {name:'Реванш'}).click()
  await expect(cell(page, 'd8')).toHaveAccessibleName(/Чёрные, король/)
  await expect(page.locator('.tf-history')).toHaveCount(0)
})

test('starts a Worker game, previews a change of form and resumes its result', async ({page}) => {
  await page.goto(game)
  await page.getByRole('button', {name:'2D', exact:true}).click()
  await page.getByRole('button', {name:'English'}).click()
  await page.getByRole('button', {name:'New game'}).click()
  await page.getByRole('combobox', {name:'Engine · level'}).selectOption('1')
  await page.getByRole('button', {name:'Start game'}).click()
  await cell(page, 'b1').click()
  await page.getByRole('button', {name:'Preview next attack'}).click()
  await cell(page, 'c3').click()
  await expect(page.getByText(/Highlighted squares show the piece/)).toBeVisible()
  await expect(cell(page,'b1')).toHaveAccessibleName(/White knight/)
  await page.getByRole('button',{name:'Play c3'}).click()
  await expect(page.getByText('History · 2')).toBeVisible()
  await page.getByText('Match actions').click()
  await page.getByRole('button',{name:'Resign'}).click()
  await page.getByRole('button',{name:'Resign',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Black win'})).toBeVisible()
  await page.reload()
  await page.getByRole('button',{name:'Last game'}).click()
  await expect(page.getByRole('heading',{name:'Black win'})).toBeVisible()
  await page.getByRole('button',{name:'Rematch'}).click()
  await expect(page.getByRole('heading',{name:'Your move'})).toBeVisible()
})

test('plays by keyboard, cancels replacement and records a two-player draw', async ({page}) => {
  await page.goto(game)
  await page.getByRole('button',{name:'2D',exact:true}).click()
  await page.getByRole('button',{name:'С другом'}).click()
  await page.getByRole('button',{name:'На одном устройстве'}).click()
  await page.getByRole('group',{name:'Шахматная доска'}).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(cell(page,'c3')).toHaveAccessibleName(/◆, цель/)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(cell(page,'c3')).toHaveAccessibleName(/Белые, конь/)
  await page.getByRole('button',{name:'Меню'}).click()
  await page.getByRole('button',{name:'Новая партия'}).click()
  await page.getByRole('button',{name:'Начать партию'}).click()
  await expect(page.getByRole('heading',{name:'Заменить текущую партию?'})).toBeVisible()
  await page.getByRole('button',{name:'Отмена'}).click()
  await page.getByRole('button',{name:'Назад'}).click()
  await page.getByRole('button',{name:'Продолжить'}).click()
  await page.getByText('Действия партии').click()
  await page.getByRole('button',{name:'Предложить ничью'}).click()
  await page.getByRole('button',{name:'Принять ничью'}).click()
  await expect(page.getByRole('heading',{name:'Ничья'})).toBeVisible()
  await expect(page.getByText('Ничья по соглашению.')).toBeVisible()
})
