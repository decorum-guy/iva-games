import assert from 'node:assert/strict';
import { Recorder, projectFilm, runningTime } from '../src/film.ts';
import { step } from '../src/rules.ts';
import { Lens } from '../src/camera.ts';
import { Cast } from '../src/folk.ts';
import { HZ } from '../src/model.ts';
import { rewindFilm } from '../src/rewind.ts';
import { bridgeStory, builder, guest, spectators, LENGTH } from './bridge.ts';

const result=bridgeStory(false,true), archive=new Recorder();
for(let i=0;i<LENGTH;i++){
  step(result,[builder(i),guest(i,'cut'),...spectators(i)]);
  archive.frame(result);
}
const clip=result.episode;
const count=Math.round(runningTime(clip)*HZ);
for(const [width,height,reduce] of [[1366,768,false],[640,360,false],[375,660,true],[320,552,true]]){
  const lens=new Lens(),cast=new Cast();
  lens.resize(width,height);
  const driver=clip.encounter.seat;
  const frame=i=>{
    const {w,at}=projectFilm(result,clip,i/HZ);
    lens.update(w,driver,1/HZ,reduce,'valley',undefined,cast.rigs);
    cast.draw(undefined,w,driver,at,1/HZ,reduce,lens.visible);
    const king=w.streets[driver].row[0];
    const p=lens.project(king,2.65);
    const rig=cast.rigs.get(king.id);
    assert(rig);
    return [p.x,p.z,rig.stride.phase,...rig.stride.feet.flatMap(f=>f.pos.toArray())];
  };
  const path=Array.from({length:count+1},(_,i)=>frame(i));
  for(const i of [count,119,91,76,51,50,49,42,41,20,1,0,50,51,102,count]){
    rewindFilm(result,clip,i,reduce,lens,cast);
    const p=frame(i);
    assert(p[0]>0 && p[0]<width && p[1]>0 && p[1]<height,'crown at '+width+' tick '+i);
    for(const [j,n] of p.entries())assert(Math.abs(n-path[i][j])<1e-6,'diverged at '+i+' part '+j);
  }
}
console.log('Seeking forwards and backwards matches the rolling camera, stride and shoes on four screens.');
