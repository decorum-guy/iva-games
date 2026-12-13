// Render the catalogue art from the actual models at the reduced motion pose.
// From the repository root, pass the local URL of a running portal.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const target = fileURLToPath(new URL('../../../apps/portal/public/party/', import.meta.url))
const url = new URL(process.argv[2])
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw Error('Use a local build')
await mkdir(target, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return get.call(this, type, type === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options)
    }
  })
  for (const id of ['hungry-house', 'carry-on', 'first-line', 'on-air', 'fine-print', 'nightline']) {
    if (process.argv[3] && process.argv[3] !== id) continue
    await page.goto(new URL('/games/' + id, url).href, { waitUntil: 'domcontentloaded' })
    await page.addStyleTag({ content: '.pf .pf-art{inset:0!important}' })
    const canvas = page.locator('.pf-art canvas[data-ready]')
    await canvas.waitFor()
    await page.waitForFunction(() => document.querySelector('.pf-art canvas')?.height === 800)
    const data = await canvas.evaluate(async (el) => {
      await document.fonts.ready
      return el.toDataURL('image/webp', 0.94)
    })
    if (!data.startsWith('data:image/webp') || data.length < 22000) throw Error('Empty image: ' + id)
    const img = Buffer.from(data.split(',')[1], 'base64')
    await writeFile(target + '/' + id + '-1.webp', img)
    console.log(id, img.length)
  }
} finally {
  await browser.close()
}
