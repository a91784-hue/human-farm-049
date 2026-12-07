import test from 'node:test';
import assert from 'node:assert/strict';
import {createControlRoomState,CONTROL_CHECKPOINTS,ARCHIVE_RECORD} from '../v35/chapter03/state.js';
const at=(x,z,extra={})=>({position:[x,1.47,z],...extra});
const monitor=at(-.9,-17.5),archive=at(1,-17.5),unlock=at(.5,-19.3),exit=at(0,-25);
function tick(s,seconds,input){const out=[];for(let i=0;i<Math.round(seconds*10);i++)out.push(...s.update(.1,input));return out;}
function seeFeeds(s){
  s.update(.1,monitor);assert.deepEqual(s.interact('monitor'),['monitor-049']);
  tick(s,.8,monitor);assert.deepEqual(s.interact('camera-next'),['camera-047']);
  tick(s,.8,monitor);assert.deepEqual(s.interact('camera-next'),['camera-048']);
  return tick(s,.8,monitor);
}

test('Control-room entry and walking never auto-select evidence or complete Chapter 03',()=>{
  const s=createControlRoomState();assert.deepEqual(s.update(.1,at(0,-16)),['control-entered']);
  tick(s,120,exit);assert.equal(s.complete,false);assert.equal(s.checkpoint,'control-enter');
  assert.deepEqual(s.interact('archive'),[]);assert.deepEqual(s.interact('unlock'),[]);
});

test('Own room and both other feeds require explicit selection and real viewing time',()=>{
  const s=createControlRoomState();s.update(.1,monitor);
  assert.deepEqual(s.interact('camera-next'),[]);
  assert.deepEqual(s.interact('monitor'),['monitor-049']);assert.equal(s.feed,'049');
  assert.deepEqual(s.interact('camera-next'),[],'Rapid repeated E cannot skip every feed');
  tick(s,10,{...monitor,viewingMonitor:false});assert.deepEqual(s.interact('camera-next'),[]);
  tick(s,.8,monitor);assert.equal(s.checkpoint,'monitor-viewed');
  assert.deepEqual(s.interact('camera-next'),['camera-047']);tick(s,.8,monitor);
  assert.deepEqual(s.interact('camera-next'),['camera-048']);
  assert.ok(tick(s,.8,monitor).includes('feeds-observed'));assert.equal(s.checkpoint,'feeds-seen');
  assert.ok(s.availableActions.includes('archive'));
});

test('Archive is explicitly selected at the separate device and predates waking',()=>{
  const s=createControlRoomState();s.update(.1,archive);
  assert.deepEqual(s.interact('archive'),['archive-unavailable']);
  seeFeeds(s);s.update(.1,at(-1.8,-16));assert.deepEqual(s.interact('archive'),[],'Cannot play a distant archive remotely');
  s.update(.1,archive);assert.deepEqual(s.interact('archive'),['archive-start']);
  assert.equal(s.feed,'archive049');assert.equal(s.archivePlaying,true);
  assert.ok(ARCHIVE_RECORD.timestamp<ARCHIVE_RECORD.awakeningTimestamp);
  assert.deepEqual(s.interact('archive'),[],'Repeated action does not restart playback');
});

test('Closing archive or pausing cannot consume the recording; completion exposes the exit device',()=>{
  const s=createControlRoomState();seeFeeds(s);s.update(.1,archive);s.interact('archive');
  tick(s,20,{...archive,viewingArchive:false});assert.equal(s.archiveViewed,false);assert.equal(s.stageTime,0);
  tick(s,3,archive);s.setPaused(true);const elapsed=s.elapsed;
  tick(s,20,archive);assert.equal(s.elapsed,elapsed);assert.equal(s.archiveViewed,false);assert.deepEqual(s.interact('unlock'),[]);
  s.setPaused(false);assert.ok(tick(s,4,archive).includes('archive-finished'));
  assert.equal(s.checkpoint,'archive-viewed');assert.equal(s.canUnlock,true);
});

test('Unlock requires recorded evidence and a real device action, followed by open physical passage crossing',()=>{
  const s=createControlRoomState();s.update(.1,unlock);
  assert.deepEqual(s.interact('unlock'),['unlock-unavailable']);
  s.restore('archive-viewed');s.update(.1,unlock);
  tick(s,20,exit);assert.equal(s.canExit,false);assert.equal(s.complete,false);
  s.update(.1,unlock);assert.deepEqual(s.interact('unlock'),['passage-unlock']);
  assert.deepEqual(s.interact('unlock'),[]);assert.equal(s.checkpoint,'passage-open');
  tick(s,10,exit);assert.equal(s.complete,false,'Geometry openness is independently verified');
  assert.deepEqual(s.update(.1,{...at(0,-21),exitDoorOpen:true}),['passage-entered']);
  assert.equal(s.complete,false);assert.deepEqual(s.update(.1,{...exit,exitDoorOpen:true}),['chapter03-complete']);
  assert.deepEqual(tick(s,30,{...exit,exitDoorOpen:true}),[]);
});

test('Every checkpoint restores safe device state without stale interactions or replayed ending',()=>{
  const s=createControlRoomState();
  for(const cp of CONTROL_CHECKPOINTS){s.restore(cp);assert.equal(s.checkpoint,cp);assert.deepEqual(s.interact('unlock'),[]);}
  s.restore('archive-viewed');assert.equal(s.archiveViewed,true);assert.equal(s.canUnlock,true);
  s.restore('passage-open');assert.equal(s.canExit,true);assert.deepEqual(tick(s,1,monitor),[]);
  s.restore('chapter03-complete');assert.equal(s.complete,true);assert.deepEqual(tick(s,1,exit),[]);
  assert.equal(s.restore({checkpoint:'archive-viewed'}),'control-enter');assert.equal(s.canUnlock,false);
  assert.deepEqual(s.update(-1,monitor),[]);assert.deepEqual(s.update(.1,{position:[0,Infinity,-18]}),[]);
  s.update(.1,monitor);s.update(.1,at(9,-18));assert.deepEqual(s.interact('monitor'),[]);
});

test('Revisiting a feed after seeing the archive cannot roll back the save or revoke exit access',()=>{
  const s=createControlRoomState();s.restore('archive-viewed');s.update(.1,monitor);
  s.interact('monitor');tick(s,1,monitor);assert.equal(s.checkpoint,'archive-viewed');assert.equal(s.canUnlock,true);
  s.update(.1,unlock);s.interact('unlock');s.update(.1,monitor);s.interact('monitor');tick(s,1,monitor);
  assert.equal(s.checkpoint,'passage-open');assert.equal(s.canExit,true);
});
