import { expect, it } from 'vitest'
import { Pawn, Rook, checked, sameMove, square, type Move } from '@chess-2/engine-sdk/geometry'
import { exercises, lessonState, restoreProgress, practiceLimit, legacyFrames, restoreFrame, studyLines, practiceMove } from '../src/ui/lesson'
import { instantReplies } from '../src/ui/queue'
import { apply, moves, office, score } from '../src/core/rules'

it('teaches only legal moves, replies and recoverable positions', () => {
  for (const [index, e] of exercises.entries()) {
    const start = e.start()
    expect(checked(start.position, start.position.turn === 'white' ? 'black' : 'white'), e.title[0]).toBe(false)
    expect(moves(start).some(m => sameMove(m,e.player)), e.title[0]).toBe(true)
    const s = lessonState({index, phase:'done'})
    expect(s.ply - start.ply).toBe(e.reply ? 2 : 1)
    expect(restoreProgress({index,phase:'done'})).toEqual({index,phase:'done'})
  }
  expect(restoreProgress({index:-1,phase:'move'})).toBeNull()
  expect(restoreProgress({index:2,phase:'reply'})).toBeNull()
  expect(lessonState({index:1,phase:'reply'}).pending).toEqual([square('f5')])
  expect(score(lessonState({index:1,phase:'done'}),'white')).toBe(1)
  expect(lessonState({index:2,phase:'done'}).filled).toHaveLength(0)
  expect(lessonState({index:3,phase:'done'}).history[0].transfer).toBe('swap')
  expect(lessonState({index:4,phase:'done'}).history.at(-1)?.instant).toBe(true)
  expect(lessonState({index:5,phase:'done'}).queue).toBe(square('c5'))
  expect(lessonState({index:6,phase:'done'}).end).toEqual({winner:'white',reason:'plan'})
})
it('sponsorship is opt-in and does not give the front pawn a travel permit', () => {
  const s = exercises[5].start()
  const action = {kind:'move' as const,move: exercises[5].player}
  expect(apply({...s,profile:'standard'},action,'white').pending).toEqual([])
  const filed = apply(s,action,'white')
  expect(filed.pending).toEqual([square('c5')])
  expect(filed.files[square('c5')]).toBeUndefined()
})

it('compares capturing the sponsor with giving up an instant second contract', () => {
  const defence = lessonState({index:5,phase:'alternative'})
  expect(defence.history.at(-1)?.blocked).toEqual([square('c5')])
  expect(instantReplies(defence)).toEqual([])
  expect(score(defence,'white')).toBe(1)
  expect(instantReplies(lessonState({index:5,phase:'done'}))).toEqual([exercises[6].player])
  expect(instantReplies(exercises[4].start())).toEqual([exercises[4].player])
  expect(restoreProgress({index:3,phase:'alternative'})).toBeNull()
  const lateBishop = lessonState({index:0,phase:'alternative'})
  const latePawn = lessonState({index:0,phase:'reply'})
  expect(lateBishop.position.board).toEqual(latePawn.position.board)
  expect(lateBishop.files[square('e5')]).toBeUndefined()
  expect(latePawn.files[square('e5')]).toBeTruthy()
  const rook = lessonState({index:4,phase:'alternative'})
  expect(rook.queue).toBeNull()
  expect(rook.filled).toEqual([])
})

const line = (s:string):Move[] => s.split(' ').map(m=>({from:square(m.slice(0,2)),to:square(m.slice(2))}))
it('practice rewards moving the pawn under the bishop, not the reverse order', () => {
  const practice = (s:string) => lessonState({index:6,phase:'practice',turns:line(s)})
  expect(practice('d2d3 b2b4 c1d2').files[square('b4')]).toBeUndefined()
  expect(practice('d2d3 c1d2 b2b4').files[square('b4')]).toBeTruthy()
  const turns = line('d2d3 c1e3 f2f4 f4f5 g2g3 f1g2 g1h3 e1g1')
  const saved = {index:6,phase:'practice',turns} as const
  expect(restoreProgress(saved)).toEqual(saved)
  expect(lessonState(saved).filled).toEqual([square('f5')])
  for (const invalid of [[null],line('e2e5'),[...turns,...line('a2a3')],Array(practiceLimit+1).fill(turns[0])]) {
    expect(restoreProgress({...saved,turns:invalid})).toBeNull()
  }
})

it('keeps the pawn as the applicant when the filing desk changes from f1 to a5', () => {
  const filing = lessonState({index:1,phase:'reply'})
  const defence = lessonState({index:2,phase:'move'})
  for (const [state, desk] of [[filing,'f1'], [defence,'a5']] as const) {
    expect(state.position.board[square('f5')]).toBe(Pawn)
    expect(state.position.board[square(desk)]).toBe(Rook)
    expect(state.pending).toEqual([square('f5')])
    expect(office(state,square('f5'),'white')).toBe('rook')
    expect(score(state,'white')).toBe(0)
  }
  expect(exercises[1].consequence?.[0]).toMatch(/ладья приняла заявление на f5/i)
  expect(exercises[1].consequence?.[1]).toMatch(/rook accepted the application for f5/i)
  expect(exercises[2].prompt[0]).toMatch(/ладья.*a5.*приняла заявление с f5/i)
  expect(exercises[2].prompt[1]).toMatch(/f5 pawn applied through the rook on a5/i)
})

it('separates answering check from interrupting an application', () => {
  const request = lessonState({index:2,phase:'move'})
  const king = lessonState({index:2,phase:'alternative'})
  const knight = lessonState({index:2,phase:'done'})
  expect(checked(request.position)).toBe(true)
  expect(request.pending).toEqual([square('f5')])
  expect(studyLines({index:2,phase:'move'})).toContainEqual([square('c3'),square('g7')])
  for (const result of [king, knight]) expect(checked(result.position,'black')).toBe(false)
  expect(score(king,'white')).toBe(1)
  expect(knight.history[0].blocked).toEqual([square('f5')])
  expect(score(knight,'white')).toBe(0)
})

it('shows how the queue starts, expires and differs from a fresh filing', () => {
  const before = lessonState({index:4,phase:'capture'})
  const capture = apply(before,{kind:'move',move:line('f8f5')[0]},'black')
  const queue = exercises[4].start()
  expect(capture).toEqual(queue)
  const wait = lessonState({index:4,phase:'delay'})
  expect(wait.queue).toBeNull()
  expect(wait.position.turn).toBe('black')
  const reply = lessonState({index:4,phase:'delayedReply'})
  expect(reply).toEqual(apply(wait,{kind:'move',move:line('h8g8')[0]},'black'))
  expect(reply.pending).toEqual([])
  expect(restoreProgress({index:4,phase:'delayedReply'})).toBeTruthy()
  const late = lessonState({index:4,phase:'late'})
  expect(late).toEqual(apply(reply,{kind:'move',move:line('e4f5')[0]},'white'))
  expect(late.pending).toEqual([square('f5')])
  expect(late.filled).toEqual([])
})

it('uses the same position in both modes and offers all three sponsor replies', () => {
  const normal = lessonState({index:5,phase:'done',profile:'standard'})
  const sponsor = lessonState({index:5,phase:'reply',profile:'sponsor'})
  expect(normal.position).toEqual(sponsor.position)
  expect(normal.pending).toEqual([])
  expect(sponsor.pending).toEqual([square('c5')])
  expect(lessonState({index:5,phase:'quiet'}).end?.winner).toBe('white')
  expect(lessonState({index:0,phase:'done'})).toEqual(exercises[1].start())
  expect(lessonState({index:5,phase:'done'})).toEqual(exercises[6].start())
  expect(lessonState({index:5,phase:'alternative'}).queue).toBeNull()
})

it('persists both halves of a practice turn without changing mode or accepting corrupt checkpoints', () => {
  const reply=practiceMove({index:6,phase:'practice',turns:[],profile:'sponsor'},line('d2d3')[0])
  expect(reply.phase).toBe('respond')
  expect(lessonState(reply).position.turn).toBe('black')
  expect(lessonState(reply).profile).toBe('sponsor')
  expect(restoreFrame({ stage:reply })?.stage).toEqual(reply)
  const legacy=legacyFrames({index:6,phase:'practice',turns:line('d2d3 c1e3')})
  expect(legacy.slice(-4).map(f=>f.stage.phase)).toEqual(['respond','practice','respond','practice'])
  expect(legacy.every(f=>restoreFrame(f))).toBe(true)
  for (const stage of [{index:2,phase:'compare'},{index:5,profile:'standard',phase:'reply'},{index:6,phase:'respond',turns:[]}]) {
    expect(restoreFrame({stage})).toBeNull()
  }
  expect(restoreFrame({stage:{index:2,phase:'move'},selected:square('c3')})).toBeNull()
})

it('never invents a reply after checkmate when rebuilding a saved v1 practice line', () => {
  const turns = line('e2e4 d1h5 f1c4 h5f7')
  const before = { index:6, phase:'practice' as const, turns:turns.slice(0,-1) }
  const last = practiceMove(before,turns[3])
  expect(last.phase).toBe('practice')
  expect(lessonState(last).end).toEqual({ winner:'white', reason:'mate' })
  const frames = legacyFrames(last)
  expect(frames.every(frame => restoreFrame(frame))).toBe(true)
  expect(frames.at(-1)?.stage).toEqual(last)
  expect(frames.at(-2)?.stage).toEqual(before)
  expect(lessonState(frames.at(-2)!.stage).position.turn).toBe('white')
})

it('compares e6xf5 before approval and after a signed contract, one ply at a time', () => {
  const phase = (phase: 'alternative' | 'workerAtRisk' | 'workerTaken') => {
    const stage = { index:1, phase }
    expect(restoreFrame({ stage })?.stage).toEqual(stage)
    expect(restoreFrame({ stage:{ ...stage, index:6 } })).toBeNull()
    return lessonState(stage)
  }
  const early = phase('alternative')
  const risk = phase('workerAtRisk')
  const late = phase('workerTaken')
  expect(early.history.at(-1)?.move).toEqual(late.history.at(-1)?.move)
  expect(early.position.board[square('f5')]).toBe(-1)
  expect(late.position.board[square('f5')]).toBe(-1)
  expect([early, risk, late].map(s => score(s,'white'))).toEqual([0,1,1])
  expect(risk.position.turn).toBe('black')
  expect(risk.history.slice(0, -1)).toEqual(lessonState({index:1,phase:'done'}).history)
  expect(late.history.slice(0, -1)).toEqual(risk.history)
  expect(late.filled).toEqual([square('f5')])
  expect(late.queue).toBeNull()
})
