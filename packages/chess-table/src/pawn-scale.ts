// Optical size at the board, after projection. A broad, short base can fill
// as much of a cell as the neighbouring rook even on a shorter sculpture.
// Portraits are framed independently of their models. Scale the art only.
const calibration: Readonly<Record<string, readonly [portrait: number, sculpture: number]>> = {
  'borrowed-strike': [.77, .77],
  'right-of-passage': [.90, .88],
  chimera: [.81, .81],
  chorus: [.84, 1],
  colossus: [.74, .73],
  fms: [.70, .75],
  impostor: [.84, .84],
  remorse: [.76, 1],
  signal: [.87, .87],
  synchro: [.90, .90],
  wildcard: [.91, 1],
}

export function pawnScale(id: string, view: '2d' | '3d') {
  return calibration[id]?.[view === '2d' ? 0 : 1] ?? 1
}
