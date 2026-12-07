import test from 'node:test';
import assert from 'node:assert/strict';
import {createCorridorState,CORRIDOR_CHECKPOINTS} from '../v35/chapter02/state.js';
const at=(z,extra={})=>({position:[0,1.47,z],...extra});
function tick(s,seconds,input){const out=[];for(let i=0;i<Math.round(seconds*10);i++)out.push(...s.update(.1,input));return out;}
function until(s,stage,input,limit=20){const out=[];for(let i=0;s.stage!==stage&&i<limit*10;i++)out.push(...s.update(.1,input));assert.equal(s.stage,stage);return out;}

test('V35 corridor cannot be completed by walking to its end or waiting',()=>{
  const s=createCorridorState();const events=tick(s,120,at(-14));
  assert.equal(s.stage,'door048-help');assert.equal(s.canOpenControl,false);
  assert.equal(events.includes('door048-help-stop'),false);
  assert.deepEqual(s.interact('control-door'),[]);
  assert.deepEqual(s.interact('door048'),[],'A distant handle cannot be used');
});

test('048 handle attempt is spatial, queued before speech, and leaves a real silence before coo',()=>{
  const s=createCorridorState();s.update(.1,at(-3.8));
  assert.deepEqual(s.interact('door048'),['door048-attempt']);
  assert.deepEqual(s.interact('door048'),[],'No repeated handle-event spam');
  const beginning=until(s,'door048-help',at(-3.8));assert.ok(beginning.includes('door048-help'));
  assert.deepEqual(tick(s,1.1,at(-3.8)),[],'At least a fragment of help is audible');
  assert.deepEqual(tick(s,.1,at(-3.8)),['door048-help-stop']);
  assert.deepEqual(tick(s,1.4,at(-3.8)),[]);
  assert.deepEqual(tick(s,.1,at(-3.8)),['door048-coo']);
});

test('Close deliberate attention to 048 works without an E press or narrow aiming puzzle',()=>{
  const s=createCorridorState();until(s,'door048-help',at(-4.15));
  tick(s,2,at(-4.15));assert.equal(s.stage,'door048-help');
  assert.ok(tick(s,1,at(-4.15,{lookingAt048:true})).includes('door048-help-stop'));
});

test('CCTV motor guides attention; walking alone cannot count as observing it',()=>{
  const s=createCorridorState();s.restore('door048-silent');
  const before=until(s,'cctv-tracking',at(-8));assert.ok(before.includes('cctv-track'));
  tick(s,10,at(-8));assert.equal(s.stage,'cctv-tracking');
  assert.ok(tick(s,.8,at(-8,{lookingAtCctv:true})).includes('cctv-settled'));
  const early=createCorridorState();early.restore('door048-silent');until(early,'cctv-tracking',at(-8));
  tick(early,.8,at(-8,{lookingAtCctv:true}));
  assert.ok(tick(early,2,at(-8)).includes('cctv-settled'),'A completed observation stays credited when looking away');
});

test('Adult retreat waits for the real actor, then blackout and an explicit door action lead into Chapter 03',()=>{
  const s=createCorridorState();s.restore('cctv-seen');
  const all=until(s,'adult-watching',at(-7,{lookingAtAdult:true}));
  assert.ok(all.includes('adult-appeared'));assert.ok(all.includes('adult-observed'));
  assert.ok(until(s,'adult-retreating',at(-7,{lookingAtAdult:true})).includes('adult-retreat'));
  assert.deepEqual(tick(s,20,at(-7)),[],'No timeout pretends that the actor has retreated');
  assert.deepEqual(s.update(.1,{position:[1.7,1.47,-10.1],adultRetreated:true}),['rear-door-slam'],'Following the bird into the real side bay cannot freeze progression');
  const scare=until(s,'control-ready',at(-11,{adultRetreated:true}));
  assert.deepEqual(scare,['corridor-blackout','blackout-step-2','blackout-step-3','corridor-power-return','control-ready']);
  tick(s,10,at(-13.4));assert.equal(s.stage,'control-ready');
  assert.deepEqual(s.interact('control-door'),['control-unlock']);
  assert.deepEqual(s.interact('control-door'),[]);
  tick(s,10,at(-17));assert.equal(s.complete,false,'Actual door must be open');
  assert.deepEqual(s.update(.1,at(-17,{controlDoorOpen:true})),['control-entered','chapter02-complete']);
  assert.equal(s.complete,true);assert.deepEqual(tick(s,20,at(-17,{controlDoorOpen:true})),[]);
});

test('Pause freezes observations and interaction, while checkpoints never replay completed scares',()=>{
  const s=createCorridorState();s.restore('cctv-seen');s.update(.1,at(-7));s.setPaused(true);
  const time=s.elapsed;assert.deepEqual(tick(s,20,at(-7,{lookingAtAdult:true,adultRetreated:true})),[]);
  assert.deepEqual(s.interact('control-door'),[]);assert.equal(s.elapsed,time);
  s.setPaused(false);assert.equal(s.stage,'cctv-seen');
  for(const cp of CORRIDOR_CHECKPOINTS){
    s.restore(cp);assert.equal(s.checkpoint,cp);assert.deepEqual(s.interact('door048'),[],'Restore clears stale interaction pose');
  }
  s.restore('control-open');assert.equal(s.canOpenControl,true);
  const restored=tick(s,1,at(-13.4));assert.deepEqual(restored,[],'Opened control door does not replay bird, blackout or voices');
  assert.equal(s.restore('corrupt'),'corridor-enter');assert.equal(s.complete,false);
  assert.deepEqual(s.update(NaN,at(-4)),[]);assert.deepEqual(s.update(.1,{position:[0,0,NaN]}),[]);
  s.update(.1,at(-3.8));s.update(.1,{position:[20,1.47,-4]});assert.deepEqual(s.interact('door048'),[]);
});
