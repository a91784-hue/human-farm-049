import test from 'node:test';
import assert from 'node:assert/strict';
import {readProgress,writeProgress,PROGRESS_KEY} from '../v35/shared/progress.js';
import {CHECKPOINTS} from '../v35/chapter01/state.js';
import {CORRIDOR_CHECKPOINTS} from '../v35/chapter02/state.js';
import {CONTROL_CHECKPOINTS} from '../v35/chapter03/state.js';
import {PROGRESS_KEY as OLD_KEY} from '../shared/progress.js';
import {SAVE_KEY as LEGACY_KEY} from '../chapter01/state.js';
function fixture(entries=[]){
  const values=new Map(entries),writes=[];
  return {values,writes,storage:{getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);writes.push(key);}}};
}
const data=(version,chapter,checkpoint)=>JSON.stringify({version,chapter,checkpoint,savedAt:'2026-12-07T10:00:00Z'});

test('V35 saves whitelist all three chapters and only write the new V3 key',()=>{
  for(const [chapter,cps] of [[1,CHECKPOINTS],[2,CORRIDOR_CHECKPOINTS],[3,CONTROL_CHECKPOINTS]])for(const cp of cps){
    const f=fixture([[OLD_KEY,'preserved-v2'],[LEGACY_KEY,'preserved-v1'],['unrelated','untouched']]);
    assert.equal(writeProgress(f.storage,chapter,cp),true);
    const saved=readProgress(f.storage);assert.equal(saved.version,3);
    const expected=chapter===1&&cp==='complete'?[2,'corridor-enter']:chapter===2&&cp==='chapter02-complete'?[3,'control-enter']:[chapter,cp];
    assert.equal(saved.chapter,expected[0]);assert.equal(saved.checkpoint,expected[1]);
    assert.ok(Number.isFinite(Date.parse(saved.savedAt)));assert.deepEqual(f.writes,[PROGRESS_KEY]);
    assert.equal(f.values.get(OLD_KEY),'preserved-v2');assert.equal(f.values.get(LEGACY_KEY),'preserved-v1');assert.equal(f.values.get('unrelated'),'untouched');
  }
});

test('V2 completion enters Chapter 03 and unfinished old corridor saves include the new bird sequence',()=>{
  for(const [chapter,cp,wantChapter,wantCp] of [[2,'chapter02-complete',3,'control-enter'],[2,'control-open',2,'cctv-seen'],[2,'door048-silent',2,'door048-silent'],[1,'door',1,'door'],[1,'phone',1,'phone']]){
    const f=fixture([[OLD_KEY,data(2,chapter,cp)]]);const original=[...f.values];
    const saved=readProgress(f.storage);assert.equal(saved.version,3);assert.equal(saved.chapter,wantChapter);assert.equal(saved.checkpoint,wantCp);
    assert.deepEqual([...f.values],original);assert.deepEqual(f.writes,[],'Migration is read-only');
  }
});

test('Original V1 saves remain readable despite the separately versioned V35 Chapter 01 key',()=>{
  const f=fixture([[LEGACY_KEY,data(1,1,'complete')]]);
  assert.equal(readProgress(f.storage).chapter,2);assert.equal(readProgress(f.storage).checkpoint,'corridor-enter');
  assert.deepEqual(f.writes,[]);
});

test('Valid V3 progress takes precedence and its own control-open save is not rolled back',()=>{
  const f=fixture([[PROGRESS_KEY,data(3,2,'control-open')],[OLD_KEY,data(2,2,'chapter02-complete')]]);
  assert.equal(readProgress(f.storage).checkpoint,'control-open');assert.equal(readProgress(f.storage).chapter,2);assert.deepEqual(f.writes,[]);
});

test('Corrupt or future V3 data cannot silently fall back to an older save',()=>{
  for(const raw of ['','{','null','[]',data(4,3,'control-enter'),data(3,'3','control-enter'),data(3,3,'phone'),data(3,2,'archive-viewed'),data(3,0,'awake')]){
    const f=fixture([[PROGRESS_KEY,raw],[OLD_KEY,data(2,1,'door')]]);
    assert.equal(readProgress(f.storage),null);assert.deepEqual(f.writes,[]);assert.equal(f.values.get(PROGRESS_KEY),raw);
  }
});

test('Invalid writes and storage failures preserve older progress without throwing',()=>{
  const f=fixture([[PROGRESS_KEY,data(3,3,'archive-viewed')]]);const original=f.values.get(PROGRESS_KEY);
  for(const [chapter,cp] of [[3,'door'],[2,'feeds-seen'],['3','control-enter'],[4,'awake'],[3,{}]])assert.equal(writeProgress(f.storage,chapter,cp),false);
  assert.equal(f.values.get(PROGRESS_KEY),original);assert.deepEqual(f.writes,[]);
  const blocked={getItem(){throw Error('Blocked');},setItem(){throw Error('Quota');}};
  assert.equal(readProgress(blocked),null);assert.equal(writeProgress(blocked,3,'control-enter'),false);
  assert.equal(readProgress(fixture().storage),null);
});
