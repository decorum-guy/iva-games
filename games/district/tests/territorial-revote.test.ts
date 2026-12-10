import {describe,expect,it} from 'vitest';
import {advanceTerritory,applyTerritory,createTerritory,viewTerritory} from '../src/territorial/core';
import {territoryMaps} from '../src/territorial/maps';
import {emptyStock} from '../src/territorial/types';
const stock=(v:Record<string,number>)=>({...emptyStock(),...v});
function setup(count=3){
 let s=createTerritory({matchId:'revote',roomId:'revote',map:territoryMaps[0],preset:'medium',seed:'revote',now:1000,participants:['a','b','c'].slice(0,count).map((id,seatIndex)=>({participantId:id,playerId:id,displayName:id,seatIndex,controller:{kind:'human',playerId:id}}))});
 s.phase='play';s.turn=1;s.deadlineAt=151000;
 s.players.a.hand=stock({wood:1});s.players.b.hand=stock({brick:1});if(count===3)s.players.c.hand=stock({brick:1});
 s=applyTerritory(s,'a',{type:'offer',targetId:'*',targetIds:['b','c'].slice(0,count-1),give:stock({wood:1}),receive:stock({brick:1})},1000);
 return s;
}
describe('change a group response within its original ten seconds',()=>{
 for(const count of [2,3])it(`${count} seats: no/yes/no/yes changes no hands and author alone executes`,()=>{
 let s=setup(count);const offer=s.offers.find(o=>o.targetId==='b')!,hand=structuredClone(s.players);
 for(const [type,now] of [['decline',2000],['accept',3000],['decline',4000],['accept',10999]] as const){s=applyTerritory(s,'b',{type,offerId:offer.id},now);expect(s.players).toEqual(hand);expect(s.offers.find(o=>o.id===offer.id)?.responseDeadlineAt).toBe(11000);expect(viewTerritory(s,'a',now).offers.find(o=>o.id===offer.id)?.declinedAt!==undefined).toBe(type==='decline');s=JSON.parse(JSON.stringify(s));}
 expect(()=>applyTerritory(s,'b',{type:'decline',offerId:offer.id},11000)).toThrow();
 s=advanceTerritory(s,11000);expect(s.offers.find(o=>o.id===offer.id)?.agreedAt).toBe(10999);
 s=applyTerritory(s,'a',{type:'accept',offerId:offer.id},12000);expect(s.players.a.hand).toEqual(stock({brick:1}));expect(s.players.b.hand).toEqual(stock({wood:1}));
 expect(()=>applyTerritory(s,'b',{type:'accept',offerId:offer.id},12001)).toThrow();
 });
 it('refusal expires without revival; unrelated observers never see the quote',()=>{
 let s=setup();const offer=s.offers.find(o=>o.targetId==='b')!;s=applyTerritory(s,'b',{type:'decline',offerId:offer.id},2000);
 expect(viewTerritory(s,'c',2000).offers.some(o=>o.id===offer.id)).toBe(false);
 expect(()=>applyTerritory(s,'a',{type:'accept',offerId:offer.id},3000)).toThrow();
 expect(()=>applyTerritory(s,'b',{type:'accept',offerId:offer.id},11000)).toThrow();
 s=advanceTerritory(s,11000);expect(s.offers.some(o=>o.id===offer.id)).toBe(false);expect(s.offerHistory?.find(o=>o.id===offer.id)?.status).toBe('declined');expect(s.players.a.hand).toEqual(stock({wood:1}));
 });
 it('legacy addressed quotes retain their one-shot decline',()=>{let s=setup(2);const offer=s.offers[0];delete offer.groupId;s=applyTerritory(s,'b',{type:'decline',offerId:offer.id},2000);expect(s.offers).toHaveLength(0);expect(()=>applyTerritory(s,'b',{type:'accept',offerId:offer.id},3000)).toThrow();});
 it('author cancellation and another chosen recipient close all revision paths',()=>{
 for(const cancel of [false,true]){let s=setup();const b=s.offers.find(o=>o.targetId==='b')!,c=s.offers.find(o=>o.targetId==='c')!;s=applyTerritory(s,'b',{type:'decline',offerId:b.id},2000);s=applyTerritory(s,'c',{type:'accept',offerId:c.id},3000);s=applyTerritory(s,'a',{type:cancel?'cancel':'accept',offerId:c.id},4000);expect(()=>applyTerritory(s,'b',{type:'accept',offerId:b.id},5000)).toThrow();expect(s.players.b.hand).toEqual(stock({brick:1}));}
 });
});
