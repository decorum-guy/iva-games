import { useState, type KeyboardEvent } from 'react'

// Work in display order. Both colours see the same arrow directions, including
// after a flip. Home and End go to the edge of this rank, or the whole board.
export function adjacentCell(at: number, key: string, wholeBoard = false) {
  const file = at % 8
  const start = at - file
  switch (key) {
    case 'ArrowLeft': return file === 0 ? at : at - 1
    case 'ArrowRight': return file === 7 ? at : at + 1
    case 'ArrowUp': return at < 8 ? at : at - 8
    case 'ArrowDown': return at >= 56 ? at : at + 8
    case 'Home': return wholeBoard ? 0 : start
    case 'End': return wholeBoard ? 63 : start + 7
    default: return null
  }
}

// The 64 cells are direct siblings. A single Tab stop leaves the commands and
// lesson controls in easy reach. Native buttons still handle Enter and Space.
export function useSquareKeys(flipped: boolean) {
  const [last, remember] = useState<string>()
  const entry = last ?? (flipped ? 'h8' : 'a1')
  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const cell = event.currentTarget
    const cells = cell.parentElement?.querySelectorAll<HTMLButtonElement>(':scope > button[data-square]')
    if (cells?.length !== 64) return
    const at = Array.from(cells).indexOf(cell)
    const next = adjacentCell(at, event.key, event.ctrlKey || event.metaKey)
    if (next === null) return
    event.preventDefault()
    cells[next].focus({ preventScroll: true })
  }
  return (square: string) => ({
    tabIndex: entry === square ? 0 : -1,
    onFocus: () => remember(square),
    onKeyDown: navigate,
  })
}
