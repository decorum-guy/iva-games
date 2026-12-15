import assert from 'node:assert/strict';
import {Timeline} from '../src/timeline.ts';
import {lesson,coach} from '../src/lesson.ts';

function play(frames) {
  const local=new Timeline(), l=lesson();
  // Right, a quarter turn, then the gold line. The key is released and a
  // second direction pressed between two late animation frames.
  const input=[[110,1,0],[1545,0,0],[1550,0,-1],[2560,0,0]];
  local.reset(20);
  for(const now of frames){
    while(input.length && input[0][0]<=now){
      const [time,x,z]=input.shift();
      local.push(time,{x,z});
    }
    let move;
    while((move=local.next(now)))coach(l,move);
  }
  return l;
}
const regular=play(Array.from({length:300},(_,j)=>(j+1)*10));
const late=play([146,847,1729,1927,2421,3000]);
assert.deepEqual(late,regular);
assert.equal(late.phase,'won');
assert.equal(late.w.streets[0].score,1);
const taps=new Timeline();
taps.reset(0);
for(const [time,x,flip] of [[54,1,true],[58,0,false],[66,0,false],[89,-1,false]])taps.push(time,{x,z:0,flip});
assert.deepEqual([1,2,3].map(()=>taps.next(120)),[{x:0,z:0,flip:false},{x:0,z:0,flip:true},{x:-1,z:0,flip:false}]);
assert.equal(taps.next(120),undefined);
taps.push(120,{x:-1,z:0,flip:true});
taps.reset(9900);
assert.deepEqual(taps.next(10000),{x:0,z:0,flip:false});
console.log('Same lesson and sale across 701 and 882 ms frame stalls, one edge, neutral resume.');
