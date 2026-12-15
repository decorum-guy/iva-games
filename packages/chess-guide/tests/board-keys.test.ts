import { expect, it } from 'vitest'
import { adjacentCell } from '../src/board-keys'

it('stays on the same board row or file at all four edges', () => {
  for (let at = 0; at < 64; at++) {
    const row = Math.floor(at / 8), col = at % 8
    expect(adjacentCell(at, 'ArrowLeft')).toBe(row * 8 + Math.max(col - 1, 0))
    expect(adjacentCell(at, 'ArrowRight')).toBe(row * 8 + Math.min(col + 1, 7))
    expect(adjacentCell(at, 'ArrowUp')).toBe(Math.max(0, row - 1) * 8 + col)
    expect(adjacentCell(at, 'ArrowDown')).toBe(Math.min(7, row + 1) * 8 + col)
    expect(adjacentCell(at, 'Home')).toBe(row * 8)
    expect(adjacentCell(at, 'End')).toBe(row * 8 + 7)
    expect(adjacentCell(at, 'Home', true)).toBe(0)
    expect(adjacentCell(at, 'End', true)).toBe(63)
  }
  for (const key of ['Enter', 'Tab', ' ', 'Escape']) expect(adjacentCell(11, key)).toBeNull()
})
