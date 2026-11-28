import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import type { ActionEnvelope, LiveScope, LiveServerFrame } from '@iva-games/session-kit';
import { HotelRuntime } from '@iva-games/grand-hotel/runtime';
import type { HotelView } from '../../../games/grand-hotel/src/types';
import { PlatformService } from '../src/service';
import { createPlatformHttpServer } from '../src/http';
import { MemoryMailbox } from '../src/mail';
import type { Room } from '../src/types';

const ORIGIN='http://hotel.test';
type Snapshot = Extract<LiveServerFrame,{type:'snapshot'}>;
class HotelPeer {
  frames: LiveServerFrame[]=[];
  closed: Promise<number>;
  constructor(readonly ws:WebSocket) {
    ws.on('message',data=>{this.frames.push(JSON.parse(data.toString()) as LiveServerFrame);});
    this.closed=new Promise(resolve=>ws.once('close',code=>resolve(code)));
  }
  async snapshot(predicate:(view:HotelView)=>boolean=()=>true):Promise<Snapshot> {
    await vi.waitFor(()=>expect(this.frames.some(f=>f.type==='snapshot'&&predicate(f.view as HotelView))).toBe(true),{timeout:3500,interval:15});
    return this.frames.findLast((f):f is Snapshot=>f.type==='snapshot'&&predicate(f.view as HotelView))!;
  }
  async scope():Promise<LiveScope>{const s=await this.snapshot();return {protocol:s.protocol,wireVersion:s.wireVersion,roomId:s.roomId,matchId:s.matchId,epoch:s.epoch};}
  async receipt(id:string) {
    await vi.waitFor(()=>expect(this.frames.some(f=>f.type==='receipt'&&f.actionId===id)).toBe(true),{timeout:3000,interval:15});
    return this.frames.find((f):f is Extract<LiveServerFrame,{type:'receipt'}>=>f.type==='receipt'&&f.actionId===id)!;
  }
  send(frame:unknown){this.ws.send(JSON.stringify(frame));}
}
interface Fixture {
  directory:string;runtime:HotelRuntime;platform:PlatformService;server:ReturnType<typeof createPlatformHttpServer>;
  endpoint:string;roomId:string;matchId:string;beforeJoinRevision:number;players:{playerId:string;token:string}[];peers:HotelPeer[];
  tick(ms:number):void;
}
const fixtures:Fixture[]=[];
async function fixture({start=true,bot=false}:{start?:boolean;bot?:boolean}={}):Promise<Fixture>{
  const directory=await mkdtemp(join(tmpdir(),'hotel-network-'));let time=Date.now();
  const runtime=new HotelRuntime({databasePath:join(directory,'hotel.sqlite'),now:()=>time,autoTick:false});
  const mailbox=new MemoryMailbox();
  const platform=new PlatformService({databasePath:join(directory,'platform.sqlite'),publicOrigin:ORIGIN,mail:mailbox,games:[runtime.registration()]});
  await platform.ready;const players=[];
  for(const name of ['hotela','hotelb','hoteloutsider']){
    const result=await platform.register({email:`${name}@example.test`,password:'Hotel testing only passphrase 823',handle:name,displayName:name});
    const verification=mailbox.messages.find(m=>m.to===`${name}@example.test`&&m.kind==='verification')!;
    platform.verifyEmail(new URL(verification.text.match(/https?:\/\/\S+/)![0]).searchParams.get('token'));
    players.push({playerId:result.user.playerId,token:result.token});
  }
  const [a,b]=players;const friend=platform.requestFriend(a.playerId,b.playerId);platform.respondFriend(b.playerId,friend.requestId,'accept');
  let room=platform.createRoom(a.playerId,{gameId:'grand-hotel',capacity:bot?3:2,settings:{mode:'custom',playlist:[{gameId:'second-take',rounds:1}],shuffle:false}});
  if(bot) room=platform.addBot(a.playerId,room.roomId,{difficulty:'normal',expectedRevision:room.revision});
  const beforeJoinRevision=room.revision;
  const invitation=platform.invite(a.playerId,room.roomId,b.playerId);platform.acceptInvitation(b.playerId,invitation.invitationId);
  room=platform.joinRoom(b.playerId,room.roomId);
  if(start) {
    platform.setReady(a.playerId,room.roomId,{ready:true,expectedRevision:room.revision});
    platform.setReady(b.playerId,room.roomId,{ready:true,expectedRevision:room.revision});
    platform.startRoom(a.playerId,room.roomId,{expectedRevision:room.revision});await platform.reconcile();room=platform.getRoom(a.playerId,room.roomId);
  }
  const server=createPlatformHttpServer(platform,{publicOrigin:ORIGIN,allowedHosts:['hotel.test'],secureCookies:false});
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const f:Fixture={directory,runtime,platform,server,endpoint:`http://127.0.0.1:${(server.address() as AddressInfo).port}`,roomId:room.roomId,matchId:room.matchId??'',beforeJoinRevision,players,peers:[],
    tick(ms){for(let i=0;i<ms;i+=50){time+=Math.min(50,ms-i);runtime.pump();}}};
  fixtures.push(f);return f;
}
async function peer(f:Fixture,seat=0):Promise<HotelPeer>{
  const ws=new WebSocket(`${f.endpoint.replace('http:','ws:')}/api/platform/v1/rooms/${f.roomId}/live`,{headers:{Host:'hotel.test',Origin:ORIGIN,Cookie:`iva_dev_session=${f.players[seat].token}`}});
  const p=new HotelPeer(ws);f.peers.push(p);
  await new Promise<void>((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});return p;
}
function action(view:HotelView,id:string):ActionEnvelope{return {actionId:id,expectedRevision:view.revision,payload:{phaseId:view.phaseId,action:{kind:'ready'}}};}
function http(f:Fixture,seat:number,path:string,body?:unknown):Promise<{status:number;body:Record<string,unknown>}>{
  return new Promise((resolve,reject)=>{
    const session=f.platform.getSession(f.players[seat].token)!;
    const req=httpRequest(f.endpoint+path,{method:body===undefined?'GET':'POST',headers:{Host:'hotel.test',Origin:ORIGIN,Cookie:`iva_dev_session=${f.players[seat].token}`,'X-CSRF-Token':session.csrfToken,'Content-Type':'application/json'}},res=>{
      const chunks:Buffer[]=[];res.on('data',chunk=>chunks.push(Buffer.from(chunk)));res.on('end',()=>resolve({status:res.statusCode!,body:JSON.parse(Buffer.concat(chunks).toString()) as Record<string,unknown>}));
    });req.on('error',reject);req.end(body===undefined?undefined:JSON.stringify(body));
  });
}
afterEach(async()=>{for(const f of fixtures){for(const p of f.peers)p.ws.terminate();await f.server.shutdown();await f.platform.settle();f.runtime.close();f.platform.close();await rm(f.directory,{recursive:true,force:true});}fixtures.length=0;});

describe('Grand Hotel through the real platform HTTP/WebSocket gateway',()=>{
  it('rejects readiness based on the pre-join roster and accepts a deliberate retry after refreshing the room',async()=>{
    const f=await fixture({start:false,bot:true});
    const stale=await http(f,0,`/api/platform/v1/rooms/${f.roomId}/ready`,{ready:true,expectedRevision:f.beforeJoinRevision});
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({error:{code:'STALE_REVISION'}});
    const refreshed=await http(f,0,`/api/platform/v1/rooms/${f.roomId}`);
    expect(refreshed.status).toBe(200);
    const room=refreshed.body.room as Room;
    expect(room.members).toHaveLength(3);
    expect(room.revision).toBe(f.beforeJoinRevision+1);
    expect(room.members.find(p=>p.playerId===f.players[0].playerId)?.ready).toBe(false);
    for(const seat of [0,1]) {
      const ready=await http(f,seat,`/api/platform/v1/rooms/${f.roomId}/ready`,{ready:true,expectedRevision:room.revision});
      expect(ready.status).toBe(200);
      expect((ready.body.room as Room).revision).toBe(room.revision);
    }
    expect(f.platform.getRoom(f.players[0].playerId,f.roomId).members.every(p=>p.ready)).toBe(true);
  });

  it('delivers independent views, accepts both humans from one revision and replays a lost receipt over HTTP',async()=>{
    const f=await fixture();const a=await peer(f),b=await peer(f,1);
    const sa=await a.snapshot(),sb=await b.snapshot();const va=sa.view as HotelView,vb=sb.view as HotelView;
    expect(va.you).not.toBe(vb.you);expect(va.arena.data).toEqual({briefing:true});expect(va.arena.secrets).toEqual({});
    const readyA=action(va,'network-ready-alice'),readyB=action(vb,'network-ready-bob');
    a.send({...await a.scope(),type:'command',...readyA});b.send({...await b.scope(),type:'command',...readyB});
    await a.receipt(readyA.actionId);await b.receipt(readyB.actionId);
    expect((await a.snapshot(v=>v.phase==='playing')).view).toMatchObject({phase:'playing'});
    expect((await b.snapshot(v=>v.phase==='playing')).view).toMatchObject({phase:'playing'});
    const duplicate=await http(f,0,`/api/platform/v1/rooms/${f.roomId}/actions`,readyA);
    expect(duplicate.status).toBe(200);expect(duplicate.body.view).toEqual((await a.receipt(readyA.actionId)).result);
    const denied=await http(f,2,`/api/platform/v1/rooms/${f.roomId}/match`);expect(denied.status).toBe(403);
    const replacement=await peer(f);expect(await a.closed).toBe(4001);
    expect((await replacement.scope()).epoch).not.toBe(sa.epoch);
    expect(((await replacement.snapshot()).view as HotelView).you).toBe(va.you);
    replacement.send({...await replacement.scope(),type:'command',...readyA});expect((await replacement.receipt(readyA.actionId)).result).toEqual((await a.receipt(readyA.actionId)).result);
  });

  it('preserves equal results across peers and the platform finish transition with a deterministic simulated clock',async()=>{
    const f=await fixture();const a=await peer(f),b=await peer(f,1);
    const av=(await a.snapshot()).view as HotelView,bv=(await b.snapshot()).view as HotelView;
    a.send({...await a.scope(),type:'command',...action(av,'complete-ready-a')});b.send({...await b.scope(),type:'command',...action(bv,'complete-ready-b')});
    await a.snapshot(v=>v.phase==='playing');f.tick(36_000);
    const ar=(await a.snapshot(v=>v.phase==='round-result')).view as HotelView;
    const br=(await b.snapshot(v=>v.phase==='round-result')).view as HotelView;
    expect(ar.results).toHaveLength(1);expect(ar.results).toEqual(br.results);expect(ar.scores).toEqual(br.scores);
    f.tick(21_000);await a.snapshot(v=>v.phase==='finished');await b.snapshot(v=>v.phase==='finished');
    await f.platform.reconcile();expect(f.platform.getRoom(f.players[0].playerId,f.roomId).state).toBe('finished');
    const result=await http(f,1,`/api/platform/v1/rooms/${f.roomId}/match`);expect(result.status).toBe(200);expect(result.body.view).toMatchObject({phase:'finished',scores:ar.scores});
    expect((await f.runtime.status(f.matchId)).finished).toBe(true);
  });
});
