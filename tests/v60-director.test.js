import test from 'node:test';
import assert from 'node:assert/strict';
import {createNarrativeDirector} from '../v60/shared/director.js';

function advance(d,seconds,input={}){
  const cues=[];for(let n=0;n<Math.ceil(seconds/.1);n++)for(const cue of d.update(.1,input))cues.push({...cue,at:d.elapsed});return cues;
}
const ids=cues=>cues.map(cue=>cue.id);

test('wake and phone establish involuntary captivity and escape through short, spaced lines',()=>{
  const d=createNarrativeDirector();d.event('awake');
  const first=advance(d,1);assert.deepEqual(ids(first),['wake-memory']);assert.match(first[0].text,/누가 나를/);
  d.event('phone');const second=advance(d,10);assert.deepEqual(ids(second),['phone-no-signal']);
  assert.match(second[0].text,/나가야 해/);assert.ok(second[0].at-first[0].at>=7);
  d.event('awake');d.event('phone');assert.deepEqual(advance(d,15),[]);
});

test('a direct door check replaces queued exposition; the external latch remains an immediate diegetic cue',()=>{
  const d=createNarrativeDirector();d.event('awake');d.event('phone');d.event('lockeddoor');
  const early=advance(d,.4,{captionBusy:true});assert.deepEqual(ids(early),['outside-lock-sound']);
  const later=advance(d,9);assert.deepEqual(ids(later),['outside-lock']);assert.match(later[0].text,/잠겨 있잖아/);
  for(let n=0;n<20;n++)d.event('lockeddoor');assert.deepEqual(advance(d,10),[]);
});

test('curtain sequence clears pending speech and keeps its silence until the observer has finished',()=>{
  const d=createNarrativeDirector();d.event('phone');d.event('curtain');
  assert.deepEqual(advance(d,18,{revealActive:true,lookingAtDoor:true}),[]);
  d.event('observed');const cues=advance(d,4);assert.deepEqual(ids(cues),['observed-escape']);
  assert.equal(cues[0].text,'나를 보고 있어.');
});

test('pause and invalid delta cannot advance queues; busy captions expire stale dialogue instead of piling it up',()=>{
  const d=createNarrativeDirector();d.event('awake');
  assert.deepEqual(advance(d,20,{paused:true}),[]);assert.equal(d.elapsed,0);
  for(const dt of [NaN,Infinity,0,-1])assert.deepEqual(d.update(dt),[]);
  assert.deepEqual(advance(d,13,{captionBusy:true}),[]);assert.deepEqual(advance(d,3),[]);assert.equal(d.diagnostics.expired,1);
});

test('room surveillance cues require an investigation and an away-return look, not walking alone',()=>{
  const d=createNarrativeDirector();assert.deepEqual(advance(d,8,{lookingAtDoor:false,lookingAtPhone:false}),[]);
  d.event('lockeddoor');advance(d,9,{lookingAtDoor:true});
  const away=advance(d,2,{lookingAtDoor:false,lookingAtPhone:false});assert.ok(ids(away).includes('room-wall-step'));
  const returning=advance(d,8,{lookingAtDoor:true});assert.ok(ids(returning).includes('room-return-watch'));
  assert.equal(returning.find(x=>x.id==='room-return-watch').visual,'room-watch');
  assert.deepEqual(advance(d,10,{lookingAtDoor:true}),[]);
});

test('corridor following answers a checked door or observed camera plus an actual look back',()=>{
  const d=createNarrativeDirector();d.reset({chapter:2});
  assert.deepEqual(advance(d,3,{chapter:2,position:[0,1.47,-5],lookingBehind:true}),[]);
  d.event('door048-attempt',{chapter:2});assert.deepEqual(advance(d,3,{chapter:2,position:[0,1.47,-5],lookingBehind:false}),[]);
  const cues=advance(d,3,{chapter:2,position:[0,1.47,-5],lookingBehind:true});assert.deepEqual(ids(cues),['follow-turn']);
  assert.equal(cues[0].sound,'corridor-follow');assert.deepEqual(cues[0].position,[.35,1.05,-2]);
  assert.deepEqual(advance(d,20,{chapter:2,position:[0,1.47,-8],lookingBehind:true}),[]);
});

test('opening a record is not enough for its conclusion; completion earns one brief inference',()=>{
  const d=createNarrativeDirector();d.reset({chapter:3});d.event('archive-start',{chapter:3});
  assert.deepEqual(advance(d,5),[]);d.event('archive-finished',{chapter:3});
  const cues=advance(d,3);assert.deepEqual(ids(cues),['before-waking']);assert.match(cues[0].text,/자는 동안에도/);
  d.reset({chapter:3,checkpoint:'archive-viewed'});d.event('archive-finished');assert.deepEqual(advance(d,10),[]);
});

test('bypassing the farm apparatus yields bounded spatial attention cues without changing gameplay progress',()=>{
  const d=createNarrativeDirector();d.reset({chapter:4});
  assert.deepEqual(advance(d,2,{position:[-4.8,1.47,-30.4]}),[]);
  const cues=advance(d,20,{position:[0,1.47,-38]});assert.deepEqual(ids(cues),['feeding-attention-1','feeding-attention-2']);
  assert.deepEqual(cues[0].position,[-4.9,1.05,-31.55]);assert.ok(cues.every(cue=>!cue.text));
  assert.deepEqual(advance(d,30,{position:[0,1.47,-44]}),[]);
  d.reset({chapter:4,checkpoint:'feeding-complete'});assert.deepEqual(advance(d,30,{position:[0,1.47,-44]}),[]);
});

test('chapter handoff clears unsaid cues, while new-game reset restores fresh direction',()=>{
  const d=createNarrativeDirector();d.event('awake');d.event('phone');
  assert.deepEqual(advance(d,12,{chapter:2}),[]);assert.equal(d.pending.length,0);
  d.reset({chapter:1});d.event('awake');assert.deepEqual(ids(advance(d,1)),['wake-memory']);
  d.reset({chapter:4});d.event('blackout');d.event('lever');const cues=advance(d,8);
  assert.deepEqual(ids(cues),['escape-now']);assert.ok(cues[0].text.includes('열렸어'));
  d.event('complete');assert.deepEqual(advance(d,30),[]);
});


test('visible human actions earn plain-language reactions backed by shipped voice IDs',()=>{
  const d=createNarrativeDirector();d.reset({chapter:4});
  d.event('feeding-start');assert.deepEqual(advance(d,4),[]);
  d.event('feeding-midpoint');const waiting=advance(d,3);
  assert.deepEqual(ids(waiting),['people-waiting']);
  assert.equal(waiting[0].text,'저 사람들, 뭐 하는 거야?');
  assert.equal(waiting[0].voiceId,'YoonseoFarmHumans');
  d.event('conditioning-observed');const understood=advance(d,8);
  assert.deepEqual(ids(understood),['people-kept']);
  assert.equal(understood[0].text,'사람을 가둬 놓고 키우는 거야?');
  assert.equal(understood[0].voiceId,'YoonseoFarmTruth');
  assert.ok(understood[0].at-waiting[0].at>=7);
  d.event('conditioning-observed');assert.deepEqual(advance(d,20),[]);
});
