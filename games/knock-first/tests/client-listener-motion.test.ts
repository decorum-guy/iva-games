import {describe,it,expect} from 'vitest';
import {advanceListenerAttack} from '../src/client/listenerMotion';
describe('permitted Listener attack presentation',()=>{
  it('keeps the observed contact and recovery after the 0.4 second telegraph flag ends',()=>{
    let state=advanceListenerAttack({remaining:0,wasLunging:false},true,true,0);
    for(let i=0;i<4;i++)state=advanceListenerAttack(state,true,true,.1);
    state=advanceListenerAttack(state,true,false,.01);
    expect(state.remaining).toBeCloseTo(.44);
    expect(advanceListenerAttack(state,true,false,.45).remaining).toBe(0);
  });
  it('does not repeat an attack from an unchanged snapshot',()=>{
    let state=advanceListenerAttack({remaining:0,wasLunging:false},true,true,0);
    for(let i=0;i<20;i++)state=advanceListenerAttack(state,true,true,.1);
    expect(state.remaining).toBe(0);
  });
  it('drops pending motion with the missing permitted model and freezes a paused clock',()=>{
    const state={remaining:.5,wasLunging:true};
    expect(advanceListenerAttack(state,true,true,0)).toEqual(state);
    expect(advanceListenerAttack(state,false,false,.1)).toEqual({remaining:0,wasLunging:false});
  });
});
