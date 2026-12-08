import test from 'node:test';
import assert from 'node:assert/strict';
import {createCorridorState,CORRIDOR_CHECKPOINTS} from '../v50/chapter02/state.js';

const nearDoor=[.04,1.47,-14.13];
function tick(state,seconds,input){const events=[];for(let t=0;t<seconds-1e-8;t+=.05)events.push(...state.update(.05,input));return events;}
function walk(state,from,to,seconds=8){const events=[];const n=Math.ceil(seconds/.05);for(let i=0;i<=n;i++)events.push(...state.update(.05,{position:from.map((v,j)=>v+(to[j]-v)*i/n)}));return events;}

// Reproduces the publicly reported route: walk past 048 without pressing E,
// reach the visible control-room handle, then press E once.
test('control-room handle works after walking past optional 048 interaction',()=>{
  const state=createCorridorState();
  const events=walk(state,[0,1.47,-1],nearDoor);
  assert.ok(events.includes('door048-help'));
  assert.equal(state.stage,'door048-help');
  assert.deepEqual(tick(state,30,{position:nearDoor}),[],'waiting never opens the exit automatically');
  assert.equal(state.complete,false);
  assert.deepEqual(state.interact('control-door'),['control-route-shortcut','control-unlock']);
  assert.equal(state.stage,'control-opening');assert.equal(state.canOpenControl,true);
  assert.equal(state.checkpoint,'control-open');assert.equal(state.complete,false);
  assert.deepEqual(state.interact('control-door'),[],'repeated E does not restart cues or the door');
  assert.deepEqual(tick(state,20,{position:nearDoor,controlDoorOpen:true}),[],'remaining outside cannot complete the chapter');
  assert.deepEqual(state.update(.05,{position:[0,1.47,-16],controlDoorOpen:false}),[],'closed geometry still blocks completion');
  assert.deepEqual(state.update(.05,{position:[0,1.47,-16],controlDoorOpen:true}),['control-entered','chapter02-complete']);
});

test('manual exit recovers every unfinished corridor checkpoint without retracing optional cues',()=>{
  for(const checkpoint of CORRIDOR_CHECKPOINTS.slice(0,5)){
    const state=createCorridorState();state.restore(checkpoint);
    state.update(.05,{position:nearDoor});
    const events=state.interact('control-door');
    assert.ok(events.includes('control-unlock'),checkpoint);
    assert.equal(state.checkpoint,'control-open');assert.equal(state.complete,false);
    if(checkpoint==='corridor-blackout')assert.deepEqual(events,['control-unlock']);
    else assert.deepEqual(events,['control-route-shortcut','control-unlock']);
    assert.deepEqual(tick(state,20,{position:nearDoor,adultRetreated:true}),[],'deferred help, bird and blackout must not replay after opening');
  }
});

test('door interaction requires current nearby valid position and stops while paused',()=>{
  const state=createCorridorState();
  assert.deepEqual(state.interact('control-door'),[]);
  state.update(.05,{position:[0,1.47,-4.15]});assert.deepEqual(state.interact('control-door'),[]);
  state.update(.05,{position:[0,6,-14.13]});assert.deepEqual(state.interact('control-door'),[],'not through a different floor');
  state.update(.05,{position:nearDoor});state.setPaused(true);assert.deepEqual(state.interact('control-door'),[]);
  state.setPaused(false);state.update(.05,{position:[.04,NaN,-14.13]});assert.deepEqual(state.interact('control-door'),[],'invalid pose clears stale proximity');
  state.update(.05,{position:nearDoor});state.update(.05,{position:[8,1.47,-14.13]});assert.deepEqual(state.interact('control-door'),[],'outside the corridor is not usable proximity');
  state.update(.05,{position:nearDoor});assert.ok(state.interact('control-door').includes('control-unlock'));
});

test('normal 048 investigation retains its authored cues and does not emit the shortcut',()=>{
  const state=createCorridorState(),events=[];
  state.update(.05,{position:[0,1.47,-3.1]});events.push(...state.interact('door048'));
  events.push(...walk(state,[0,1.47,-3.1],[0,1.47,-9],5));
  events.push(...tick(state,18,{position:[0,1.47,-9],adultRetreated:true}));
  assert.equal(state.stage,'control-ready');
  const ordered=['door048-attempt','door048-help','door048-help-stop','door048-coo','cctv-track','cctv-settled','adult-appeared','adult-observed','adult-retreat','rear-door-slam','corridor-blackout','control-ready'];
  let prior=-1;for(const name of ordered){const next=events.indexOf(name);assert.ok(next>prior,name);prior=next;}
  assert.equal(events.includes('control-route-shortcut'),false);
  walk(state,[0,1.47,-9],nearDoor,3);
  assert.deepEqual(state.interact('control-door'),['control-unlock']);
});

test('opened checkpoint requires crossing and completed checkpoint never reopens or repeats events',()=>{
  const state=createCorridorState();state.restore('control-open');state.update(.05,{position:nearDoor});
  assert.deepEqual(state.interact('control-door'),[]);assert.equal(state.complete,false);
  assert.deepEqual(state.update(.05,{position:[0,1.47,-16],controlDoorOpen:true}),['control-entered','chapter02-complete']);
  assert.deepEqual(state.interact('control-door'),[]);
  state.restore('chapter02-complete');assert.deepEqual(state.update(.05,{position:nearDoor}),[]);assert.deepEqual(state.interact('control-door'),[]);
});

test('control handle uses the same two-metre horizontal boundary as its on-screen prompt',()=>{
  for(const eyeY of [.4,1.47,2.3]){
    const state=createCorridorState();state.update(.05,{position:[0,eyeY,-13.2]});
    assert.ok(state.interact('control-door').includes('control-unlock'),'boundary eye height '+eyeY);
  }
  for(const position of [[0,1.47,-13.19],[0,.39,-14.13],[0,2.31,-14.13]]){
    const state=createCorridorState();state.update(.05,{position});
    assert.deepEqual(state.interact('control-door'),[],JSON.stringify(position));
  }
});
