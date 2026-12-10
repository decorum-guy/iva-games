// Additional matched positions prompted by the lower availability of knights
// as targets. Each side receives identical pawns/reflected starting squares.
import { Bishop, King, Knight, Pawn, Rook } from '@chess-2/engine-sdk/geometry'
import { create,positionFrom } from '../src/core/rules.ts'
import { playPosition } from './balance-runner.ts'

export const plan = {
  series:{main:{pairs:16,nodes:128},deep:{pairs:16,nodes:512}}, level:4,maxDepth:4,limit:400,
  design:'2 pawn structures × knight army colour × 4 seed pairs × 2 policy legs × 2 budgets; knight and bishop each occupy the same start square in reciprocal games',
}
type Series = keyof typeof plan.series
export function describeStart(series:Series,pair:number) {
  const structure = pair % 2, knightWhite = (Math.floor(pair/2)%2)===0
  const pawns:Record<string,number> = structure===0
    ? {a3:Pawn,d4:Pawn,h2:Pawn,a6:-Pawn,d5:-Pawn,h7:-Pawn}
    : {a2:Pawn,b2:Pawn,f2:Pawn,g2:Pawn,h2:Pawn,a7:-Pawn,b7:-Pawn,f7:-Pawn,g7:-Pawn,h7:-Pawn}
  const pieces:Record<string,number> = {...pawns, g1:King, g8:-King, c3:knightWhite?Knight:Bishop, c6:knightWhite?-Bishop:-Knight}
  if (structure===1) { pieces.a1=Rook; pieces.a8=-Rook }
  return {series,pair,structure,knightWhite,pieces,seedPair:Math.floor(pair/4)}
}
export function playGame(series:Series,pair:number,leg:number) {
  const {structure,knightWhite,pieces,seedPair}=describeStart(series,pair)
  const result=playPosition(create(positionFrom(pieces)),series,seedPair,leg,'minor-control','',plan.limit)
  return {...result,pair,structure,knightWhite}
}
export const pairedControls = () => []
export function variantReport(games: ReturnType<typeof playGame>[]) {
  const splits: Record<string,Record<string,number>> = {}
  for(const g of games) {
    const knightSide=g.knightWhite?'white':'black'
    const knightPolicy=g.knightWhite?g.whitePolicy:(g.whitePolicy==='balanced'?'activity':'balanced')
    const result=g.outcome==='draw'||g.outcome==='limit'?g.outcome:g.outcome===knightSide?'knight':'bishop'
    for(const key of [g.series,g.series+'/structure-'+g.structure,g.series+'/'+knightPolicy]) {
      const row=splits[key]??={}
      row[result]=(row[result]??0)+1
    }
  }
  return splits
}
