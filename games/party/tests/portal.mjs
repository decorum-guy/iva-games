import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import ts from 'typescript'

// Read only the rules at the integration base. No real user save is imported.
async function previousEngine(folder, ids) {
  const root = join(folder, 'previous')
  await mkdir(root)
  await writeFile(join(root, 'package.json'), '{"type":"commonjs"}')
  for (const file of ['engine', 'table', 'meta', ...ids.map(id => id + '/rules')]) {
    const source = execFileSync('git', ['show', 'bfe44e4a:games/party/src/' + file + '.ts'], { encoding: 'utf8' })
    const code = ts.transpileModule(source, { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
    } })
    const output = join(root, file + '.js')
    await mkdir(dirname(output), { recursive: true })
    await writeFile(output, code.outputText)
  }
  return createRequire(import.meta.url)(join(root, 'engine.js'))
}

export const unlisted = ['grand-hotel', 'hungry-house', 'on-air', 'fine-print']

export async function tour({ browser, baseURL, visit, folder, games }) {
  const ids = Object.keys(games).filter(id => id !== 'nightline')
  const old = await previousEngine(folder, ids)
  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true })
  try {
    const page = await visit(context)
    const button = name => page.getByRole('button', { name, exact: true })
    const fit = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const shot = async name => {
      if (process.env.IVA_ROOM_INSPECT) await page.screenshot({path: '.qa/' + name + '.jpg'})
    }
    await page.goto('/games')
    await page.locator('.library-shelves [data-shelf="picks"][aria-pressed=true]').waitFor()
    assert.equal(await page.locator('article.library-game').count(), 6)
    await page.locator('.library-shelves [data-shelf="all"]').tap()
    await page.locator('.game-moonwake').waitFor()
    for (const id of [...Object.keys(games), 'moonwake', 'blind-fairway', 'tidebreak', 'grand-hotel', 'district', 'forpost', 'tyaga', 'shift', 'knock-first', 'test-bench', 'proof', 'a-bell-for-two'])
      assert.equal(await page.locator('article.game-' + id).count(), unlisted.includes(id) ? 0 : 1, id)
    const verifyShelves = async () => {
      const shelves = page.locator('.library-shelves button:not([data-shelf="picks"])')
      const all = await page.locator('article.library-game').count()
      const counts = await shelves.locator('span').allTextContents()
      assert.equal(Number(counts[0]), all)
      assert.equal(counts.slice(1).reduce((sum, n) => sum + Number(n), 0), all)
      for (let i = 0; i < counts.length; i++) {
        await shelves.nth(i).tap()
        assert.equal(await page.locator('article.library-game').count(), Number(counts[i]))
        for (const id of unlisted) assert.equal(await page.locator('article.game-' + id).count(), 0)
      }
      await shelves.first().tap()
    }
    await verifyShelves()
    await fit()
    await button('EN').tap()
    await verifyShelves()
    await page.getByRole('button', { name: /Solo stories/ }).tap()
    assert.equal(await page.locator('.game-nightline').count(), 0)
    await fit()
    await shot('solo')
    await page.locator('.game-moonwake a[href="/moonwake"]').tap()
    await button('Set sail').tap()
    await page.locator('.mw-play').waitFor()
    await page.touchscreen.tap(118, 335)
    await page.waitForFunction(() => document.querySelector('.mw-river i')?.style.width !== '0%')
    await shot('river')
    await button('Pause').tap()
    await page.locator('.mw-pause').waitFor()
    const saved = () => page.evaluate(() => localStorage.getItem('iva.moonwake.1.run'))
    const checkpoint = await saved()
    assert(JSON.parse(checkpoint).distance > 0)
    await page.reload()
    await button('Continue').waitFor()
    assert.equal(await saved(), checkpoint)
    await button('RU').tap()
    await button('Продолжить').tap()
    await page.locator('.mw-play').waitFor()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    await page.locator('.mw-pause').waitFor()
    await fit()
    console.log('Moonwake · touch, RU/EN, pause and checkpoint OK')
    for (const id of ids) {
      const seats = Array.from({length: games[id]}, (_, i) => ({name: 'Seat ' + i, ...(i ? {bot:'normal'} : {})}))
      const legacy = old.create(id, seats, 7498, Date.now())
      assert(!legacy.used)
      const key = 'party-1-' + id
      await page.evaluate(([k, value]) => localStorage.setItem(k, JSON.stringify(value)), [key, legacy])
      await page.goto('/games/' + id, {waitUntil:'domcontentloaded'})
      await page.locator('.pf-hero [data-choice="1"]').filter({hasText:'Продолжить'}).tap()
      await page.locator('.pf[data-step="1"]').waitFor()
      await page.locator('.pf-play [data-choice="1"]').first().tap()
      await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).step > 1, key)
      const step = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).step, key)
      await page.reload({waitUntil:'domcontentloaded'})
      await page.locator('.pf-hero [data-choice="1"]').tap()
      await page.locator('.pf[data-step="' + step + '"]').waitFor()
      console.log(id, '· bfe44e4a save advanced and restored')
    }
  } finally { await context.close() }
}
