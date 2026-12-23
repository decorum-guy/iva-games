const shapes = {
  p: 'M35 69 Q43 60 43 50 Q36 50 36 46 Q36 43 41 42 A15 15 0 1 1 59 42 Q64 43 64 46 Q64 50 57 50 Q57 60 65 69Z',
  n: 'M25 69 Q25 60 37 52 Q49 42 46 36 L30 44 Q26 50 19 46 Q13 43 15 36 L33 17 L30 6 L43 13 L45 5 L54 13 Q75 14 82 34 Q86 42 82 50 L78 48 Q77 64 83 65 Q80 70 68 69Z',
  b: 'M29 70 Q41 61 41 52 Q33 52 33 48 Q33 44 38 44 Q20 31 44 16 A7 7 0 1 1 56 16 L61 20 L44 38 L48 40 L65 24 Q74 37 62 44 Q67 44 67 48 Q67 52 59 52 Q59 61 71 70Z',
  r: 'M25 70 Q35 62 33 39 L26 34 L23 14 L35 14 L36 23 L44 23 L44 14 L56 14 L56 23 L64 23 L65 14 L77 14 L74 34 L67 39 Q65 62 75 70Z',
  q: 'M26 70 Q38 60 38 49 Q31 48 31 44 Q31 41 34 40 L21 27 A5 5 0 1 1 26 23 L38 32 L34 20 A5 5 0 1 1 39 18 L46 27 L49 14 A6 6 0 1 1 51 14 L54 27 L61 18 A5 5 0 1 1 66 20 L62 32 L74 23 A5 5 0 1 1 79 27 L66 40 Q69 41 69 44 Q69 48 62 49 Q62 60 74 70Z',
  k: 'M25 70 Q38 58 38 46 Q30 46 30 42 Q30 39 34 38 Q13 19 45 21 L46 16 L37 16 L37 9 L46 9 L46 3 L54 3 L54 9 L63 9 L63 16 L54 16 L55 21 Q87 19 66 38 Q70 39 70 42 Q70 46 62 46 Q62 58 75 70Z',
}
const accents = {
  p: 'M41 43 Q50 45 59 43 M42 50 H58',
  n: 'M33 26 Q35 23 40 23 M54 13 Q72 28 62 48 Q58 58 68 68 M65 20 Q73 26 77 32 M67 33 Q73 37 76 43 M65 44 L71 51 M18 40 L21 37 M45 36 Q53 35 55 31',
  b: 'M38 44 Q50 46 62 44 M41 52 H59',
  r: 'M27 34 H73 M33 40 H67 M39 49 V59 M61 49 V59',
  q: 'M34 40 Q50 37 66 40 M38 49 Q50 47 62 49 M50 32 V33',
  k: 'M34 38 Q50 35 66 38 M38 46 Q50 44 62 46 M44 21 Q50 23 56 21',
}
export function glyphs(small = false) {
  return ['w', 'b']
    .map((c) => {
      const light = c === 'w',
        edge = light ? '#442e24' : small ? '#f6ead3' : '#131e20',
        skin = light ? '#fff5d8' : '#294145',
        shine = light ? '#fffef3' : '#647776',
        shade = light ? '#deac76' : '#19282c',
        line = light ? '#764427' : '#e0b787'
      const id = (small ? 'rack-' : 'tc-') + c
      const gradient =
        '<linearGradient id="' +
        id +
        '" x2=".95" y2=".24"><stop stop-color="' +
        shine +
        '"/><stop offset=".44" stop-color="' +
        skin +
        '"/><stop offset="1" stop-color="' +
        shade +
        '"/></linearGradient>'
      return (
        gradient +
        Object.entries(shapes)
          .map(([k, d]) => {
            const foot =
              'M27 70 Q24 66 32 66 Q50 68 68 66 Q76 66 73 70 Q73 75 79 80 Q84 83 82 89 Q80 94 18 89 Q16 83 21 80 Q27 75 27 70Z'
            const sole = 'M18 84 Q31 86 43 80 Q50 76 57 80 Q69 86 82 84 L82 90 Q50 95 18 90Z'
            return (
              '<symbol id="' +
              id +
              k +
              '" viewBox="0 0 100 100"><g stroke-linejoin="round" stroke-linecap="round" stroke-width="' +
              (small ? 5.7 : 3.7) +
              '" fill="url(#' +
              id +
              ')" stroke="' +
              edge +
              '"><path d="' +
              d +
              '"/><path d="' +
              accents[k as keyof typeof accents] +
              '" fill="none" stroke="' +
              line +
              '" stroke-width="2.8"/><path d="' +
              foot +
              '"/><path d="M27 71 Q50 74 73 71" stroke="' +
              line +
              '" stroke-width="2.7" fill="none"/><path d="' +
              sole +
              '" fill="' +
              (light ? '#624132' : '#0f1b1a') +
              '" stroke-width="2.7"/><path d="M50 77 L53 82 L59 85 L53 87 L50 93 L47 87 L41 85 L47 82Z" fill="#ffbf70" stroke="none"/></g></symbol>'
            )
          })
          .join('')
      )
    })
    .join('')
}
