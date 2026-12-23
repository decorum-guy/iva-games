export type Line = { cp: number; mate?: number; pv: string[]; depth: number }
export type Search = (fen: string, nodes: number, width?: number, only?: string[]) => Promise<Line[]>
export type Port = {
  postMessage: (command: string) => void
  terminate: () => void
  onmessage: ((msg: { data: string }) => void) | null
  onerror: (() => void) | null
}
export function line(text: string): Line | null {
  const score = text.match(/score (cp|mate) (-?\d+)/),
    pv = text.split(' pv ')[1]?.trim().split(/\s+/)
  if (!score || !pv?.length || !pv[0].match(/^[a-h]\d[a-h]\d/)) return null
  const v = Number(score[2]),
    mate = score[1] === 'mate' ? v : undefined
  return {
    pv: pv.slice(0, 12),
    depth: Number(text.match(/depth (\d+)/)?.[1] || 0),
    cp: mate === undefined ? v : Math.sign(v) * (20000 - Math.abs(v)),
    mate,
  }
}
export function engine(
  port: Port = new Worker('/assets/tricky/engine/stockfish-19-lite-single.js') as unknown as Port,
) {
  let active = true,
    shutdown = () => {},
    busy = false
  const stop = () => {
    if (!active) return
    active = false
    port.terminate()
    shutdown()
  }
  const send = (s: string) => port.postMessage(s)
  function request<T>(commands: string[], process: (s: string) => T | undefined) {
    return new Promise<T>((resolve, reject) => {
      if (!active) return reject(Error('closed'))
      const timer = setTimeout(stop, 35000)
      shutdown = () => {
        clearTimeout(timer)
        reject(Error('engine'))
      }
      port.onerror = stop
      port.onmessage = (e) => {
        const v = process(String(e.data))
        if (v !== undefined) {
          clearTimeout(timer)
          shutdown = () => {}
          resolve(v)
        }
      }
      commands.forEach(send)
    })
  }
  const ready = request(['uci'], (s) => (s.trim() === 'uciok' ? true : undefined)).then(() =>
    request(['setoption name Hash value 12', 'isready'], (s) => (s.trim() === 'readyok' ? true : undefined)),
  )
  void ready.catch(() => {})
  const search: Search = async (fen, nodes, width = 1, only) => {
    if (busy || !active) throw Error('engine inactive')
    busy = true
    try {
      await ready
      const rows = new Map<string, Line>(),
        rank = new Map<number, string>()
      const best = await request(
        [
          'ucinewgame',
          'setoption name MultiPV value ' + width,
          'position fen ' + fen,
          'go nodes ' + nodes + (only?.length ? ' searchmoves ' + only.join(' ') : ''),
        ],
        (s) => {
          if (s.startsWith('bestmove')) return s.split(' ')[1]?.trim() || '-'
          const l = line(s)
          if (!l) return
          if (!s.includes('bound') || !rows.has(l.pv[0])) {
            rows.set(l.pv[0], l)
            rank.set(Number(s.match(/multipv (\d+)/)?.[1] || 1), l.pv[0])
          }
        },
      )
      const keys = [...new Set([best, ...rank.values()])]
      const found = keys.map((k) => rows.get(k)).filter((l): l is Line => !!l)
      if (!found.length && best !== '(none)' && best !== '0000') throw Error('no evaluation')
      return found.slice(0, width)
    } finally {
      busy = false
    }
  }
  return { search, stop }
}
