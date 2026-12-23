import { glyphs } from '../src/glyphs.ts'
import { writeFileSync } from 'node:fs'
const cells = Array.from(
  { length: 48 },
  (_, i) =>
    '<rect x="' +
    (i % 8) * 108 +
    '" y="' +
    Math.floor(i / 8) * 108 +
    '" width="108" height="108" fill="' +
    (((i % 8) + Math.floor(i / 8)) % 2 ? '#133631' : '#21483f') +
    '"/>',
).join('')
const art =
  '<svg xmlns="http://www.w3.org/2000/svg" width="864" height="640" viewBox="0 0 864 640"><defs>' +
  glyphs() +
  '</defs>' +
  cells +
  '<circle cx="432" cy="320" r="248" fill="#4d3e64" stroke="#d3a6ff" stroke-width="3"/><circle cx="432" cy="320" r="231" fill="none" stroke="#a686d0"/><use href="#tc-bq" x="328" y="126" width="370" height="370"/><use href="#tc-wn" x="163" y="159" width="370" height="370"/><path d="M259 103Q254 148 213 149Q254 155 259 195Q263 155 305 149Q263 147 259 103M641 361Q636 406 595 407Q636 412 641 453Q645 412 687 407Q645 405 641 361" fill="#d3a6ff"/></svg>'
writeFileSync(new URL('./cover.svg', import.meta.url), art)
