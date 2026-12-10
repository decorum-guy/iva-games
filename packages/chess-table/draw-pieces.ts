import type { Palette } from './src/theme'

// Hand-inked profiles on a common baseline; drawn at print size before rasterization.
const figures = {
  pawn: {
    body: 'M30 74 Q33 69 39 62 Q43 54 41 47 L36 45 Q33 42 36 39 L40 37 C30 29 34 14 46 12 C61 9 68 27 57 37 L61 39 Q64 43 60 45 L55 47 Q53 58 60 67 L66 74 Z',
    lines: ['M38 43 Q48 46 58 43', 'M40 23 Q42 17 48 17'],
  },
  knight: {
    body: 'M23 75 C25 65 34 58 43 51 Q49 45 47 39 L37 44 L32 48 Q29 49 25 46 L15 41 Q13 39 16 35 L27 23 L33 14 L41 12 L42 5 L50 12 L58 7 L61 16 C77 25 81 47 75 67 L72 75 Z',
    lines: ['M59 19 Q70 26 72 40 M65 30 Q70 42 68 50', 'M24 37 L20 39', 'M48 38 Q56 34 57 29', 'M37 24 L42 22 L39 26 Z'],
  },
  bishop: {
    body: 'M25 75 C32 67 39 61 39 53 L33 51 Q30 48 34 45 L37 43 C24 33 34 20 45 11 Q44 5 49 5 Q55 5 53 12 L48 17 L55 28 L59 25 L54 17 C67 27 69 35 59 43 L63 46 Q66 49 62 51 L57 53 C57 63 65 69 71 75 Z',
    lines: ['M36 48 Q49 51 60 48', 'M38 33 Q37 28 42 22'],
  },
  rook: {
    body: 'M24 75 Q31 67 34 57 L35 38 L27 32 L23 27 L23 10 L34 10 L34 18 L42 18 L42 9 L54 9 L54 18 L62 18 L62 10 L73 10 L73 27 L69 32 L61 38 L62 57 Q65 69 72 75 Z',
    lines: ['M28 29 L68 29', 'M35 37 L61 37', 'M40 46 L39 61'],
  },
  queen: {
    body: 'M23 75 Q31 67 34 59 L32 54 Q30 52 33 49 L29 45 L18 22 L31 28 L28 12 L43 26 L48 7 L54 26 L69 12 L65 29 L78 21 L67 46 L63 49 Q66 53 62 55 L60 59 Q64 70 73 75 Z',
    lines: ['M31 43 Q48 48 65 43', 'M35 53 Q48 56 61 53', 'M36 31 L40 40 M60 31 L56 40'],
  },
  king: {
    body: 'M23 75 Q32 66 36 57 L32 53 Q29 49 33 45 L32 43 C22 35 22 24 30 21 Q36 18 42 23 L44 25 L44 18 L36 18 L36 10 L44 10 L44 3 L52 3 L52 10 L60 10 L60 18 L52 18 L52 25 L55 23 Q64 17 70 23 C77 31 71 40 64 44 L63 46 Q68 50 62 54 L59 57 Q62 67 73 75 Z',
    lines: ['M34 45 Q48 40 62 45', 'M35 52 Q48 49 61 52', 'M30 29 Q29 35 35 38 M48 28 L48 36'],
  },
}

// The two clockwork armies are cut from angular plates, with a different head and stem for each rank.
const clockwork: typeof figures = {
  pawn: { body:'M24 75 L36 62 L42 47 L34 42 L33 30 L40 19 L48 15 L57 19 L64 30 L63 42 L54 47 L60 63 L72 75 Z',
    lines:['M34 34 L48 40 L62 34', 'M40 43 H56', 'M45 51 L42 62'] },
  knight: { body:'M24 74 L32 60 L46 45 L40 40 L32 47 L17 43 L16 36 L28 23 L33 13 L43 15 L47 5 L56 13 L65 16 L76 32 L75 52 L69 64 L73 74 Z',
    lines:['M60 20 L69 33 L70 45','M43 25 L36 28 L40 29 Z','M21 36 L27 33','M51 40 L57 35'] },
  bishop: { body:'M23 74 L35 62 L40 51 L30 44 L29 35 L45 12 L49 6 L54 11 L47 23 L54 31 L59 25 L55 19 L59 16 L70 34 L66 44 L56 51 L61 63 L73 74 Z',
    lines:['M34 42 L48 48 L63 42','M39 34 L44 27','M44 55 L40 64'] },
  rook: { body:'M22 75 L30 65 L34 42 L25 36 L20 30 L20 10 H33 V19 H41 V10 H55 V19 H63 V10 H76 V30 L70 36 L61 42 L66 65 L74 75 Z',
    lines:['M24 29 H72','M33 37 H63','M40 46 L38 62 M54 46 L56 62'] },
  queen: { body:'M22 75 L34 62 L36 54 L30 48 L18 21 L33 32 L31 11 L44 28 L48 6 L54 28 L67 11 L64 32 L79 21 L67 48 L60 54 L62 62 L74 75 Z',
    lines:['M31 44 L48 48 L66 44','M36 53 H61', 'M45 33 L48 29 L51 33 L48 39 Z'] },
  king: { body:'M22 75 L35 62 L38 54 L29 47 L25 32 L29 25 L38 24 L44 28 V19 H35 V11 H44 V4 H53 V11 H62 V19 H53 V28 L60 24 L68 25 L72 32 L67 47 L58 54 L62 62 L74 75 Z',
    lines:['M32 44 L48 40 L65 44','M37 52 H59','M48 30 V36','M34 28 L39 33'] },
}

const pedestal = {
  watchtower: 'M27 72 Q48 69 69 72 L71 77 Q78 78 79 83 L80 87 Q80 89 76 89 L20 89 Q16 89 16 87 L17 83 Q18 78 25 77 Z',
  chamfer: 'M27 71 H69 L73 76 V79 L81 84 L78 89 H18 L15 84 L23 79 V76 Z',
  crystal: 'M27 72 L48 68 L69 72 L71 77 L79 83 L74 89 H22 L17 83 L25 77 Z',
  obelisk: 'M27 71 H69 L69 76 L74 78 L74 82 H80 V89 H16 V82 H22 V78 L27 76 Z',
}

export function renderPieceImages(palette: Palette) {
  const images: Record<string, string> = {}
  for (const white of [true, false]) {
    const contour = '#182431'
    const border = white ? '#fffae7' : '#cbe0dc'
    const detail = white ? '#665d50' : '#c4d2d3'
    const inlay = white ? palette.whiteTrim : palette.blackTrim
    const clock = palette.profile === 'chamfer'
    const crystal = palette.profile === 'crystal'
    const marble = palette.profile === 'obelisk'
    const paints = marble ? white ? ['#fff8df','#e7dab6','#b6ad92'] : ['#65817e','#334e50','#192d32'] : crystal
      ? white ? ['#fff9ff', '#e7e2f1', '#a8bed2'] : ['#7e738b', '#4b4169', '#242139']
      : white ? ['#fffdf1', clock ? '#f3d9aa' : '#f5ebd2', '#c8b397']
      : [clock ? '#835b51' : '#526775', clock ? '#513338' : '#2c3c4b', '#121e2c']
    const foot = pedestal[palette.profile]
    const band = palette.profile === 'watchtower' ? 'M25 81 Q48 78 71 81'
      : palette.profile === 'crystal' ? 'M25 81 L48 76 L71 81' : 'M25 80 H71'
    const stroke = (path: string, ink: string, weight: number, fill = 'none') =>
      `<path d="${path}" fill="${fill}" stroke="${ink}" stroke-width="${weight}"/>`
    for (const [kind, figure] of Object.entries(clock ? clockwork : figures)) {
      const silhouette = [figure.body, foot]
      const drawing = [
        ...silhouette.map(d => stroke(d, border, 7)),
        ...silhouette.map(d => stroke(d, contour, 3.4, 'url(#enamel)')),
        ...(marble ? [`<g clip-path="url(#cut)"><path d="M22 73 Q42 60 47 49 T74 26" stroke="${white ? '#b1a68d' : '#81a9a7'}" opacity=".6" stroke-width="2.5" fill="none"/></g>`] : []),
        ...(crystal ? [`<g clip-path="url(#cut)"><path d="M17 79 L47 15 L54 35 L37 74 Z" fill="${white ? '#ffffff' : '#cbbde1'}" opacity=".39"/><path d="M45 73 L68 29 L78 54 L66 76 Z" fill="${inlay}" opacity=".36"/></g>`] : []),
        ...figure.lines.map(d => stroke(d, detail, 2.45)),
        stroke(band, contour, 4), stroke(band, inlay, 2.15),
      ]
      images[(white ? 'w-' : 'b-') + kind] =
        `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 96 96">
<defs><linearGradient id="enamel" x1="0" x2="1" y1="0" y2="1">
<stop stop-color="${paints[0]}"/><stop offset=".44" stop-color="${paints[1]}"/><stop offset="1" stop-color="${paints[2]}"/>
</linearGradient>${(marble || crystal) ? '<clipPath id="cut"><path d="' + figure.body + '"/></clipPath>' : ''}</defs>
<g stroke-linejoin="round" stroke-linecap="round">${drawing.join('\n')}</g></svg>\n`
    }
  }
  return images
}
