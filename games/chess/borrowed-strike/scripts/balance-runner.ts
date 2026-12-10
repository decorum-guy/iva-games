import { Bishop, King, Knight, Pawn, Queen, Rook, checked, file, legalMoves as orthodox, notation, opposite, rank, sign } from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'
import { apply, borrowed, capturedAt, create, isOfficer, moves, positionFrom } from '../src/core/rules.ts'
import type { State } from '../src/core/rules.ts'
import { searchBorrowedStrike } from '../src/core/engine.ts'

const seedsStart = 126212, policies = ['balanced','activity'] as const
const openings = [
  { id: 'scandinavian', line: 'e2e4 d7d5 e4d5 d8d5' },
  { id: 'scandinavian-trap', line: 'e2e4 d7d5 e4d5 d8d5 g1f3 b8c6' },
  { id: 'italian', line: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6' },
  { id: 'queens-gambit', line: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6' },
]
export const plan = {
  series: {main:{pairs:96,nodes:128}, deep:{pairs:16,nodes:512}, targeted:{pairs:16,nodes:128}, targetedDeep:{pairs:16,nodes:512}},
  maxDepth:4, level:4, limit:200, earlyPlies:16, seed:seedsStart, policies, openings,
}
type Series = keyof typeof plan.series
type Counts = Record<string,number>
const typeName = ['empty','pawn','knight','bishop','rook','queen','king']
const inc = (c:Counts, k:string, n=1) => { c[k] = (c[k] ?? 0) + n }
const lineKey = (m: Move) => m.from * 512 + m.to * 8 + (m.promotion ?? 0)
function seedFor(base:number, turn:number) {
  let bits = (base + Math.imul(turn,0x9e3779b9)) >>> 0
  bits = Math.imul(bits ^ (bits >>> 16),0x85ebca6b)
  bits = Math.imul(bits ^ (bits >>> 13),0xc2b2ae35)
  return (bits ^ (bits >>> 16)) >>> 0
}
export function describeStart(series:Series, pair:number) {
  const opening = series.startsWith('targeted') ? openings[pair % openings.length] : {id:'free',line:''}
  return {series, pair, ...opening}
}
function start(line:string) {
  let state = create()
  for (const step of line.split(' ').filter(Boolean)) {
    const move = moves(state).find(m => notation(m) === step)
    if (!move || !orthodox(state.position).some(m => notation(m) === step)) throw Error('Invalid ordinary opening ' + step)
    state = apply(state, {kind:'move',move})
  }
  return state
}
function decision(state:State, series:Series, leg:number, seeds:number[]) {
  const index = Number(state.position.turn === 'black') ^ leg, budget = plan.series[series].nodes
  const result = searchBorrowedStrike(state, plan.level, {
    seed:seedFor(seeds[index], Math.floor(state.ply/2)+1), policy:policies[index],
    maxDepth:plan.maxDepth, nodeLimit:budget, timeLimitMs:Infinity, now:() => 0,
  })
  if (!result.action || result.diagnostics.stopReason === 'deadline' || result.diagnostics.nodes > budget) throw Error('Invalid search decision')
  return {move:result.action, depth:result.diagnostics.depth, nodes:result.diagnostics.nodes}
}
const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
function countScreens(pos:Position,c:Counts) {
  const friendly = sign(pos.turn)
  for (let at=0; at<64; at++) {
    const victim = -friendly * pos.board[at]
    if (victim !== Bishop && victim !== Rook && victim !== Queen) continue
    for (const [dx,dy] of directions) {
      const diagonal = dx !== 0 && dy !== 0
      if ((victim === Rook && diagonal) || (victim === Bishop && !diagonal)) continue
      let screen = 0
      for (let x=file(at)+dx,y=rank(at)+dy; x>=0 && x<8 && y>=0 && y<8; x+=dx,y+=dy) {
        const piece = pos.board[y*8+x]
        if (!piece) continue
        if (!screen && Math.abs(piece) === Pawn) { screen = piece; continue }
        if (screen && piece*friendly > 0 && isOfficer(piece)) {
          inc(c,'screen.' + typeName[victim])
          inc(c,'screen.' + (screen*friendly < 0 ? 'defenderPawn' : 'attackerPawn'))
        }
        break
      }
    }
  }
}

function observe(state:State, legal:Move[], choice:Move, c:Counts, first:{ queen?:Side, nonordinary?:number }) {
  const pos = state.position, normal = orthodox(pos)
  const ordinaryKeys = new Set(normal.map(lineKey)), inCheck = checked(pos)
  const seen = new Set<string>(), targets = new Set<number>()
  let specialAnswer = false
  for (const m of legal) {
    const victim = Math.abs(pos.board[capturedAt(pos,m)])
    if (!victim) continue
    const pair = typeName[Math.abs(pos.board[m.from])] + '.' + typeName[victim]
    if (!seen.has(pair)) { seen.add(pair); inc(c,'offered.' + pair) }
    targets.add(victim)
    if (!ordinaryKeys.has(lineKey(m))) specialAnswer = true
  }
  for (const kind of [Knight,Queen,Pawn]) {
    const key = typeName[kind]
    if (targets.has(kind)) inc(c,'available.' + key)
    if (normal.some(m=>Math.abs(pos.board[capturedAt(pos,m)])===kind)) inc(c,'ordinaryAvailable.'+key)
    if (pos.board.includes(-sign(pos.turn)*kind)) inc(c,'alive.'+key)
  }
  countScreens(pos,c)
  if (inCheck) { inc(c,'inCheck'); if (specialAnswer) inc(c,'canAnswerWithNewCapture') }
  const who = Math.abs(pos.board[choice.from]), victim = Math.abs(pos.board[capturedAt(pos,choice)])
  if (!victim) return
  inc(c,'taken.' + typeName[who] + '.' + typeName[victim])
  if (borrowed(pos,choice)) {
    inc(c,'officerTakesOfficer')
    if (inCheck) inc(c,'borrowedCheckReplies')
    if (!ordinaryKeys.has(lineKey(choice))) {
      inc(c,'newGeometry')
      if (inCheck) inc(c,'newGeometryCheckReplies')
      if (state.ply < plan.earlyPlies) inc(c,'earlyNewGeometry')
      first.nonordinary ??= state.ply+1
    }
  }
  if (victim === Queen && state.ply < plan.earlyPlies) {
    inc(c,'earlyQueenLost')
    const loser = opposite(pos.turn)
    first.queen ??= loser
    if (!ordinaryKeys.has(lineKey(choice))) inc(c,'earlyQueenLostNewGeometry')
  }
}
export function playGame(series:Series, pair:number, leg:number) {
  const opening = describeStart(series,pair)
  return playPosition(start(opening.line), series, pair, leg, opening.id, opening.line, plan.limit)
}

export function playPosition(initial:State, series:Series, pair:number, leg:number, id:string, prefix:string, limit:number) {
  const seeds = [seedsStart+2*pair,seedsStart+2*pair+1]
  let state = initial
  const tape:ReturnType<typeof decision>[] = []
  while (!state.end && state.ply < limit) {
    const turn = decision(state,series,leg,seeds)
    tape.push(turn)
    state = apply(state,{kind:'move',move:turn.move})
  }
  let replay = structuredClone(initial), nodes = 0
  const counts:Counts = {}, depths:Counts = {}, first:{queen?:Side,nonordinary?:number}={}
  for (const {move,depth,nodes:used} of tape) {
    const legal = moves(replay)
    if (replay.end || !legal.some(m=>lineKey(m)===lineKey(move))) throw Error('Illegal recorded action')
    observe(replay,legal,move,counts,first)
    replay = apply(replay,{kind:'move',move})
    nodes+=used
    inc(depths,String(depth))
  }
  if (JSON.stringify(state)!==JSON.stringify(replay)) throw Error('Replay diverged')
  const outcome = state.end?.winner ?? (state.end ? 'draw' : 'limit')
  return {series,pair,leg,opening:id,prefix,seeds,whitePolicy:policies[leg],plies:state.ply,
    outcome,reason:state.end?.reason ?? 'limit',counts,depths,nodes,first,tape,replayed:true}
}
type Game=ReturnType<typeof playGame>
// Diagnose whether the preselected Scandinavian trap is forced. Test every
// defence one ply before ...Nc6 while leaving the variant rules untouched.
function openingDefenses() {
  const pos = start('e2e4 d7d5 e4d5 d8d5 g1f3').position
  const rows = []
  for (const reflected of [false,true]) {
    const position:Position = reflected ? { ...pos, board:pos.board.map((_,at) => -pos.board[at^56]),
      turn:opposite(pos.turn), ep:-1 } : pos
    const state = create(position), legal = moves(state)
    const escapes = new Set(legal.filter(move => {
      const after = apply(state,{kind:'move',move})
      return !moves(after).some(reply => Math.abs(after.position.board[capturedAt(after.position,reply)]) === Queen)
    }).map(notation))
    for (const budget of [128,512,8192]) for (const policy of policies) {
      const { action,diagnostics } = searchBorrowedStrike(state,budget===8192?10:4,{
        policy,seed:plan.seed,maxDepth:budget===8192?5:plan.maxDepth,nodeLimit:budget,timeLimitMs:Infinity,now:()=>0,
      })
      if (!action) throw Error('Missing opening defence')
      rows.push({reflected,policy,budget,depth:diagnostics.depth,legal:legal.length,escapes:[...escapes],
        reply:notation(action),savesQueen:escapes.has(notation(action))})
    }
  }
  return rows
}
function earlyQueenDefenses(games: Game[]) {
  const cases = []
  for (const g of games.filter(g => !!g.first.queen && !g.series.startsWith('targeted'))) {
    let state = start(g.prefix), beforeDefense = state
    for (const turn of g.tape.slice(0,plan.earlyPlies)) {
      if (Math.abs(state.position.board[capturedAt(state.position,turn.move)]) === Queen) {
        const responses = moves(beforeDefense)
        const escapes = new Set(responses.filter(reply => {
          const next = apply(beforeDefense, {kind:'move',move:reply})
          return !moves(next).some(move => Math.abs(next.position.board[capturedAt(next.position,move)]) === Queen)
        }).map(notation))
        const choices = policies.map(policy => {
          const {action,diagnostics}=searchBorrowedStrike(beforeDefense,10,{
            policy,seed:plan.seed,maxDepth:5,nodeLimit:8192,timeLimitMs:Infinity,now:()=>0,
          })
          if (!action) throw Error('Missing reply in free opening')
          return {policy,reply:notation(action),savesQueen:escapes.has(notation(action)),depth:diagnostics.depth}
        })
        cases.push({series:g.series,pair:g.pair,leg:g.leg,ply:state.ply+1,
          prefix:g.tape.slice(0,beforeDefense.ply).map(t=>notation(t.move)),
          actualDefense:notation(g.tape[beforeDefense.ply].move),capture:notation(turn.move),
          legal:responses.length,escapes:[...escapes],choices})
        break
      }
      beforeDefense=state
      state=apply(state,{kind:'move',move:turn.move})
    }
  }
  return cases
}
export function variantReport(games:Game[]) {
  const openings:Record<string,Counts>={}, earlyQueen:Record<string,Counts>={}, matched: Record<string,Counts>={}
  for(const g of games) {
    const row=openings[g.series+'/'+g.opening]??={}
    inc(row,'games'); inc(row,g.outcome)
    if(g.first.nonordinary && g.first.nonordinary<=plan.earlyPlies) inc(row,'earlyNewCaptureGames')
    if(g.first.queen) {
      inc(row,'earlyQueenGames')
      const q=earlyQueen[g.series]??={}
      inc(q,g.outcome===g.first.queen?'loserWon':g.outcome==='draw'||g.outcome==='limit'?g.outcome:'loserLost')
    }
    if(g.pair<16) inc(matched[g.series]??={},g.outcome)
  }
  return {openings,earlyQueen,matched,openingDefenses:openingDefenses(),earlyQueenDefenses:earlyQueenDefenses(games)}
}
export function pairedControls() {
  const studied = [
    {id:'rook-bishop',pos:positionFrom({g1:King,d4:Rook,f8:-King,f6:-Bishop}), target:'d4f6'},
    {id:'replace-bishop-knight',pos:positionFrom({g1:King,d4:Rook,f8:-King,f6:-Knight}), target:'d4f6'},
    {id:'replace-bishop-pawn',pos:positionFrom({g1:King,d4:Rook,f8:-King,f6:-Pawn}), target:'d4f6'},
    {id:'pawn-screens-bishop',pos:positionFrom({g1:King,d4:Rook,f8:-King,f6:-Bishop,e5:-Pawn}), target:'d4f6'},
    {id:'knight-takes-queen',pos:positionFrom({h1:King,b5:Knight,h8:-King,d7:-Queen,f8:-Rook}), target:'b5d7'},
    {id:'rook-takes-knight',pos:positionFrom({h1:King,d7:Knight,h8:-King,f8:-Rook},'black'), target:'f8d7'},
    {id:'knight-escapes-check',pos:positionFrom({e1:King,a8:Knight,h7:-King,e8:-Rook}), target:'a8e8'},
    {id:'scandinavian-knight',pos:start(openings[1].line).position, target:'f3d5'},
  ]
  const rows=[]
  for(const study of studied) for(const reflect of [false,true]) {
    const p=study.pos
    const pos = reflect ? {...p,board:p.board.map((_,at)=>-p.board[at^56]), turn:opposite(p.turn),
      castle:((p.castle&3)<<2)|((p.castle&12)>>2), ep:p.ep<0?-1:p.ep^56} : p
    const state=create(pos), target=reflect?study.target.replace(/[1-8]/g,r=>String(9-Number(r))):study.target
    const legal=moves(state).find(m=>notation(m)===target)
    for(const policy of policies) for(const budget of [plan.series.main.nodes,plan.series.deep.nodes]) {
      const result=searchBorrowedStrike(state,plan.level,{policy,seed:plan.seed,maxDepth:plan.maxDepth,
        nodeLimit:budget,timeLimitMs:Infinity,now:()=>0})
      if(!result.action) throw Error('Missing tactical action')
      rows.push({study:study.id,reflect,target,allowed:!!legal,checkAfterTarget:!!legal&&checked(apply(state,{kind:'move',move:legal}).position),
        actual:notation(result.action), picked:notation(result.action)===target, depth:result.diagnostics.depth, policy,budget})
    }
  }
  return rows
}
export function extendStop(g:Game) {
  let state=start(g.prefix)
  for(const t of g.tape) state=apply(state,{kind:'move',move:t.move})
  const tail=[]
  while(!state.end && state.ply<400) {
    const t=decision(state,g.series,g.leg,g.seeds)
    tail.push(t)
    state=apply(state,{kind:'move',move:t.move})
  }
  let replay=start(g.prefix)
  for(const {move} of [...g.tape,...tail]) {
    if(!moves(replay).some(m=>lineKey(m)===lineKey(move))) throw Error('Invalid extended move')
    replay=apply(replay,{kind:'move',move})
  }
  if(JSON.stringify(replay)!==JSON.stringify(state)) throw Error('Extended replay diverged')
  return {series:g.series,pair:g.pair,leg:g.leg,tail,plies:state.ply,replayed:true,
    outcome:state.end?.winner??(state.end?'draw':'limit'),reason:state.end?.reason??'limit'}
}
