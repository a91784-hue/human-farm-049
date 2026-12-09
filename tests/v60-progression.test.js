import test from 'node:test';
import assert from 'node:assert/strict';
import {createControlRoomState} from '../v60/chapter03/state.js';
import {createFarmState} from '../v60/chapter04/state.js';

const archive=[1.35,1.47,-18.88],monitor=[-1.42,1.47,-18.94],unlock=[.83,1.47,-20.09];
function advance(story,seconds,input){const events=[];for(let i=0;i<Math.round(seconds*10);i++)events.push(...story.update(.1,input));return events;}

test('V60 closing an unfinished archive leaves the exit responsive and the live monitor usable',()=>{
  const story=createControlRoomState();story.update(.1,{position:archive});
  assert.deepEqual(story.interact('archive'),['archive-start']);
  advance(story,1,{position:archive,viewingArchive:true});
  advance(story,5,{position:archive,viewingArchive:false});
  assert.equal(story.archiveViewed,false,'A closed recording cannot earn evidence');
  assert.ok(story.availableActions.includes('monitor'));
  assert.ok(story.availableActions.includes('archive'));

  story.update(.1,{position:unlock,viewingArchive:false});
  assert.deepEqual(story.interact('unlock'),['unlock-unavailable'],'The locked device answers instead of silently ignoring E');
  assert.equal(story.canExit,false);
  story.update(.1,{position:monitor,viewingArchive:false});
  assert.deepEqual(story.interact('monitor'),['monitor-049']);
  assert.equal(story.stage,'feeds');assert.equal(story.feed,'049');
  advance(story,.8,{position:monitor,viewingMonitor:true});
  assert.deepEqual(story.interact('camera-next'),['camera-047']);

  story.update(.1,{position:archive,viewingMonitor:false});
  assert.deepEqual(story.interact('archive'),['archive-start']);
  advance(story,3.9,{position:archive,viewingArchive:true});
  assert.equal(story.archiveViewed,false,'Returning after another device restarts the four-second record');
  assert.ok(story.update(.1,{position:archive,viewingArchive:true}).includes('archive-finished'));
  story.update(.1,{position:unlock,viewingArchive:false});
  assert.deepEqual(story.interact('unlock'),['passage-unlock']);
  assert.equal(story.canExit,true,'Other CCTV channels remain optional');
  assert.ok(story.update(.1,{position:[0,1.47,-25.3],exitDoorOpen:true}).includes('farm-enter'));
});

test('V60 a suspended archive can resume, and replaying old evidence never re-locks the earned exit',()=>{
  const story=createControlRoomState();story.update(.1,{position:archive});story.interact('archive');
  advance(story,1.5,{position:archive,viewingArchive:true});
  story.update(.1,{position:archive,viewingArchive:false});
  assert.deepEqual(story.interact('archive'),['archive-resume']);
  assert.ok(advance(story,2.5,{position:archive,viewingArchive:true}).includes('archive-finished'));
  story.interact('archive');
  story.update(.1,{position:unlock,viewingArchive:false});
  assert.deepEqual(story.interact('unlock'),['passage-unlock']);
  assert.equal(story.stage,'passage-open');assert.equal(story.canExit,true);
});

test('V60 observing the occupied window starts feeding without requiring the empty 049 window',()=>{
  const story=createFarmState();story.restore('farm-revealed');
  const resident={position:[-5,1.47,-34],lookingAtConditioning:true};
  advance(story,.4,resident);advance(story,.2,{...resident,lookingAtConditioning:false});
  assert.deepEqual(advance(story,.8,resident),[],'A brief interrupted glance is not enough');
  const events=story.update(.1,resident);
  assert.ok(events.includes('feeding-observed'));assert.ok(events.includes('feeding-start'));
  assert.equal(story.identified049,false);assert.equal(story.feedingStarted,true);
  assert.ok(advance(story,8,resident).includes('conditioning-cue'));
  assert.equal(story.feedingComplete,true);
  assert.ok(story.update(.1,{position:[0,1.47,-39]}).includes('security-detected'));
  assert.ok(story.update(.1,{position:[0,1.47,-43]}).includes('rear-barrier-close'));
  assert.ok(advance(story,1.2,{position:[0,1.47,-43]}).includes('farm-blackout'));
  story.update(.1,{position:[.67,1.47,-44.8]});
  assert.deepEqual(story.interact('emergency-lever'),['escape-gate-open']);
  assert.ok(story.update(.1,{position:[12.3,1.47,-49],exitGateOpen:true}).includes('chapter04-complete'));
});

test('V60 feeding still requires bounded observation or a real apparatus interaction',()=>{
  const story=createFarmState();story.restore('farm-revealed');
  advance(story,3,{position:[-5,1.47,-34],lookingAtConditioning:false});
  advance(story,3,{position:[0,1.47,-34],lookingAtConditioning:true});
  advance(story,3,{position:[0,1.47,-48],lookingAtConditioning:false});
  assert.equal(story.feedingStarted,false,'Walking past, aiming from afar or reaching the end cannot auto-trigger feeding');
  assert.equal(story.canUseLever,false);
  story.update(.1,{position:[-4.9,1.47,-31.55]});
  const events=story.interact('feeding-apparatus');
  assert.ok(events.includes('feeding-panel-inspected'));assert.ok(events.includes('feeding-start'));
  assert.deepEqual(story.interact('feeding-apparatus'),[],'A repeated E press cannot restart the event');
});
