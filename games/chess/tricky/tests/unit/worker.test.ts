import { expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { play } from '../../src/core'
import { engine, type Port } from '../../src/engine'
import { analysis } from '../../src/review'

it('runs the shipped binary and separates the pin, the working sacrifice and the lost tempo', async () => {
  const worker = fileURLToPath(
    new URL('../../public/assets/tricky/engine/stockfish-19-lite-single.js', import.meta.url),
  )
  // Evaluate the UMD release as CommonJS with its adjacent .wasm, independent of the workspace module type.
  const dir = mkdtempSync(join(tmpdir(), 'tricky-worker-'))
  const main = join(dir, 'stockfish-19-lite-single.cjs')
  copyFileSync(worker, main)
  copyFileSync(worker.replace(/js$/, 'wasm'), main.replace(/cjs$/, 'wasm'))
  const cp = spawn(process.execPath, [main], { stdio: ['pipe', 'pipe', 'inherit'] })
  const port: Port = {
    onmessage: null,
    onerror: null,
    postMessage: (s) => {
      cp.stdin.write(s + '\n')
    },
    terminate: () => {
      cp.kill()
    },
  }
  const e = engine(port)
  createInterface({ input: cp.stdout }).on('line', (s) => port.onmessage?.({ data: s }))
  cp.on('exit', () => port.onerror?.())
  try {
    const evaluate = analysis(e.search, true)
    const opening = new Chess()
    play(opening, 'e2e4')
    const plain = await evaluate(play(opening, 'd7d5'), 'e2e4')
    expect(plain.trap).toBeUndefined()
    const pin = await evaluate(
      play(new Chess('r4rk1/pp2qpb1/2p3p1/3p1b1p/7P/1PN1PP2/PBPQ2P1/2K3RR b - - 2 16'), 'g7h6'),
      'd1g1',
      750,
    )
    expect(pin.trap?.bait.pv.slice(0, 2)).toEqual(['g2g4', 'h6e3'])
    expect(pin.trap?.defences.map((l) => l.pv[0])).toEqual(expect.arrayContaining(['c3d1', 'g1e1']))
    const first = await evaluate(
      play(new Chess('3r1rk1/pp3p2/2q3pb/2p1Pb1p/3p1PPP/1P6/PBPQ1N2/2K3RR b - - 0 22'), 'c6f3'),
      'g2g4',
      750,
    )
    expect(first.grade).toBe('Brilliant')
    expect(first.offer?.pv[0]).toBe('g4f5')
    const later = await evaluate(
      play(new Chess('3r1rk1/pp3pb1/2q3p1/2p1PbPp/3p1P1P/1P1N4/PBPQ4/2K1R2R b - - 4 25'), 'c6f3'),
      'g1e1',
      750,
    )
    expect(later.grade).not.toBe('Brilliant')
    expect(later.actual.pv[1]).toBe('d3c5')
  } finally {
    e.stop()
    rmSync(dir, { recursive: true, force: true })
  }
}, 30000)
