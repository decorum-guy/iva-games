import { runPairedSeries } from '../../../../scripts/chess-paired-series.mjs'

const permits = ['permits', 'permit-confirm'].includes(process.env.DIPLOMAT_STUDY ?? '')
const rules = permits ? 'right-of-passage@3/@4' : 'right-of-passage@3'
await runPairedSeries('right-of-passage', rules, 'diplomacy-balance')
