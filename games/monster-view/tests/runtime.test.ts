import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { ActionEnvelope, Participant, StartMatchRequest } from '@iva-games/session-kit'
import { monsterView } from '../src/server/runtime'
import { branches } from '../src/core/board'
import { forecast, guide, leaders, version } from '../src/core/city'
import { type Intent, windows } from '../src/core/play'

const human = (i: number): Participant => ({
  seatIndex: i, playerId: 'player-' + i, displayName: 'Name' + i, participantId: 'seat-' + i,
  controller: { kind: 'human', playerId: 'player-' + i },
})
const bot = (i: number): Participant => ({
  ...human(i), playerId: null,
  controller: { kind: 'bot', difficulty: 'hard', botProfileId: 'monster-view:hard', botVersion:'1' },
})
function start(participants: Participant[], room = 'bay'): StartMatchRequest {
  return {
    roomId: room, startCommandId: randomUUID(), rulesVersion: version,
    contentVersion: 'monster-view-content@1', participants, settings:{},
  }
}
function command(match: string, revision: number, move: Intent, actionId: string = randomUUID()): ActionEnvelope {
  return { actionId, expectedRevision: revision, payload: { match, move } }
}

it('authenticates the frozen seat before ticking or returning any private projection', async () => {
  const store = monsterView(':memory:', () => 101, () => 82)
  const r = store.registration.runtime
  try {
    const input = start([human(3), bot(1), human(0)])
    const {matchId} = await r.createMatch(input)
    expect(await r.createMatch(structuredClone(input))).toEqual({matchId})
    await expect(r.createMatch({...input, participants:[human(1),human(2)]})).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'})
    const v = await r.viewForPlayer(matchId,'player-3')
    expect(v.me).toBe(2)
    expect(v.people[1].bot).toBe('hard')
    for (const id of ['player-1','player-2','seat-1','']) {
      await expect(r.viewForPlayer(matchId,id)).rejects.toMatchObject({statusCode:403})
      await expect(r.applyAction(matchId,id,command(matchId,v.revision,{ kind:'bid',value:null,lock:true }))).rejects.toMatchObject({statusCode:403})
    }
    const wire = JSON.stringify(v)
    for (const key of ['player-','seat-', 'seed','lastSeen','booths','orders','edits','draft','nextStep','plan']) expect(wire).not.toContain(key)
    expect(v.city.festivals).toHaveLength(2)
    for (const bad of [[human(1)], [bot(0),bot(1)], [human(0),human(0)], [human(3),human(4)],
      [human(0),{ ...bot(2),playerId:'player-2' }], [human(0),{...human(1),controller:human(3).controller}]]) {
      await expect(r.createMatch(start(bad,randomUUID()))).rejects.toMatchObject({code:'INVALID_INPUT'})
    }
  } finally { store.close() }
})

it('preserves simultaneous drafts, deadline, history and idempotent commands after SQLite restart', async () => {
  let now = 824
  const path = join(tmpdir(), 'iva-monster-view-' + randomUUID() + '.sqlite')
  let store = monsterView(path, () => now, () => 630)
  try {
    let r = store.registration.runtime
    const input = start([human(0),human(1),human(2),human(3)])
    const { matchId: id } = await r.createMatch(input)
    const p = (i:number) => 'player-'+i
    const read = (i:number) => r.viewForPlayer(id, p(i))
    const init = await read(0)
    const g = guide(init.city)
    const [a,b,c] = [0,1,2,3].filter(i => i !== g)
    const route = branches(init.city.trail,[]).preview
    const booth = { tile:route[0], tip:3 }
    const one = command(id,init.revision,{kind:'bid',value:booth,lock:false})
    const update = await r.applyAction(id,p(a),one)
    expect(update.offer).toEqual(booth)
    const outsider = await read(b)
    expect(outsider.revision).toBe(init.revision)
    expect(outsider.offer).toBeNull()
    expect(outsider.offers).toHaveLength(0)
    await r.applyAction(id,p(g),command(id,init.revision,{kind:'route',value:route,lock:false}))
    expect((await read(c)).path).toEqual([])
    await Promise.all([a,b].map(i=>r.applyAction(id,p(i),command(id,i===a?update.revision:init.revision,{kind:'bid',value:booth,lock:true}))))
    const closed = await read(g)
    expect(closed.ready[a]).toBe(true)
    expect(closed.offers).toHaveLength(0)
    expect(closed.path).toEqual(route)
    store.close()
    store = monsterView(path, () => now)
    r = store.registration.runtime
    expect((await r.createMatch(input)).matchId).toBe(id)
    expect((await read(a)).offer).toEqual(booth)
    expect((await read(g)).until).toBe(init.until)
    await r.applyAction(id,p(c),command(id,init.revision,{kind:'bid',value:null,lock:true}))
    const open = await read(g)
    expect(open.phase).toBe('route')
    expect(open.offers).toEqual([{...booth,owner:a},{...booth,owner:b}])
    const ping = command(id,open.revision,{kind:'ping',tile:route[1]})
    await r.applyAction(id,p(a),ping)
    await expect(r.applyAction(id,p(a),command(id,open.revision+1,{kind:'ping',tile:route[0]}))).rejects.toMatchObject({code:'INVALID_INPUT'})
    const fix = command(id,open.revision,{kind:'route',value:route,lock:true})
    const first = await r.applyAction(id,p(g),fix)
    expect(first.phase).toBe('show')
    const retry = await r.applyAction(id,p(g),fix)
    expect(retry).toEqual(first)
    await expect(r.applyAction(id,p(g),{...fix,expectedRevision:0})).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'})
    const fake = command(id,open.revision,{kind:'route',value:route,lock:true})
    await expect(r.applyAction(id,p(g),fake)).rejects.toMatchObject({code:'REVISION_CONFLICT'})
    const tally = forecast(init.city,route,open.offers)
    now += 2860
    store.close()
    store = monsterView(path, () => now)
    r = store.registration.runtime
    expect((await read(b)).city.cash).toEqual([0,0,0,0])
    now = first.until
    const after = await read(c)
    expect(after.city.cash).toEqual(tally.net)
    expect(after.history).toHaveLength(1)
    expect((await r.applyAction(id,p(g),fix)).history).toHaveLength(1)
    expect((await r.applyAction(id,p(a),one)).city).toEqual(after.city)
    await expect(r.applyAction(id,p(c),{...fake,payload:{match:'previous',move:null}})).rejects.toMatchObject({code:'REVISION_CONFLICT'})
  } finally { store.close(); unlinkSync(path) }
})

it('passes the deadline on a late command, lets a human return and keeps both rematches in this room',async()=>{
  let now=5100, seed=92
  const store=monsterView(':memory:',()=>now,()=>seed++)
  const r=store.registration.runtime
  const request=start([human(0),human(1)])
  try {
    const {matchId:id}=await r.createMatch(request)
    const player=(i:number)=>'player-'+i
    const read=(i:number)=>r.viewForPlayer(id,player(i))
    const init=await read(0)
    const g=guide(init.city), a=1-g
    const booth={tile:branches(init.city.trail,[]).next[0],tip:1}
    await r.applyAction(id,player(a),command(id,init.revision,{kind:'bid',value:booth,lock:false}))
    for (let j=0;j<3;j++){
      now+=10_000
      await read(a)
      await read(g)
    }
    now=init.until
    await expect(r.applyAction(id,player(a),command(id,init.revision+1,{kind:'bid',value:null,lock:true}))).rejects.toMatchObject({code:'REVISION_CONFLICT'})
    const locked=await read(g)
    expect(locked.offers[0]).toMatchObject(booth)
    now+=16_300
    const returned=await read(g)
    expect(returned.phase).toBe('route')
    expect(returned.substitutes[g]).toBe(false)
    expect(returned.path.length).toBeGreaterThan(0)
    const undo=await r.applyAction(id,player(g),command(id,returned.revision,{kind:'route', value:[],lock:false}))
    expect(undo.path).toEqual([])
    now+=6_000
    expect((await read(g)).path).toEqual([])
    now+=2_400_000
    const finished=await r.status(id)
    expect(finished.finished).toBe(true)
    const end=await read(0)
    expect(end.city.turn).toBe(24)
    expect(end.film).toHaveLength(24)
    expect(end.history).toHaveLength(24)
    expect(end.nights).toHaveLength(5)
    expect(end.film[0].timedOut).toContain(a)
    expect(end.film.some(t=>t.covered.length>0)).toBe(true)
    expect(end.until-end.startTime).toBeLessThanOrEqual((windows.bid+windows.route+windows.show)*24+windows.night*5)
    expect(finished).toMatchObject({ outcome:{ winnerParticipantIds:leaders(end.city.cash).map(i=>'seat-'+i) } })
    await r.applyAction(id,player(0),command(id,end.revision,{kind:'again',value:'same'}))
    const other=await read(1)
    expect(other.proposal).toBe('same')
    await expect(r.applyAction(id,player(1),command(id,other.revision,{kind:'again',value:'new'}))).rejects.toMatchObject({code:'INVALID_INPUT'})
    await r.applyAction(id,player(1),command(id,other.revision,{kind:'again',value:'same'}))
    const {matchId:rematch}=await r.createMatch({...start(request.participants),roundKey:'round-2'})
    expect(rematch).not.toBe(id)
    const back=await r.viewForPlayer(rematch,player(1))
    expect(back.city.hotels).toEqual(init.city.hotels)
    expect(back.city.festivals).toEqual(init.city.festivals)
    expect(back.city.cash).toEqual([0,0])
    expect(guide(back.city)).not.toBe(guide(init.city))
    expect((await read(0)).film).toEqual(end.film)
    expect(await r.status(id)).toEqual(finished)
    now+=2_400_000
    await r.status(rematch)
    for (const i of [0,1]){
      const v=await r.viewForPlayer(rematch,player(i))
      await r.applyAction(rematch,player(i),command(rematch,v.revision,{kind:'again',value:'new'}))
    }
    const {matchId:newId}=await r.createMatch({...start(request.participants),roundKey:'round-3'})
    expect(newId).not.toBe(rematch)
    expect((await r.viewForPlayer(newId,player(0))).city).not.toEqual(init.city)
  } finally {store.close()}
})

it('closes the precise round durably even if the create acknowledgement was lost',async()=>{
  const store=monsterView(':memory:')
  const r=store.registration.runtime
  const input=start([human(0),bot(3)])
  try {
    const {matchId:id}=await r.createMatch(input)
    await r.stopRoom(input.roomId,input.startCommandId)
    await r.stopRoom(input.roomId,input.startCommandId)
    await expect(r.createMatch(input)).rejects.toMatchObject({code:'ROOM_CLOSED'})
    await expect(r.viewForPlayer(id,'player-0')).rejects.toMatchObject({code:'ROOM_CLOSED'})
    const early=start([bot(2),human(3)],'other')
    await r.stopRoom(early.roomId,early.startCommandId)
    await expect(r.createMatch(early)).rejects.toMatchObject({code:'ROOM_CLOSED'})
  } finally { store.close() }
})
