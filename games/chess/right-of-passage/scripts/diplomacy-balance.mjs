import { runPairedSeries } from '../../../../scripts/chess-paired-series.mjs'

const rules = process.env.DIPLOMAT_STUDY === 'permits' ? 'right-of-passage@3/@4' : 'right-of-passage@3'
await runPairedSeries('right-of-passage', rules, 'diplomacy-balance')
