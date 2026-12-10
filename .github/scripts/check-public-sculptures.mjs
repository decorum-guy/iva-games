import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const hash = data => createHash('sha256').update(data).digest('hex')
const origin = process.argv[2]
const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
try {
  for (const id of ['veil','synchro','paradox','umbra','echo']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    try {
      const page = await ctx.newPage()
      const mesh = page.waitForResponse(r => r.ok() && new URL(r.url()).pathname.endsWith('.glb'))
      await page.goto(origin+'/'+id+'/')
      await page.locator('[data-sculptures="12"] canvas').waitFor()
      const asset = await mesh
      const sha = hash(await asset.body())
      assert.equal(sha, hash(await readFile('games/chess/'+id+'/art/pieces.glb')), id)
      const select = page.getByRole('combobox', { name: 'Ракурс доски' })
      assert.equal(await select.inputValue(),'right')
      await page.getByRole('button',{name:'2D',exact:true}).click()
      const portraits = page.locator((id==='echo'?'.flat-grid':'.ct-grid')+' img')
      await portraits.first().waitFor()
      const rows = await portraits.evaluateAll(async items => {
        await Promise.all(items.map(img => img.decode()))
        return items.map(img => [new URL(img.currentSrc).pathname, img.naturalWidth])
      })
      assert.equal(rows.length, 32, id)
      assert(rows.every(([path,width]) => path.includes('/'+id+'/sculpted-v1/') && width>=512), id)
      console.log(id, new URL(asset.url()).pathname, sha, rows.length, 'painted portraits')
    } finally { await ctx.close() }
  }
} finally { await browser.close() }
