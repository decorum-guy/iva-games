import { indexIn, isRecord, optionalSquare } from './lesson-history'

// Short chess studies have a fixed line, except for the player's final
// promotion. Replay that line through the variant instead of saving a board.
type Move = { from: number; to: number; promotion?: number }
type Target = Move & { promote: boolean; blocked: boolean }
export type StudyFrame = {
  index: number
  step: number
  promoted?: number
  selected?: number
  promotion?: Move[]
  inspected?: Move
  attemptedForbidden?: boolean
  inspectPair?: number
  inspectedSquare?: number
  kingMap?: boolean
  rotate?: boolean
  invalid?: boolean
  hint?: boolean
}
export const firstStudy: StudyFrame = { index: 0, step: 0 }

export function studyTarget(text: string, square: (name: string) => number, blocked = false): Target {
  return { from: square(text.slice(0, 2)), to: square(text.slice(2, 4)), promote: text.length === 5, blocked }
}

export function replayStudy<T>(
  lines: Target[][], frame: StudyFrame, start: (index: number) => T, apply: (lesson: T, move: Move) => T,
) {
  let value = start(frame.index)
  for (const {from, to, promote} of lines[frame.index].slice(0, frame.step)) {
    value = apply(value, promote ? {from, to, promotion: frame.promoted} : {from, to})
  }
  return value
}

const isChoice = (kind: unknown) => indexIn(kind, 6) && kind >= 2
export function restoreStudy(lines: Target[][], raw: unknown): StudyFrame | null {
  if (!isRecord(raw) || !indexIn(raw.index, lines.length) || !indexIn(raw.step, lines[raw.index].length + 1)) return null
  const { index, step } = raw
  const line = lines[index]
  const target = line[step]
  if (line[step - 1]?.promote ? !isChoice(raw.promoted) : raw.promoted !== undefined) return null
  if (!optionalSquare(raw.selected) || (raw.selected !== undefined && raw.selected !== target?.from)) return null
  if (!optionalSquare(raw.inspectPair) || !optionalSquare(raw.inspectedSquare) ||
      [raw.attemptedForbidden, raw.kingMap, raw.rotate, raw.invalid, raw.hint].some(v => v !== undefined && typeof v !== 'boolean')) return null
  if (raw.inspected !== undefined && (!target?.blocked || !isRecord(raw.inspected) ||
    raw.inspected.from !== target.from || raw.inspected.to !== target.to || raw.selected !== target.from)) return null
  if (raw.attemptedForbidden && !raw.inspected) return null
  if (raw.promotion !== undefined) {
    if (!target?.promote || raw.selected !== target.from || !Array.isArray(raw.promotion) || raw.promotion.length !== 4 ||
      !raw.promotion.every(m => isRecord(m) && m.from === target.from && m.to === target.to && isChoice(m.promotion)) ||
      new Set(raw.promotion.map(m => m.promotion)).size !== 4) return null
  }
  return raw as StudyFrame
}
