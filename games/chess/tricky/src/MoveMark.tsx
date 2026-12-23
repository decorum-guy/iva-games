import { memo } from 'react'
import type { Assessment, Grade } from './review.ts'

export type Mark = Grade | 'Tricky'

// The four-point sparkle matches the compass rose on the pieces. The five-point
// star is reserved for Best. All signs are paths so small sizes don't depend on fonts.
const bang =
  'M-2.8-9Q-2.8-11 0-11T2.8-9L1.9 2Q1.8 3.5 0 3.5T-1.9 2ZM-2.8 8a2.8 2.8 0 1 0 5.6 0 2.8 2.8 0 1 0-5.6 0'
const question =
  'M-6.1-6.6C-5.9-9.4-3.1-11.2.1-11.2 4.1-11.2 6.4-9 6.4-5.6 6.4-.8 2 .3 2 2.5Q2 3.7 0 3.7T-2.2 2.4C-2.2-1.7 1.6-2.2 1.6-5.5Q1.6-7.3 0-7.3T-1.9-5.4Q-2.1-4.3-3.3-4.6L-5.3-5.2Q-6.3-5.4-6.1-6.6ZM-2.7 8.1a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0'
const sparkle = 'M0-12C1.8-3.7 3.7-1.8 12 0 3.7 1.8 1.8 3.7 0 12-1.8 3.7-3.7 1.8-12 0-3.7-1.8-1.8-3.7 0-12Z'
const symbols = {
  Brilliant: (
    <>
      <path d={bang} transform="translate(-4.5 0)" />
      <path d={bang} transform="translate(4.5 0)" />
    </>
  ),
  Great: <path d={bang} transform="scale(1.13)" />,
  Best: <path d="M0-12 3.75-4.05 12.35-3 6 3.15 7.65 11.6 0 7.35-7.65 11.6-6 3.15-12.35-3-3.75-4.05Z" />,
  Excellent: (
    <path d="M-12-1Q-12-2-11-2H-8V10H-11Q-12 10-12 9ZM-5.5-2C-2.2-4 .2-7 .5-11.6 4.5-12.4 5.1-8 3.6-3.4H9C11.3-3.4 12.5-1.6 12 1L10 8Q9.25 10.5 6 10.5H-1L-5.5 9.5Z" />
  ),
  Good: <path d="M-10-.2-3.2 6.8 10-7.5" stroke="currentColor" fill="none" strokeWidth="5.4" />,
  Inaccuracy: (
    <>
      <path d={question} transform="translate(-4.3 0)" />
      <path d={bang} transform="translate(7.5 0)" />
    </>
  ),
  Mistake: <path d={question} transform="scale(1.14)" />,
  Miss: <path d="M-7.8-7.8 7.8 7.8M-7.8 7.8 7.8-7.8" stroke="currentColor" strokeWidth="5.3" />,
  Blunder: (
    <>
      <path d={question} transform="translate(-6.3 0) scale(.9 1)" />
      <path d={question} transform="translate(6.3 0) scale(.9 1)" />
    </>
  ),
  Tricky: (
    <>
      <path d={sparkle} transform="translate(-1.3 1) scale(1.07)" />
      <path d={sparkle} transform="translate(7.5 -8) scale(.38)" />
    </>
  ),
}

// Keep a single star for an ordinary trap. Retain the tactical verdict on
// exceptional moves – in particular a sacrifice can be both Brilliant and Tricky.
export const MoveVerdict = memo(function MoveVerdict({ row }: { row: Assessment }) {
  const ordinary = row.grade === 'Good' || row.grade === 'Excellent' || row.grade === 'Best'
  if (!row.trap) return <MoveMark kind={row.grade} />
  if (ordinary) return <MoveMark kind="Tricky" />
  return (
    <>
      <MoveMark kind={row.grade} />
      <MoveMark kind="Tricky" />
    </>
  )
})

export function MoveMark({ kind }: { kind: Mark }) {
  return (
    <svg
      className={'moveMark ' + kind}
      data-mark={kind}
      aria-hidden="true"
      viewBox="-20 -20 40 40"
      focusable="false"
    >
      <circle r="19" fill="var(--enamel)" stroke="var(--rim)" strokeWidth="2" />
      <path d="M-17 4Q0 26 17 4A17.46 17.46 0 0 1-17 4Z" fill="#12112b" opacity=".18" />
      <path
        d="M-13-10Q-3-21 10-13"
        stroke="white"
        opacity=".28"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
      <g fill="currentColor" strokeLinejoin="round" strokeLinecap="round" transform="translate(0 -.5)">
        {symbols[kind]}
      </g>
    </svg>
  )
}
