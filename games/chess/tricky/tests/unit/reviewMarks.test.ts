import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Chess } from 'chess.js'
import { it, expect } from 'vitest'
import { MoveVerdict } from '../../src/MoveMark'
import { Board } from '../../src/ui'
import { grades, type Grade, type Assessment } from '../../src/review'

const line = { cp: 10, depth: 8, pv: ['e2e4'] }
function verdict(grade: Grade, trap = false) {
  const row: Assessment = { grade, actual: line, best: line, loss: 0, deep: true }
  if (trap) row.trap = { motif: 'line', level: 2, confidence: 1, defences: [line], bait: line }
  return createElement(MoveVerdict, { row })
}
function render(props: Partial<ComponentProps<typeof Board>> = {}) {
  const b = new Chess()
  b.move('e4')
  return renderToStaticMarkup(
    createElement(Board, {
      bottom: 'white',
      fen: b.fen(),
      last: 'e2e4',
      moveNote: { label: 'Зевок', icon: verdict('Blunder') },
      ...props,
    }),
  )
}

it('gives every grade its own vector sign, including all grades combined with a trap', () => {
  const marks = (g: Grade, hasTrap: boolean) =>
    Array.from(renderToStaticMarkup(verdict(g, hasTrap)).matchAll(/data-mark="(\w+)"/g), (m) => m[1])
  for (const grade of grades) {
    expect(marks(grade, false)).toEqual([grade])
    expect(marks(grade, true)).toEqual(
      ['Good', 'Excellent', 'Best'].includes(grade) ? ['Tricky'] : [grade, 'Tricky'],
    )
  }
})

it('attaches a single verdict to the destination on either side of the board', () => {
  for (const bottom of ['white', 'black'] as const) {
    const buttons = render({ bottom })
      .split('</button>')
      .filter((s) => s.includes('data-mark='))
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toContain('data-sq="e4"')
    expect(buttons[0]).toContain('data-mark="Blunder"')
    expect(buttons[0]).toContain('пешка · Зевок')
  }
})

it('handles promotion and castling without marking the rook or the starting square', () => {
  for (const [fen, last, square] of [
    ['7Q/8/8/8/8/8/8/k5K1 b - - 0 1', 'h7h8q', 'h8'],
    ['4k3/8/8/8/8/8/8/5RK1 b - - 1 1', 'e1g1', 'g1'],
  ]) {
    const mark = render({ fen, last })
      .split('</button>')
      .find((s) => s.includes('data-mark='))
    expect(mark).toContain('data-sq="' + square + '"')
  }
})

it('does not show an evaluation on an interactive board, a pending move or a starting position', () => {
  for (const props of [{ action: () => {} }, { moveNote: undefined }, { last: undefined }]) {
    const markup = render(props)
    expect(markup).not.toContain('data-mark')
    expect(markup).not.toContain('Зевок')
  }
})
