import { writeFile } from 'node:fs/promises'
import { profiles } from '../src/ui/profiles.ts'
for (const [prefix, fill, rim, cut] of [['w','#f3f6f7','#203454','#4f7b99'],['b','#263658','#d7ecf6','#8eb7c9']]) {
  for (const {name,path,detail} of profiles) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 100 100">
  <defs><clipPath id="body"><path d="${path}"/></clipPath></defs>
  <g fill="${fill}" stroke="${rim}" stroke-width="2.9" stroke-linejoin="round"><path d="${path}"/><path d="M22 79 H78 L82 84 L78 89 H22 L18 84 Z"/></g>
  <path d="M20 74 L80 54" stroke="${cut}" opacity=".55" stroke-width="5" clip-path="url(#body)"/>
  <path d="${detail} M26 84 H74" stroke="${cut}" stroke-width="2" stroke-linecap="round" fill="none"/>
</svg>\n`
    await writeFile(new URL(`../public/assets/borrowed-strike/${prefix}-${name}.svg`,import.meta.url),svg)
  }
}
