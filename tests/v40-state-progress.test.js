import test from 'node:test';
import assert from 'node:assert/strict';
import {readProgress,writeProgress,PROGRESS_KEY} from '../v40/shared/progress.js';
import {CHECKPOINTS} from '../v40/chapter01/state.js';
import {CORRIDOR_CHECKPOINTS} from '../v40/chapter02/state.js';
import {CONTROL_CHECKPOINTS} from '../v40/chapter03/state.js';
import {FARM_CHECKPOINTS} from '../v40/chapter04/state.js';
import {PROGRESS_KEY as PREVIOUS_KEY} from '../v35/shared/progress.js';
const encode=(version,chapter,checkpoint)=>JSON.stringify({version,chapter,checkpoint,savedAt:'2026-12-07T10:00:00Z'});
function fixture(entries=[]){const values=new Map(entries),writes=[];return {values,writes,storage:{getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);writes.push(key);}}};}

test('V4 writes an isolated schema for all checkpoints and canonicalizes finished chapter handoffs',()=>{
  for(const [chapter,cps] of [[1,CHECKPOINTS],[2,CORRIDOR_CHECKPOINTS],[3,CONTROL_CHECKPOINTS],[4,FARM_CHECKPOINTS]])for(const cp of cps){
    const f=fixture([[PREVIOUS_KEY,'preserve-original']]);assert.equal(writeProgress(f.storage,chapter,cp),true);const saved=readProgress(f.storage);
    assert.equal(saved.version,1);const expected=chapter===1&&cp==='complete'?[2,'corridor-enter']:chapter===2&&cp==='chapter02-complete'?[3,'control-enter']:chapter===3&&cp==='chapter03-complete'?[4,'farm-threshold']:[chapter,cp];
    assert.equal(saved.chapter,expected[0]);assert.equal(saved.checkpoint,expected[1]);assert.deepEqual(f.writes,[PROGRESS_KEY]);assert.equal(f.values.get(PREVIOUS_KEY),'preserve-original');
  }
});

test('Existing Chapter 03 completion migrates to the closed Chapter 04 threshold without mutating prior progress',()=>{
  const f=fixture([[PREVIOUS_KEY,encode(3,3,'chapter03-complete')]]);const before=[...f.values];
  assert.equal(readProgress(f.storage).chapter,4);assert.equal(readProgress(f.storage).checkpoint,'farm-threshold');
  assert.deepEqual([...f.values],before);assert.deepEqual(f.writes,[]);
  const ongoing=fixture([[PREVIOUS_KEY,encode(3,3,'archive-viewed')]]);assert.equal(readProgress(ongoing.storage).checkpoint,'archive-viewed');
});

test('New progress wins, malformed new progress never falls back, and failed writes retain prior data',()=>{
  const f=fixture([[PROGRESS_KEY,encode(1,4,'farm-blackout')],[PREVIOUS_KEY,encode(3,3,'chapter03-complete')]]);
  assert.equal(readProgress(f.storage).checkpoint,'farm-blackout');
  for(const raw of ['{','null',encode(2,4,'farm-blackout'),encode(1,3,'farm-revealed'),encode(1,'4','farm-threshold')]){
    f.values.set(PROGRESS_KEY,raw);assert.equal(readProgress(f.storage),null);assert.deepEqual(f.writes,[]);
  }
  const preserved=f.values.get(PROGRESS_KEY);assert.equal(writeProgress(f.storage,4,'archive-viewed'),false);assert.equal(f.values.get(PROGRESS_KEY),preserved);
  const unavailable={getItem(){throw Error('Denied');},setItem(){throw Error('Quota');}};
  assert.equal(readProgress(unavailable),null);assert.equal(writeProgress(unavailable,4,'farm-threshold'),false);
});
