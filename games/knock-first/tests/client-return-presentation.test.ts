import { describe,it,expect } from 'vitest';
import * as THREE from 'three';
import {ReturnPresentation,setReturnBodyVisibility} from '../src/client/returnPresentation';

describe('return presentation lifecycle',()=>{
  it('hides only the returning body; the beacon and active/downed bodies remain visible',()=>{
    const root=new THREE.Group(),body=new THREE.Group(),beacon=new THREE.Group();root.add(body,beacon);
    for(const status of ['active','downed','returning','active'] as const){
      setReturnBodyVisibility(body,status);
      expect(body.visible).toBe(status!=='returning');expect(root.visible).toBe(true);expect(beacon.visible).toBe(true);
    }
  });
  it('retains a completed return over repeated snapshots before a paused/recovery renderer resumes',()=>{
    const presentation=new ReturnPresentation(),root=new THREE.Group();root.position.set(18.27,2.6,-1.2);
    presentation.observe([{id:'crew',status:'returning'}]);
    presentation.observe([{id:'crew',status:'active'}]);
    presentation.observe([{id:'crew',status:'active'}]);
    presentation.observe([]); // The actor is temporarily outside this permitted view.
    const actor={id:'crew',position:{x:0,y:0,z:19.5}};
    presentation.placeActor(root,actor,1/60);
    expect(root.position.toArray()).toEqual([0,0,19.5]);
    actor.position.x=.1;presentation.placeActor(root,actor,1/60);
    expect(root.position.x).toBeGreaterThan(0);expect(root.position.x).toBeLessThan(.1);
  });
  it('also snaps a short return, but never snaps ordinary movement or rescue',()=>{
    for(const prior of ['active','downed','returning'] as const){
      const presentation=new ReturnPresentation(),root=new THREE.Group();
      presentation.observe([{id:'crew',status:prior}]);presentation.observe([{id:'crew',status:'active'}]);
      presentation.placeActor(root,{id:'crew',position:{x:1,y:0,z:0}},1/60);
      if(prior==='returning')expect(root.position.x).toBe(1);
      else {expect(root.position.x).toBeGreaterThan(0);expect(root.position.x).toBeLessThan(1);}
    }
  });
  it('initial reload needs no invented transition and each return completes only once',()=>{
    const presentation=new ReturnPresentation();
    presentation.observe([{id:'self',status:'active'}]);expect(presentation.takeTeleport('self')).toBe(false);
    presentation.observe([{id:'self',status:'returning'}]);expect(presentation.takeTeleport('self')).toBe(false);
    presentation.observe([{id:'self',status:'active'}]);expect(presentation.takeTeleport('self')).toBe(true);expect(presentation.takeTeleport('self')).toBe(false);
    presentation.observe([{id:'self',status:'returning'}]);presentation.observe([{id:'self',status:'active'}]);expect(presentation.takeTeleport('self')).toBe(true);
  });
  it('does not interpolate across the level when reconnection missed the whole return phase',()=>{
    const presentation=new ReturnPresentation(),root=new THREE.Group();root.position.set(18.27,2.6,-1.2);
    presentation.observe([{id:'crew',status:'active'}]);
    presentation.observe([{id:'crew',status:'active'}]);
    presentation.placeActor(root,{id:'crew',position:{x:0,y:0,z:54}},1/60);
    expect(root.position.toArray()).toEqual([0,0,54]);
    presentation.placeActor(root,{id:'crew',position:{x:.1,y:0,z:54}},1/60);
    expect(root.position.x).toBeGreaterThan(0);expect(root.position.x).toBeLessThan(.1);
  });
});
