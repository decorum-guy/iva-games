import {expect,test,afterEach} from 'vitest'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {atelierRooms} from '../src/rooms.ts'
let connection,folder,now
afterEach(()=>{connection?.close();if(folder)rmSync(folder,{force:true,recursive:true});folder=null})
async function setup(index,ids=['a','b']){
  now=100
  folder=mkdtempSync(join(tmpdir(),'iva-rooms-'))
  const open=()=>atelierRooms(join(folder,'qa.db'),()=>now)
  connection=open()
  const {gameId,rulesVersion,contentVersion}=connection.games[index]
  const runtime=()=>connection.games[index].runtime
  const input={gameId,rulesVersion,contentVersion,roomId:'r',startCommandId:'s',
    participants:ids.map((playerId,seatIndex)=>({seatIndex,playerId,controller:playerId?{kind:'human',playerId}:{kind:'bot'}}))}
  const {matchId:match}=await runtime().createMatch(input)
  expect(await runtime().createMatch(input)).toEqual({matchId:match})
  const board=(seat='a')=>runtime().viewForPlayer(match,seat)
  const send=(seat,command,expectedRevision=0,actionId=crypto.randomUUID())=>
    runtime().applyAction(match,seat,{actionId,expectedRevision,payload:{match,command}})
  return {board,send,match,runtime,input,restart(){connection.close();connection=open()}}
}

test('only a seated player may cut, replay survives reopening, closed rounds stay closed',async()=>{
  const {board,send,match,runtime,input,restart}=await setup(1)
  const cut={type:'cut',gap:2,player:1}
  await expect(board('outsider')).rejects.toThrow()
  await expect(send('b',cut)).rejects.toThrow()
  const after=await send('a',cut,0,'cut-1')
  restart()
  expect(await send('a',cut,0,'cut-1')).toEqual(after)
  await expect(send('a',{...cut,gap:3},0,'cut-1')).rejects.toThrow()
  await expect(send('b',{type:'choose',side:'left',player:2})).rejects.toThrow()
  expect((await board('b')).board.revision).toBe(1)
  await runtime().stopRoom('r','s',match)
  await expect(board()).rejects.toThrow()
  await expect(runtime().createMatch(input)).rejects.toThrow()
})

test('two edges may move at once, but cannot confirm the old shot or change a partner',async()=>{
  const {board,send}=await setup(2)
  const {remaining,board:{window}}=await board()
  const edge=(l,r,revision=0,pair='1,1')=>({type:'input',window,revision,inputs:[l,r],previous:1,pair})
  await expect(send('a',edge(null,{height:2}))).rejects.toThrow()
  await send('a',edge({height:2},null))
  await expect(send('b',edge(null,{ready:true}))).rejects.toThrow()
  await send('b',edge(null,{height:0}))
  expect((await board()).board.pending).toEqual([2,0])
  expect((await board()).remaining).toBe(remaining)
  await send('a',edge({ready:true},null,2,'2,0'),2)
  await send('b',edge(null,{ready:true},2,'2,0'),2)
  expect((await board()).board.window).toBe(window+1)
  await expect(send('a',edge({ready:true},null,2,'2,0'),2)).rejects.toThrow()
})

test('one late moon step is accepted without leaking input or permitting a second step',async()=>{
  const {board,send}=await setup(0,['a','b',null,null])
  const before=await board()
  now+=before.remaining+1
  const move={type:'move',wave:1,input:{move:'down'}}
  await send('a',move)
  expect(await board('b')).not.toHaveProperty('inputs')
  expect((await board('b')).board).not.toHaveProperty('inputs')
  await expect(send('a',move,1)).rejects.toThrow()
  now+=600
  expect((await board()).board.mice[0].at.y).toBe(before.board.mice[0].at.y+1)
  await expect(send('a',move,0)).rejects.toThrow()
  await expect(send('a',{...move,wave:2},2)).rejects.toThrow()
})
test('the server plays the other dragon in both roles',async()=>{
  const {board,send}=await setup(1,['a',null])
  await send('a',{type:'cut',gap:3,player:1})
  now+=3200
  expect((await board()).board.revision).toBe(3)
  expect((await board()).board.actor).toBe(1)
})
