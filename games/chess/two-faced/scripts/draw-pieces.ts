import { writeFile } from 'node:fs/promises'
import { dies } from '../src/ui/dies.ts'

// The same six dies cut the standing models and the illustrations for the flat board.
for (const [prefix, ink, enamel, bevel, outline] of [
  ['w', '#fcf2d5', '#e3b976', '#94602c', '#32202a'],
  ['b', '#55395c', '#2d193a', '#efbe9f', '#f2d6af'],
]) {
  for (const die of dies) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="640" height="640">
  <defs><linearGradient id="faces" x1="0" x2="1" y1="0" y2="0" gradientUnits="objectBoundingBox"><stop offset=".49" stop-color="${ink}"/><stop offset=".50" stop-color="${enamel}"/></linearGradient></defs>
  <g stroke="${outline}" stroke-width="2.6" stroke-linejoin="round"><path d="${die.outline}" fill="url(#faces)"/><path d="M23 79 Q48 82 73 79 L78 84 L76 88 Q48 92 20 88 L18 84 Z" fill="${enamel}"/></g>
  <path d="${die.engraving} M25 85 Q48 88 71 85" stroke="${bevel}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
</svg>\n`
    await writeFile(new URL(`../public/assets/two-faced/${prefix}-${die.name}.svg`, import.meta.url), svg)
  }
}
