import { writeFile } from 'node:fs/promises'
import { sigils } from '../src/ui/sigils.ts'
for (const [prefix, fill, rim, incised] of [
  ['w', '#fff6db', '#293936', '#927c50'], ['b', '#164f49', '#f4e3b6', '#9ec5ac'],
]) {
  for (const { name, outline, cut } of sigils) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 96 96">
  <g fill="${fill}" stroke="${rim}" stroke-width="3" stroke-linejoin="round"><path d="${outline}"/><path d="M25 73 Q48 79 71 73 L75 81 L71 86 Q48 91 25 86 L21 81 Z"/></g>
  <g fill="none" stroke="${incised}" stroke-linecap="round" stroke-width="2.5"><path d="${cut} M26 81 Q48 86 70 81"/><ellipse cx="43" cy="61" rx="7" ry="4.2" transform="rotate(-22 43 61)"/><ellipse cx="53" cy="61" rx="7" ry="4.2" transform="rotate(-22 53 61)"/></g>
</svg>\n`
    await writeFile(new URL(`../public/assets/doubles/${prefix}-${name}.svg`, import.meta.url), svg)
  }
}
