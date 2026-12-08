import test from 'node:test';
import assert from 'node:assert/strict';
import {createFinalChapterState,FINAL_CHECKPOINTS,FINAL_TIMINGS,FINAL_RESTORE_POSES} from '../v50/chapter05/state.js';

const entry=[12.6,1.47,-49],top=[23,5.07,-49],outside=[25,5.07,-49],near=[30.2,5.07,-49];
function advance(state,seconds,input={position:entry}){const out=[];for(let left=seconds;left>1e-8;left-=.05)out.push(...state.update(Math.min(.05,left),input));return out;}
function exterior(){const s=createFinalChapterState();advance(s,.1,{position:top});assert.deepEqual(s.interact('surface-door'),['surface-door-open']);assert.deepEqual(s.update(.05,{position:outside,exitDoorOpen:true}),['street-entered']);return s;}

test('stairs require nearby manual door action and actual open-door crossing; waiting cannot finish',()=>{
  const s=createFinalChapterState();const events=advance(s,60);
  assert.deepEqual(events,['final-stairs']);assert.equal(s.stage,'stairs');assert.equal(s.canMove,true);
  assert.deepEqual(s.interact('surface-door'),[]);
  s.update(.1,{position:[23,1.47,-49]});assert.deepEqual(s.interact('surface-door'),[],'cannot open the upper door from ground level');
  s.update(.1,{position:top});assert.deepEqual(s.interact('surface-door'),['surface-door-open']);assert.deepEqual(s.interact('surface-door'),[]);
  assert.deepEqual(advance(s,10,{position:outside,exitDoorOpen:false}),[]);assert.equal(s.stage,'opening');
  assert.deepEqual(s.update(.1,{position:outside,exitDoorOpen:true}),['street-entered']);assert.equal(s.checkpoint,'street-enter');
  assert.deepEqual(advance(s,30,{position:outside,exitDoorOpen:true}),['relief']);assert.equal(s.stage,'street','the safe doorway is not an automatic ending trigger');
});

test('real nearby observation earns staggered attention and silence before the ending controller owns completion',()=>{
  const s=exterior();advance(s,FINAL_TIMINGS.settle,{position:outside});
  const observed=advance(s,FINAL_TIMINGS.approach,{position:near});
  assert.deepEqual(observed,['pigeons-noticed','pigeons-attention']);assert.equal(s.checkpoint,'street-observed');assert.equal(s.canMove,true);
  assert.deepEqual(s.finishEnding(),[],'cannot skip to credits before the final sequence');
  assert.deepEqual(advance(s,FINAL_TIMINGS.silence,{position:near}),['city-silence']);assert.equal(s.citySilent,true);
  const ending=advance(s,FINAL_TIMINGS.ending-FINAL_TIMINGS.silence,{position:near});assert.deepEqual(ending,['ending-request']);
  assert.equal(s.canMove,false);assert.equal(s.checkpoint,'ending-start');assert.equal(s.complete,false);
  assert.deepEqual(advance(s,120,{position:near}),[],'no independent timeout skips real ending media');
  assert.deepEqual(s.finishEnding(),['chapter05-complete']);assert.equal(s.complete,true);assert.equal(s.checkpoint,'chapter05-complete');
  assert.deepEqual(s.finishEnding(),[]);assert.deepEqual(s.update(.1,{position:near}),[]);
});

test('broad near/flock gaze and an end-of-alley fallback avoid a precise aiming softlock',()=>{
  for(const kind of ['near','flock','route']){
    const s=exterior();advance(s,3,{position:outside});
    const position=kind==='route'?[37,5.07,-50]:[28.8,5.07,-49];
    const input={position,lookingAtNearPigeon:kind==='near',lookingAtFlock:kind==='flock'};
    const events=advance(s,kind==='route'?2.5:.75,input);
    assert.ok(events.includes('pigeons-attention'),kind);assert.equal(s.stage,'attention');
  }
});

test('pause freezes observation and cinematic completion; media finishing during pause commits on resume',()=>{
  const s=exterior();advance(s,3,{position:outside});advance(s,.5,{position:near});
  const before=s.diagnostics;s.setPaused(true);
  assert.deepEqual(advance(s,30,{position:near,lookingAtNearPigeon:true}),[]);assert.equal(s.elapsed,before.elapsed);assert.deepEqual(s.interact('surface-door'),[]);
  s.setPaused(false);advance(s,.7,{position:near});assert.equal(s.stage,'attention');advance(s,4.8,{position:near});assert.equal(s.stage,'ending');
  s.setPaused(true);assert.deepEqual(s.finishEnding(),[]);assert.equal(s.complete,false);assert.deepEqual(s.update(.1,{position:near}),[]);
  s.setPaused(false);assert.deepEqual(s.update(.1,{position:[26.5,10.2,-53.4]}),['chapter05-complete'],'external CCTV pose does not prevent deferred completion');
});

test('invalid poses/deltas cannot operate remotely or advance story; large frame stalls are bounded',()=>{
  const s=createFinalChapterState();s.update(.1,{position:top});const before=s.elapsed;
  for(const dt of [0,-1,NaN,Infinity])assert.deepEqual(s.update(dt,{position:top}),[]);
  assert.equal(s.elapsed,before);s.update(100,{position:top});assert.ok(Math.abs(s.elapsed-before-.1)<1e-8);
  s.update(.1,{position:[100,5.07,-49]});assert.deepEqual(s.interact('surface-door'),[]);
  s.update(.1,{position:[23,NaN,-49]});assert.deepEqual(s.interact('surface-door'),[]);
});

test('all final checkpoints reconstruct safe physical flags and ending resumes exactly once',()=>{
  for(const [index,cp]of FINAL_CHECKPOINTS.entries()){
    const s=createFinalChapterState();assert.equal(s.restore(cp),cp);assert.ok(FINAL_RESTORE_POSES[cp]);
    assert.equal(s.restoreFlags.exitDoorOpen,index>=1);assert.equal(s.restoreFlags.attentionStarted,index>=2);
    assert.equal(s.restoreFlags.citySilent,index>=3);assert.equal(s.complete,index===4);
    if(cp==='ending-start'){
      assert.equal(s.canMove,false);s.setPaused(true);assert.deepEqual(s.update(.1),[]);s.setPaused(false);
      assert.deepEqual(s.update(.1),['ending-request']);assert.deepEqual(s.update(.1),[]);assert.deepEqual(s.finishEnding(),['chapter05-complete']);
    }
    s.start();assert.equal(s.stage,'stairs');assert.equal(s.complete,false);assert.equal(s.paused,false);assert.deepEqual(s.availableActions,['surface-door']);
  }
  const s=createFinalChapterState();assert.equal(s.restore('invalid'),'final-stairs');assert.equal(s.restoreFlags.exitDoorOpen,false);
});
