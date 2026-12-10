import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const id = process.argv[2]
if (!id || !/^[a-z]+$/.test(id)) throw Error('Pass the chess workspace ID.')
const root = fileURLToPath(new URL('../..', import.meta.url))
const server = await createServer({ root, configFile: false, server: { host: '127.0.0.1', port: 5229 }, appType: 'custom' })
server.middlewares.use((request, response, next) => {
  if (request.url !== '/render-pieces') return next()
  response.setHeader('content-type', 'text/html')
  response.end('<!doctype html><title>Chess piece export</title>')
})
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0] + 'render-pieces')
  const images = await page.evaluate(async (id) => {
    const { renderPieceImages } = await import('/packages/chess-table/draw-pieces.ts')
    const { theme } = await import('/games/chess/' + id + '/src/ui/theme.ts')
    return renderPieceImages(theme.palette)
  }, id)
  const out = join(root, 'games/chess', id, 'public/assets', id)
  await mkdir(out, { recursive: true })
  for (const [key, data] of Object.entries(images)) await writeFile(join(out, key + '.png'), Buffer.from(data, 'base64'))
  console.log('Rendered', Object.keys(images).length, 'original chess pieces at 640×640.')
} finally {
  await browser.close()
  await server.close()
}
