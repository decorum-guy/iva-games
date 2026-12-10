import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { renderPieceImages } from './draw-pieces.ts'

const id = process.argv[2]
if (!id || !/^[a-z]+$/.test(id)) throw Error('Pass the chess workspace ID.')
const root = fileURLToPath(new URL('../..', import.meta.url))
const { theme } = await import('../../games/chess/' + id + '/src/ui/theme.ts')
const out = join(root, 'games/chess', id, 'public/assets', id)
await mkdir(out, { recursive: true })
for (const [name, drawing] of Object.entries(renderPieceImages(theme.palette))) {
  await writeFile(join(out, name + '.svg'), drawing)
}
console.log('Exported the twelve original vector illustrations for ' + id + '.')
