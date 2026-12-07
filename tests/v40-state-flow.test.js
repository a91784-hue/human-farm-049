import test from 'node:test';
import assert from 'node:assert/strict';
import {createChapterState} from '../v40/chapter01/state.js';
import {createCorridorState} from '../v40/chapter02/state.js';
import {createControlRoomState} from '../v40/chapter03/state.js';
import {createFarmState,FARM_CHECKPOINTS} from '../v40/chapter04/state.js';
const at=(x,z,extra={})=>({position:[x,1.47,z],...extra});
function tick(s,seconds,input={},method='update'){
  const events=[];for(let i=0;i<Math.round(seconds*10);i++)events.push(...s[method](.1,input));return events;
}
function enterFarm(){
  const s=createFarmState();s.update(.1,at(0,-25.3));s.interact('reveal-door');s.update(.1,at(0,-26.5,{revealDoorOpen:true}));return s;
}

test('Chapter 01 phone leads to the window after two seconds or a nearby .4-second cue',()=>{
  for(const [nearCurtain,seconds] of [[false,2],[true,.4]]){
    const s=createChapterState();s.restore('awake');assert.equal(s.inspectPhone(),true);
    tick(s,seconds-.1,{nearCurtain},'advance');assert.equal(s.windowReady,false);
    const cue=s.advance(.1,{nearCurtain});assert.ok(cue.includes('glass'));assert.ok(cue.includes('window-ready'));assert.equal(s.windowReady,true);
    assert.equal(tick(s,10,{nearCurtain},'advance').includes('window-ready'),false);
  }
  const s=createChapterState();s.restore('awake');tick(s,20,{nearCurtain:true},'advance');assert.equal(s.windowReady,false,'Exploring before the phone cannot trigger the story out of order');
});

test('Reveal releases movement at 1.2 seconds but the entrance stays locked until the observer finishes',()=>{
  const s=createChapterState();s.restore('window');s.openCurtain();
  tick(s,1.1,{},'advance');assert.equal(s.canMove,false);assert.equal(s.canOpenDoor,false);
  s.advance(.1);assert.equal(s.canMove,true);assert.equal(s.canOpenDoor,false);assert.equal(s.enterCorridor(),false);
  s.setPaused(true);const time=s.stageTime;tick(s,10,{},'advance');assert.equal(s.stageTime,time);assert.equal(s.canMove,false);
  s.setPaused(false);tick(s,16,{},'advance');assert.equal(s.canMove,true);assert.equal(s.canOpenDoor,false);
  tick(s,1,{},'advance');assert.equal(s.canOpenDoor,true);assert.equal(s.enterCorridor(),true);
});

test('Completed door attention and adult approach remain credited when the player looks away',()=>{
  const s=createCorridorState();s.restore('corridor-enter');
  for(let i=0;i<100&&s.stage!=='door048-help';i++)s.update(.1,at(0,-4.15));
  assert.equal(s.stage,'door048-help');tick(s,1,at(0,-4.15,{lookingAt048:true}));
  assert.ok(tick(s,.2,at(0,-4.15)).includes('door048-help-stop'));
  s.restore('adult-seen');tick(s,.4,at(0,-7,{lookingAtAdult:true}));
  assert.ok(tick(s,1.1,at(0,-7)).includes('adult-retreat'),'The completed approach does not demand a precise sustained aim');
});

test('Chapter 03 accepts its archive directly; optional camera feeds do not become an access puzzle',()=>{
  const s=createControlRoomState();s.update(.1,at(1,-17.5));
  assert.ok(s.availableActions.includes('archive'));assert.deepEqual(s.interact('archive'),['archive-start']);
  tick(s,3.9,at(1,-17.5,{viewingArchive:true}));assert.equal(s.canUnlock,false);
  assert.ok(s.update(.1,at(1,-17.5,{viewingArchive:true})).includes('archive-finished'));assert.equal(s.canUnlock,true);
  s.update(.1,at(0,-19.3));assert.deepEqual(s.interact('unlock'),['passage-unlock']);
});

test('Archive closure and pause retain actual watched time, and Chapter 03 hands off at the physical farm threshold',()=>{
  const s=createControlRoomState();s.update(.1,at(1,-17.5));s.interact('archive');tick(s,2,at(1,-17.5));
  tick(s,20,at(1,-17.5,{viewingArchive:false}));assert.equal(s.canUnlock,false);
  assert.deepEqual(s.interact('archive'),['archive-resume']);s.setPaused(true);tick(s,20,at(1,-17.5));s.setPaused(false);
  assert.ok(tick(s,2,at(1,-17.5)).includes('archive-finished'));
  s.update(.1,at(0,-19.3));s.interact('unlock');s.update(.1,at(0,-25.1,{exitDoorOpen:true}));assert.equal(s.complete,false);
  assert.deepEqual(s.update(.1,at(0,-25.3,{exitDoorOpen:true})),['chapter03-complete','farm-enter']);
  assert.deepEqual(tick(s,10,at(0,-25.3,{exitDoorOpen:true})),[]);
});

test('Chapter 04 reveal requires a nearby manual action and an actually open door',()=>{
  const s=createFarmState();assert.deepEqual(s.update(.1,at(0,-25.3)),['farm-threshold']);
  tick(s,30,at(0,-26.5,{revealDoorOpen:true}));assert.equal(s.revealed,false);
  assert.deepEqual(s.interact('feeding-apparatus'),[]);
  s.update(.1,at(0,-25.3));assert.deepEqual(s.interact('reveal-door'),['reveal-door-open']);
  tick(s,10,at(0,-26.5));assert.equal(s.revealed,false);
  assert.deepEqual(s.update(.1,at(0,-26.5,{revealDoorOpen:true})),['farm-revealed']);
});

test('Apparatus runs an eight-second cycle; CCTV and the rear barrier react to actual movement',()=>{
  const s=enterFarm();tick(s,30,at(0,-38,{lookingAtFeeding:true}));assert.equal(s.feedingStarted,false,'No distant attention or walking auto-runs the panel');
  s.update(.1,at(-4.9,-30.4));assert.deepEqual(s.interact('feeding-apparatus'),['feeding-panel-inspected','feeding-start']);
  assert.equal(s.identified049,false,'049 identification is optional');
  const before=tick(s,7.9,at(-4.9,-30.4));assert.ok(before.includes('feeding-midpoint'));assert.equal(s.feedingComplete,false);
  assert.deepEqual(s.update(.1,at(-4.9,-30.4)),['feeding-complete','conditioning-cue']);
  tick(s,20,at(-4.9,-34));assert.equal(s.barrierClosed,false,'Exploring the second observation window stays safe');
  assert.deepEqual(s.update(.1,at(0,-38)),['security-detected']);
  tick(s,30,at(0,-39));assert.equal(s.barrierClosed,false,'The barrier cannot close across the player');
  assert.deepEqual(s.update(.1,at(0,-42.1)),['rear-barrier-close']);
  assert.ok(tick(s,1.2,at(0,-42.1)).includes('farm-blackout'));assert.equal(s.blackout,true);
});

test('Close glass observation can inspect the apparatus; the real gallery and second spur remain valid',()=>{
  const s=enterFarm();s.update(.1,at(-4.8,-30.4));
  assert.ok(tick(s,.9,at(-4.8,-30.4,{lookingAtGlass:true})).includes('feeding-start'));
  tick(s,8,at(-4.9,-32.8));assert.equal(s.feedingComplete,true,'The linking gallery does not freeze the cycle');
  assert.ok(s.update(.1,at(-4.8,-34,{lookingAtConditioning:true})).includes('conditioning-observed'));
  const elapsed=s.elapsed;s.update(.1,at(-2.5,-34));assert.ok(s.elapsed>elapsed,'The second spur belongs to the same scene');
});

test('Blackout has no blind death timer; manual lever and open stair gate are required to finish',()=>{
  const s=createFarmState();s.restore('farm-blackout');s.update(.1,at(0,-43));
  const events=tick(s,300,at(0,-43));assert.equal(s.complete,false);assert.equal(s.hazardEnabled,false);assert.deepEqual(events,['emergency-power']);
  assert.deepEqual(s.interact('emergency-lever'),[],'A distant lever cannot be operated');
  s.update(.1,at(.2,-44.5,{flashlightOn:true}));assert.deepEqual(s.interact('emergency-lever'),['escape-gate-open']);
  tick(s,20,at(12.4,-49));assert.equal(s.complete,false,'Physical gate confirmation is required');
  assert.deepEqual(s.update(.1,at(12.4,-49,{exitGateOpen:true})),['stair-entered','chapter04-complete']);
  assert.deepEqual(tick(s,20,at(12.4,-49,{exitGateOpen:true})),[]);
});

test('Farm pause freezes actions, invalid poses cannot operate remotely, and every checkpoint restores physical flags',()=>{
  const s=createFarmState();s.restore('farm-blackout');s.update(.1,at(.2,-44.5));s.setPaused(true);const elapsed=s.elapsed;
  tick(s,20,at(12.4,-49,{exitGateOpen:true}));assert.equal(s.elapsed,elapsed);assert.deepEqual(s.interact('emergency-lever'),[]);
  s.setPaused(false);s.update(.1,at(20,-40));assert.deepEqual(s.interact('emergency-lever'),[]);
  for(const [index,cp] of FARM_CHECKPOINTS.entries()){
    s.restore(cp);assert.equal(s.checkpoint,cp);assert.equal(s.revealed,index>=1);assert.equal(s.feedingComplete,index>=2);
    assert.equal(s.barrierClosed,index>=3);assert.equal(s.blackout,index>=3);assert.equal(s.escapeOpen,index>=4);assert.equal(s.complete,index>=5);
    assert.deepEqual(s.interact('reveal-door'),[],'Restore clears the last interaction pose');
  }
  assert.equal(s.restore('invalid'),'farm-threshold');assert.equal(s.complete,false);
  assert.deepEqual(s.update(NaN,at(0,-25.3)),[]);assert.deepEqual(s.update(.1,{position:[0,0,NaN]}),[]);
});
test('farm reveal door remains usable after stepping back into the real connecting passage',()=>{
  const farm=createFarmState();farm.restore('farm-threshold');
  farm.update(.1,{position:[0,1.47,-24.2]});
  assert.ok(farm.interact('reveal-door').includes('reveal-door-open'));
});
