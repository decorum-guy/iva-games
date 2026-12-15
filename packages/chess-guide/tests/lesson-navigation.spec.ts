import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { lessonKey } from '../src/lesson-history'
import { tutorialOpenings, type TutorialGame } from '../src/tutorial-openings'

const catalogue = JSON.parse(readFileSync(new URL('../../game-registry/games.json', import.meta.url), 'utf8')) as {
  games: { gameId: string; chess?: { route: string } }[]
}

for (const game of ['signal', 'chimera', 'overdrive'] as const) {
  test(game + ' keeps the lesson playable after losing WebGL with an action selected', async ({page, isMobile}) => {
    const route = catalogue.games.find(g => g.gameId === game)!.chess!.route
    await page.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), preferences(game, isMobile ? 'ru' : 'en'))
    await page.goto(route, { waitUntil: 'domcontentloaded' })
    await page.locator('.chess-tutorial-trigger:visible').click()
    await page.getByTestId('tutorial-start').click()
    await expect(page.locator('.chess-lesson-nav')).toBeVisible()
    if (game === 'chimera') {
      await page.locator('[data-square=d1]').click()
      await page.getByRole('button', { name: isMobile ? 'Соединить' : 'Fuse', exact: true }).click()
    }
    if (game === 'overdrive') await page.locator('.od-quick-guide .od-power-switch button').nth(1).click()
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const before = await position(page, game)
    const activate = page.getByRole('button', { name: /3D$/ })
    await activate.click()
    const canvas = page.locator(volumeBoards[game])
    await expect(canvas).toBeVisible({timeout:60_000})
    // QuickTutorial stores the explicit 3D preference on this very frame.
    if (game === 'overdrive') before.course = (await position(page, game)).course
    const external = await outsideLesson(page, game)
    await canvas.evaluate(surface => {
      const ext = (surface as HTMLCanvasElement).getContext('webgl2')?.getExtension('WEBGL_lose_context')
      if (!ext) throw new Error('Cannot simulate WebGL loss')
      ext.loseContext()
    })
    await expect(activate).toBeVisible()
    await expect(canvas).toHaveCount(0)
    expect(await position(page, game)).toEqual(before)
    expect(await outsideLesson(page, game)).toEqual(external)
    const square = {chimera:'d3', signal:'b1', overdrive:'c6'}[game]
    const target = page.locator('[data-square=' + square + ']')
    if (isMobile) await target.tap()
    else await target.click()
    expect((await position(page, game)).course).toHaveLength(before.course.length + 1)
    await page.getByRole('button', { name: isMobile ? 'Назад' : 'Back', exact: true }).click()
    expect(await position(page, game)).toEqual(before)
    await activate.click()
    await expect(canvas).toBeVisible({timeout:60_000})
    expect((await position(page, game)).course).toEqual(before.course)
    expect(errors).toEqual([])
  })
}

function preferences(game: TutorialGame, lang: 'ru' | 'en', view: '2d' | '3d' = '2d'): [string, object] {
  switch (game) {
    case 'remorse': return ['remorse-settings-v1', { board:view, locale:lang, sound:false }]
    case 'overdrive': return ['overdrive-settings-v1', { version:1, settings:{ lang, mute:true, volume:0, view, reduced:true } }]
    case 'colossus': return ['colossus.settings.v1', { lang, view, sound:false, reduced:true, theme:'ivory' }]
    case 'wildcard': return ['iva.wildcard.preferences.v1', { lang, view, volume:0, level:1 }]
    case 'chorus': return ['iva.chorus.preferences.v1', { language:lang, view, sound:false }]
    case 'echo': return ['echo.prefs', { language:lang, three:false, sound:false }]
    case 'signal': return ['signal:settings:1', { lang, view, sound:false, mode:'local', color:'white', level:4, flipped:false }]
    case 'chimera': return ['chimera.settings.v1', { lang, view, volume:0, level:4, color:'white', reduced:true }]
    default: return ['iva-table.' + game + '.settings', { ru:lang === 'ru', sound:false, three:false, lowAngle:false, level:4, side:'white' }]
  }
}

// Include the whole ordinary match and its settings. REMORSE stores learning
// and matches in separate object stores in the same IndexedDB database.
async function outsideLesson(page: Page, game: TutorialGame) {
  return page.evaluate(async key => {
    const data: Record<string, unknown> = {}
    for (const k of Object.keys(localStorage)) {
      if (k !== key && k !== 'remorse-view-v1') data[k] = localStorage.getItem(k)
    }
    const request = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue
      const db = await request(indexedDB.open(name))
      try {
        for (const store of db.objectStoreNames) {
          if (store !== 'learning') data[name + '/' + store] = await request(db.transaction(store).objectStore(store).getAll())
        }
      } finally { db.close() }
    }
    return data
  }, lessonKey(game))
}

// A tap in the middle still works when a toolbar covers the corner of h1.
// Check the entire face of all 64 flat cells, including after a selection.
async function expectClearBoard(page: Page) {
  const result = await page.evaluate(() => {
    const visible = (el: HTMLElement) => el.offsetWidth > 0 && el.offsetHeight > 0 &&
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    const controls = [...document.querySelectorAll<HTMLElement>('button, select, a[href]')]
      .filter(el => !el.closest('[data-square]') && visible(el))
      .map(el => ({ name: el.getAttribute('aria-label') || el.innerText, box: el.getBoundingClientRect() }))
    const cells = [...document.querySelectorAll<HTMLElement>('[data-square]')].filter(visible)
    const covered: string[] = []
    for (const cell of cells) {
      const area = cell.getBoundingClientRect()
      if (area.left < -1 || area.top < -1 || area.right > innerWidth + 1 || area.bottom > innerHeight + 1) {
        covered.push(cell.dataset.square + ' outside viewport')
      }
      for (const { name, box } of controls) {
        const width = Math.min(box.right, area.right) - Math.max(box.left, area.left)
        const height = Math.min(box.bottom, area.bottom) - Math.max(box.top, area.top)
        if (width > 0.75 && height > 0.75) covered.push(cell.dataset.square + ' under ' + name)
      }
    }
    return { squares: new Set(cells.map(cell => cell.dataset.square)).size, covered }
  })
  expect(result).toEqual({ squares: 64, covered: [] })
}

// On a short phone the first rank used to cover the tops of the file
// letters. Check the text, not just the boxes of the tappable cells.
async function expectLandscapeLabels(page: Page) {
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 568, height: 320 })
  try {
    const frame = page.locator('.ct-flat:visible')
    await page.evaluate(async () => { await document.fonts.ready })
    const flip = page.getByRole('button', { name: 'Развернуть доску', exact: true })
    for (const turned of [false, true]) {
      await expect(frame.locator('.ct-files')).toHaveText(turned ? 'hgfedcba' : 'abcdefgh')
      await expect(frame.locator('.ct-ranks')).toHaveText(turned ? '12345678' : '87654321')
      await expectClearBoard(page)
      const obscured = await frame.evaluate(board => {
        const area = board.querySelector('.ct-grid')!.getBoundingClientRect()
        const cells = [...board.querySelectorAll<HTMLElement>('.ct-grid [data-square]')]
        const errors: string[] = []
        for (const label of board.querySelectorAll('.ct-files span, .ct-ranks span')) {
          const letter = label.textContent!
          const file = !!label.closest('.ct-files')
          const range = document.createRange()
          range.selectNodeContents(label)
          const box = range.getBoundingClientRect()
          const target = cells.find(el => el.dataset.square![file ? 0 : 1] === letter)!
          const square = target.getBoundingClientRect()
          const offset = file ? box.x + box.width / 2 - (square.x + square.width / 2)
            : box.y + box.height / 2 - (square.y + square.height / 2)
          const gap = file ? box.top - area.bottom : area.left - box.right
          if (gap < -.5 || Math.abs(offset) > 1 || parseFloat(getComputedStyle(label).fontSize) < 10) {
            errors.push(letter + ' gap ' + gap + ', offset ' + offset)
          }
        }
        return errors
      })
      expect(obscured).toEqual([])
      await flip.tap()
    }
    await expect(frame.locator('.ct-files')).toHaveText('abcdefgh')
  } finally {
    await page.setViewportSize(size)
  }
}

function position(page: Page, game: TutorialGame) {
  return page.evaluate(key => {
    const cells = [...document.querySelectorAll<HTMLElement>('[data-square]')].filter(cell => cell.offsetWidth)
    return {
      course: key ? JSON.parse(localStorage.getItem(key) ?? 'null')
        : { ...document.querySelector<HTMLElement>('[data-testid=tutorial]')?.dataset },
      board: cells.map(n => [n.dataset.square, n.getAttribute('aria-label'), n.getAttribute('aria-selected'),
        n.className.replace(/ mark-focus\b/g, '')]),
      links: [...document.querySelectorAll('.ct-links line')].map(line => line.outerHTML),
    }
  }, game === 'remorse' ? null : lessonKey(game))
}

for (const game of Object.keys(tutorialOpenings) as TutorialGame[]) {
  test(game + ' resumes a decision and restores its exact predecessor without changing a saved game', async ({page, isMobile}) => {
    const ru = isMobile
    const t = (r: string, e: string) => ru ? r : e
    const button = (text: string) => page.getByRole('button', { name:text, exact:true })
    const square = (at: string) => page.locator('[data-square="' + at + '"]:visible').first()
    const hit = async (target: Locator) => isMobile ? target.tap() : target.click()
    const click = (r: string, e: string) => hit(button(t(r, e)))
    const cell = (at: string) => hit(square(at))
    const entry = page.locator('.chess-tutorial-trigger:visible')
    const controls = page.locator('.chess-lesson-nav:visible')
    const back = controls.getByRole('button', { name:t('Назад','Back'), exact:true })
    const exit = controls.getByRole('button', { name:t('Выйти из обучения','Leave tutorial') })
    const startOver = controls.getByRole('button', { name:t('Начать обучение заново','Restart tutorial') })
    const ready = async () => {
      await expect(controls).toBeVisible()
      if (game === 'remorse') await expect(page.locator('[data-testid=playfield][data-busy=false][data-animating=false][data-teaching-returning=false]')).toBeVisible()
    }
    const route = catalogue.games.find(g => g.gameId === game)!.chess!.route
    await page.addInitScript(([k, v]) => {
      if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v))
    }, preferences(game, ru ? 'ru' : 'en'))
    // Wait for the controls themselves. Background menu art can keep the
    // window load event pending after a position is already playable.
    await page.goto(route, { waitUntil: 'domcontentloaded' })

    // Start and play an ordinary session through the visible UI.
    const menu = button(t('Меню','Menu'))
    const start = () => click('Начать партию','Start game')
    const reveal = () => click('Показать мою руку','Show my hand')
    if (game === 'remorse') {
      for (const name of ['mode-friend', 'mode-hotseat', 'setup-start']) await hit(page.getByTestId(name))
    } else if (game === 'colossus') {
      await hit(page.getByTestId('start-game'))
    } else if (game === 'overdrive') {
      await click('На одном устройстве','On one device')
      await start()
    } else {
      await hit(page.getByRole('button', {name:ru ? /^С другом/ : /^With a friend/}).first())
      await click('На одном устройстве', game === 'echo' ? 'Pass and play' : 'On one device')
      if (game === 'wildcard') await reveal()
      if (game === 'doubles') await click('К доске','To board')
      if (game === 'chorus' || game === 'signal') await start()
      if (game === 'echo') await expect(page.locator('.instruction')).toContainText(t('Выберите фигуру','Select a piece'))
    }
    if (game === 'synchro' || game === 'impostor' || game === 'veil') {
      const curtain = page.getByRole('button', {name: ru ? /^Открыть (доску|карту)/ : /^Open (board|map)/}).first()
      if (await curtain.isVisible()) await hit(curtain)
    }
    if (game === 'impostor') {
      await cell('b8')
      await click('Подтвердить','Confirm')
    } else {
      await cell(game === 'colossus' ? 'a1' : 'e2')
      await cell(game === 'colossus' ? 'a4' : game === 'two-faced' ? 'e3' : 'e4')
      if (game === 'synchro') await click('Подтвердить приказ','Confirm order')
      if (game === 'chorus') await click('Выполнить приказ','Give the order')
      if (game === 'wildcard') await reveal()
    }
    if (game === 'remorse') {
      await expect(page.locator('[data-testid=playfield][data-revision="1"][data-animating=false]')).toBeVisible()
      await hit(page.getByTestId('leave-game'))
    } else if (game === 'overdrive') {
      await expect(page.locator('.od-app[data-turn="1"][data-locked=false]')).toBeVisible()
    } else if (game === 'colossus') {
      await hit(page.locator('.top-rail').getByRole('button', { name:t('Меню','Menu'), exact:true }))
    } else await hit(menu)
    await expect(entry).toBeVisible()
    const saved = await outsideLesson(page, game)
    const mainSlot = Object.keys(saved).find(k => /local|match|records|save/.test(k))
    expect(mainSlot, 'ordinary save must exist').toBeDefined()
    expect(JSON.stringify(saved[mainSlot!]).length).toBeGreaterThan(100)
    await hit(entry)
    await expect(page.locator('dialog.chess-tutorial-intro').getByRole('heading')).toHaveText(tutorialOpenings[game].title[ru ? 0 : 1])
    await hit(page.getByTestId('tutorial-start'))
    await ready()
    await expectClearBoard(page)
    const first = await position(page, game)
    await expect(back).toHaveAttribute('aria-haspopup','dialog')
    for (const nav of [back, startOver, exit]) await expect(nav).toBeInViewport({ratio:0.97})

    if (!isMobile && ['overdrive','wildcard','signal','chorus','chimera'].includes(game)) {
      // Only one square is a Tab stop. Arrows at either edge keep the rank,
      // and the player can Tab back out to reach the lesson controls.
      const current = page.locator('button[data-square][tabindex="0"]:visible')
      await expect(current).toHaveCount(1)
      await current.focus()
      await page.keyboard.press('Control+Home')
      const firstSquare = await current.getAttribute('data-square')
      await page.keyboard.press('ArrowLeft')
      await expect(current).toHaveAttribute('data-square', firstSquare!)
      await page.keyboard.press('End')
      const lastSquare = await current.getAttribute('data-square')
      expect(lastSquare).not.toBe(firstSquare)
      await page.keyboard.press('ArrowRight')
      await expect(current).toHaveAttribute('data-square', lastSquare!)
      await page.keyboard.press('Tab')
      await expect(current).not.toBeFocused()
    }

    // Stop immediately before a meaningful action. This includes armed powers,
    // a chosen card, a split piece, a scout and decisions with no prior selection.
    const moves: Partial<Record<TutorialGame, string>> = {
      remorse:'e2e4', colossus:'e1d1', chorus:'a2a4', chimera:'d1d3', echo:'e2e4',
      synchro:'b3a4', umbra:'a1a4', market:'a4a6', seam:'e3e4', 'two-faced':'e3e4',
      doubles:'c6a4', 'borrowed-strike':'d4f6', 'right-of-passage':'g6g8', fms:'e4e5',
    }
    const move = moves[game]
    if (move) await cell(move.slice(0, 2))
    let advance: Locator
    switch (game) {
      case 'overdrive':
        await hit(page.locator('.od-quick-guide .od-power-switch button').nth(1))
        advance = square('c6')
        break
      case 'wildcard':
        await hit(page.locator('.hand button').filter({ hasText:t('Карантин','Quarantine') }).first())
        await cell('b4')
        await cell('c3')
        advance = square('d5')
        break
      case 'veil':
        await hit(page.getByRole('button', {name:ru ? /^Разведка/ : /^Scout/}).first())
        advance = square('e4')
        break
      case 'paradox':
        await cell('e4')
        await click('Расщепить','Split')
        advance = square('d6')
        break
      case 'signal': advance = square('b1'); break
      case 'impostor': advance = square('b8'); break
      default:
        if (game === 'chimera') await click('Соединить','Fuse')
        if (!move) throw new Error('Missing first decision in ' + game)
        advance = square(move.slice(2))
    }
    await ready()
    for (const nav of [back, startOver, exit]) await expect(nav).toBeInViewport({ratio:0.97})
    await expectClearBoard(page)
    const before = await position(page, game)
    await hit(advance)
    await ready()
    const after = await position(page, game)
    expect(after).not.toEqual(before)
    await expect(back).toBeEnabled()
    if (['echo','fms','right-of-passage','chimera'].includes(game)) {
      await click('Показать ответ чёрных','Show Black’s reply')
      await ready()
      expect((await position(page, game)).board).not.toEqual(after.board)
      await hit(back)
      expect(await position(page, game)).toEqual(after)
    }
    await hit(exit)
    await expect(entry).toBeVisible()
    await page.reload({ waitUntil: 'domcontentloaded' })
    if (game === 'signal' && !await entry.isVisible()) await hit(menu)
    await hit(entry)
    await ready()
    expect(await position(page, game)).toEqual(after)
    await hit(back)
    await ready()
    expect(await position(page, game)).toEqual(before)
    await hit(advance)
    await ready()
    expect(await position(page, game)).toEqual(after)
    await hit(startOver)
    await ready()
    expect(await position(page, game)).toEqual(first)
    await hit(back)
    const goals = page.locator('dialog.chess-tutorial-intro')
    await expect(goals.getByRole('heading')).toHaveText(tutorialOpenings[game].title[ru ? 0 : 1])
    await hit(goals.getByTestId('tutorial-start'))
    await expect(goals).toHaveCount(0)
    expect(await position(page, game)).toEqual(first)
    if (isMobile && await page.locator('.ct-flat:visible').count()) await expectLandscapeLabels(page)
    await hit(exit)
    await expect(entry).toBeVisible()
    expect(await outsideLesson(page, game)).toEqual(saved)
  })
}

// These three courses use different toolbar positions on a short screen.
// The camera height selector used to overlap the first line of the lesson.
for (const game of ['fms', 'right-of-passage', 'seam'] as const) {
  test(game + ' keeps both camera selectors within reach during a lesson', async ({page, isMobile}) => {
    const route = catalogue.games.find(g => g.gameId === game)!.chess!.route
    await page.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), preferences(game, isMobile ? 'ru' : 'en'))
    await page.goto(route, { waitUntil: 'domcontentloaded' })
    await page.locator('.chess-tutorial-trigger:visible').click()
    await page.getByTestId('tutorial-start').click()
    await page.getByRole('button', { name: '3D', exact: true }).click()
    const select = page.locator('.ct-board-tools select')
    await expect(select).toHaveCount(2)
    for (const viewport of isMobile ? [{ width: 360, height: 640 }, { width: 320, height: 568 }] : [page.viewportSize()!]) {
      await page.setViewportSize(viewport)
      for (const control of await select.all()) {
        await expect(control).toBeInViewport({ ratio: .99 })
        if (isMobile) await control.tap({ trial: true })
        else await control.click({ trial: true })
        await expect.poll(() => control.evaluate(node => {
          const {x, y, width, height} = node.getBoundingClientRect()
          return [.15, .5, .85].every(dy => node === document.elementFromPoint(x + width / 2, y + height * dy))
        })).toBe(true)
      }
      const height = page.locator('.chess-camera-height select')
      await height.selectOption('low')
      await expect(height).toHaveValue('low')
      await height.selectOption('medium')
      await expect(height).toHaveValue('medium')
      const flip = page.locator('.ct-board-tools button').last()
      for (let i = 0; i < 2; i++) {
        if (isMobile) await flip.tap()
        else await flip.click()
        await expect(flip).toBeInViewport({ ratio: .99 })
        await expect(flip).toHaveAttribute('aria-pressed', String(i === 0))
      }
    }
  })
}

test('starting the course over leaves another game’s choice and history intact', async ({ context, page, isMobile }) => {
  const other = await context.newPage()
  const lang = isMobile ? 'ru' : 'en'
  async function enter(tab: Page, game: TutorialGame) {
    await tab.addInitScript(([k, v]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v))
    }, preferences(game, lang))
    await tab.goto(catalogue.games.find(g => g.gameId === game)!.chess!.route, { waitUntil: 'domcontentloaded' })
    await tab.locator('.chess-tutorial-trigger:visible').click()
    await tab.getByTestId('tutorial-start').click()
  }
  await enter(page, 'fms')
  await page.locator('[data-square=e4]').click()
  await page.locator('[data-square=e5]').click()
  await enter(other, 'right-of-passage')
  await other.locator('[data-square=g6]').click()
  await other.locator('[data-square=g8]').click()
  const before = await position(other, 'right-of-passage')
  expect(before.course).toHaveLength(2)
  await page.getByRole('button', { name: isMobile ? 'Начать обучение заново' : 'Restart tutorial' }).click()
  expect((await position(page, 'fms')).course).toHaveLength(1)
  await other.reload({ waitUntil: 'domcontentloaded' })
  await other.locator('.chess-tutorial-trigger:visible').click()
  await expect(other.locator('.chess-lesson-nav')).toBeVisible()
  expect(await position(other, 'right-of-passage')).toEqual(before)
  await other.getByRole('button', { name: isMobile ? 'Назад' : 'Back', exact: true }).click()
  await expect(other.locator('[data-square=g6]')).toHaveClass(/ct-selected/)
})

// A board may keep its accessible grid in the DOM while WebGL is active.
// Tabbing to that grid must leave the one live 3D board in view. Previously a
// second flat board (or just a table of coordinates) appeared over the pieces.
const volumeBoards = {
  overdrive: '.od-board-host[data-army=ready] canvas',
  colossus: '.board-scene:has(.scene-hp) canvas',
  wildcard: '.wc-board-3d[data-model=sculpted] canvas',
  signal: '.board-frame.three:not(:has(.three-loading)) canvas',
  chimera: '.three-board[data-model=sculpted] canvas',
  chorus: '.chorus-webgl canvas[data-army=ready]',
} as const

for (const game of Object.keys(volumeBoards) as (keyof typeof volumeBoards)[]) {
  test(game + ' keeps the 3D lesson board visible while moving the keyboard cursor', async ({page, isMobile}) => {
    const route = catalogue.games.find(g => g.gameId === game)!.chess!.route
    await page.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), preferences(game, isMobile ? 'ru' : 'en', '3d'))
    await page.goto(route, { waitUntil: 'domcontentloaded' })
    await page.locator('.chess-tutorial-trigger:visible').click()
    await page.getByTestId('tutorial-start').click()
    await expect(page.locator('.chess-lesson-nav')).toBeVisible()
    const canvas = page.locator(volumeBoards[game])
    await expect(canvas).toBeVisible({timeout:60_000})
    // The accessible board can be clipped to a 1px box behind WebGL. Use
    // real Tab navigation. Focus must follow the square marked on the canvas.
    const square = page.locator('button[data-square][tabindex="0"]')
    await expect(square).toHaveCount(1)
    for (let i = 0; i < 32; i++) {
      if (await square.evaluate(s => document.activeElement === s)) break
      await page.keyboard.press('Tab')
    }
    await expect(square).toBeFocused()
    expect(await square.evaluate(s => s.matches(':focus-visible'))).toBe(true)
    const start = await square.getAttribute('data-square')
    await page.keyboard.press(start?.startsWith('h') ? 'ArrowLeft' : 'ArrowRight')
    await expect(square).toBeFocused()
    await expect(square).not.toHaveAttribute('data-square', start!)
    await expect.poll(() => canvas.evaluate(surface => {
      const {x, y, width, height} = surface.getBoundingClientRect()
      return [.33, .5, .67].every(dx => document.elementFromPoint(x + width * dx, y + height / 2) === surface)
    })).toBe(true)
    await page.keyboard.press('Tab')
    await expect(square).not.toBeFocused()
  })
}
