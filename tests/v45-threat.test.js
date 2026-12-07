import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('../tools/node-import-map.mjs',import.meta.url);
import {createContainmentThreat,isContainmentVisible,segmentIntersectsShield,CONTAINMENT_SOURCE,CONTAINMENT_SHIELD} from '../v45/chapter04/threat.js';
const THREE=await import('room-module-2');
const {createContainmentVisual}=await import('../v45/chapter04/threat-visual.js');
const {createChapter04}=await import('../v45/chapter04/scene.js');
const {createFarmState}=await import('../v45/chapter04/state.js');
const safe=[0,1.47,-43],exposed=[-.4,1.47,-43];
function run(threat,seconds,input){const events=[];for(let t=0;t<seconds-1e-9;t+=.05)events.push(...threat.update(Math.min(.05,seconds-t),{position:exposed,active:true,...input}));return events;}

test('containment uses the actual shield and preserves a walkable, reachable lever route',()=>{
  assert.equal(isContainmentVisible(safe),false);assert.equal(isContainmentVisible(exposed),true);
  assert.equal(segmentIntersectsShield(CONTAINMENT_SOURCE,safe),true);
  assert.equal(segmentIntersectsShield(CONTAINMENT_SOURCE,[-.4,1.47,-44.6]),false);
  const threat=createContainmentThreat();assert.equal(threat.canReachLever(safe),false);
  assert.equal(threat.canReachLever([-.4,1.47,-44.5]),true);
  assert.equal(threat.canReachLever([-.4,1.47,-44.8]),true);
  assert.equal(isContainmentVisible([4,1.47,-49]),false);
});

test('three seconds of warning precede the first scan, and capture needs 5.5 continuous visible seconds',()=>{
  const threat=createContainmentThreat();const initial=run(threat,2.9);assert.ok(initial.includes('threat-armed'));assert.equal(threat.beamActive,false);assert.equal(threat.exposure,0);
  const scanning=run(threat,5.4);assert.ok(scanning.includes('scan-on'));assert.ok(scanning.includes('exposure-warning'));assert.equal(threat.failed,false);
  const caught=run(threat,.3);assert.deepEqual(caught,['containment-failed']);assert.equal(threat.failed,true);assert.equal(threat.exposure,1);
  assert.deepEqual(run(threat,10),[],'failure is one edge, not repeated each frame');
});

test('real shelter and camera turn-away break lock continuity instead of hiding a running death timer',()=>{
  const threat=createContainmentThreat();run(threat,7.5);assert.ok(threat.exposure>.75);assert.equal(threat.failed,false);
  const shelter=run(threat,.1,{position:safe});assert.ok(shelter.includes('exposure-cleared'));
  run(threat,3,{position:safe});assert.equal(threat.exposure,0);assert.equal(threat.failed,false);
  run(threat,5,{position:exposed});assert.equal(threat.failed,false,'earlier partial locks must not accumulate across shelter/off cycle');
  const safeForever=createContainmentThreat();run(safeForever,50,{position:safe});assert.equal(safeForever.failed,false);assert.equal(safeForever.exposure,0);
});

test('normal walking can reach and operate the lever during one off interval without sprinting',()=>{
  const threat=createContainmentThreat();run(threat,11.05,{position:safe});assert.equal(threat.sensorPhase,'turned-away');
  const route=[safe,[-.4,1.47,-43],[-.4,1.47,-44.5]];let duration=0;
  for(let s=1;s<route.length;s++){
    const a=route[s-1],b=route[s],distance=Math.hypot(b[0]-a[0],b[2]-a[2]),seconds=distance/1.25,steps=Math.ceil(seconds/.02);duration+=seconds;
    for(let i=1;i<=steps;i++){const f=i/steps;threat.update(seconds/steps,{active:true,position:[a[0]+(b[0]-a[0])*f,1.47,a[2]+(b[2]-a[2])*f]});}
  }
  assert.ok(duration<1.6);assert.equal(threat.failed,false);assert.equal(threat.beamActive,false);assert.equal(threat.canReachLever(route.at(-1)),true);
  assert.ok(threat.update(.1,{active:true,leverUsed:true,position:route.at(-1)}).includes('sensor-disabled'));
  run(threat,30,{position:exposed});assert.equal(threat.failed,false);assert.equal(threat.exposure,0);
});

test('actual farm floor and collision geometry preserve the checkpoint-to-lever route and manual escape',()=>{
  const farm=createChapter04(new THREE.Scene()),state=createFarmState(),threat=createContainmentThreat();
  state.restore('farm-blackout');farm.blockDoor.setOpen(false);
  for(let i=0;i<100;i++)farm.blockDoor.update(.1);
  assert.deepEqual(farm.containmentCamera.position.toArray(),CONTAINMENT_SOURCE);
  assert.deepEqual(farm.containmentShield,CONTAINMENT_SHIELD);
  const canStand=([x,,z])=>farm.floorZones.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ)&&!farm.colliders.some(b=>{
    if(b.disabled)return false;const cx=Math.max(b.minX,Math.min(x,b.maxX)),cz=Math.max(b.minZ,Math.min(z,b.maxZ));return(x-cx)**2+(z-cz)**2<.22**2;
  });
  assert.equal(canStand(safe),true);assert.equal(threat.canReachLever(safe),false);
  run(threat,11.05,{position:safe});let last=safe;
  const route=[safe,[-.4,1.47,-43],[-.4,1.47,-44.5]];
  for(let s=1;s<route.length;s++){
    const a=route[s-1],b=route[s],seconds=Math.hypot(b[0]-a[0],b[2]-a[2])/1.25,steps=Math.ceil(seconds/.02);
    for(let i=1;i<=steps;i++){
      const f=i/steps;last=[a[0]+(b[0]-a[0])*f,1.47,a[2]+(b[2]-a[2])*f];
      assert.equal(canStand(last),true,`blocked walk at ${last}`);
      state.update(seconds/steps,{position:last,flashlightOn:true});threat.update(seconds/steps,{position:last,active:state.blackout});
    }
  }
  assert.equal(threat.beamActive,false);assert.equal(threat.failed,false);assert.equal(threat.canReachLever(last),true);
  assert.ok(state.availableActions.includes('emergency-lever'));
  assert.ok(state.interact('emergency-lever').includes('escape-gate-open'));
  assert.deepEqual(threat.update(.05,{position:last,active:true,leverUsed:state.escapeOpen}),['sensor-disabled']);
  assert.equal(threat.exposure,0);assert.equal(threat.sensorPhase,'disabled');farm.dispose();
});

test('pause freezes both visibility phase and exposure; retry restores safe grace; invalid poses do not kill',()=>{
  const threat=createContainmentThreat();run(threat,4.5);const before=threat.diagnostics;
  run(threat,30,{paused:true});assert.equal(threat.phaseTime,before.phaseTime);assert.equal(threat.exposure,before.exposure);
  assert.deepEqual(threat.update(10,{active:true,position:[NaN,1,-44]}),[]);assert.equal(threat.exposure,before.exposure);
  threat.reset();run(threat,2.9,{position:safe});assert.equal(threat.sensorPhase,'arming');assert.equal(threat.failed,false);assert.equal(threat.exposure,0);
  threat.update(.1,{active:false,position:safe});assert.equal(threat.sensorPhase,'inactive');
});

test('visible scan uses a shadow-masked local floor signal and zero additional lights',()=>{
  const scene=new THREE.Scene(),cameraRig=new THREE.Group();scene.add(cameraRig);cameraRig.position.set(...CONTAINMENT_SOURCE);
  const visual=createContainmentVisual({scene,cameraRig}),threat=createContainmentThreat();
  assert.equal(visual.diagnostics.extraLights,0);assert.ok(visual.diagnostics.footprintTriangles<3600);assert.equal(visual.diagnostics.drawCalls,2);
  let lights=0;scene.traverse(o=>{if(o.isLight)lights++;});assert.equal(lights,0);
  const p=visual.floor.geometry.attributes.position,index=visual.floor.geometry.index;
  for(let k=0;k<index.count;k+=6){const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2),x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
    // Grid centers are baked from the same visibility test; boundary triangles
    // may straddle by at most one small cell, never a whole shadow rectangle.
    assert.ok(x>=-.79&&x<=.79&&z>=-46.91&&z<=-41.79);
  }
  run(threat,3.2);visual.update(threat.diagnostics);assert.equal(visual.root.visible,true);assert.equal(visual.indicator.visible,true);
  run(threat,8,{position:safe});visual.update(threat.diagnostics);assert.equal(visual.root.visible,false);
  visual.dispose();assert.equal(scene.children.length,1);assert.equal(cameraRig.children.length,0);
});
