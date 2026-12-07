import test from 'node:test';
import assert from 'node:assert/strict';
import {CHECKPOINTS, SAVE_KEY} from '../chapter01/state.js';
import {CORRIDOR_CHECKPOINTS} from '../chapter02/state.js';
import {PROGRESS_KEY, readProgress, writeProgress} from '../shared/progress.js';

function storageFor(seed = {}) {
  const data = new Map(Object.entries(seed)), writes = [];
  return {
    data, writes,
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { writes.push([key, value]); data.set(key, value); },
  };
}
const legacy = (checkpoint, extra = {}) => JSON.stringify({version:1, chapter:1, checkpoint, savedAt:'2026-12-07T00:00:00.000Z', ...extra});
const v2 = (chapter, checkpoint, extra = {}) => JSON.stringify({version:2, chapter, checkpoint, savedAt:'2026-12-07T01:00:00.000Z', ...extra});

test('Valid cross-chapter checkpoints round-trip under only the V2 key', () => {
  const storage = storageFor({[SAVE_KEY]:legacy('phone'), unrelated:'kept'});
  for (const [chapter, checkpoints] of [[1,CHECKPOINTS],[2,CORRIDOR_CHECKPOINTS]]) {
    for (const checkpoint of checkpoints) {
      assert.equal(writeProgress(storage,chapter,checkpoint),true);
      const saved = readProgress(storage);
      const expected = chapter === 1 && checkpoint === 'complete' ? {chapter:2,checkpoint:'corridor-enter'} : {chapter,checkpoint};
      assert.equal(saved.version,2); assert.equal(saved.chapter,expected.chapter); assert.equal(saved.checkpoint,expected.checkpoint);
      assert.ok(Number.isFinite(Date.parse(saved.savedAt)));
      assert.deepEqual(Object.keys(saved).sort(),['version','chapter','checkpoint','savedAt'].sort());
    }
  }
  assert.ok(storage.writes.every(([key]) => key === PROGRESS_KEY));
  assert.equal(storage.data.get(SAVE_KEY),legacy('phone')); assert.equal(storage.data.get('unrelated'),'kept');
});

test('Legacy completion enters Chapter 02 while legacy door retains physical crossing', () => {
  assert.deepEqual(readProgress(storageFor({[SAVE_KEY]:legacy('complete')})),{version:2,chapter:2,checkpoint:'corridor-enter',savedAt:'2026-12-07T00:00:00.000Z'});
  assert.deepEqual(readProgress(storageFor({[SAVE_KEY]:legacy('door')})),{version:2,chapter:1,checkpoint:'door',savedAt:'2026-12-07T00:00:00.000Z'});
  for (const checkpoint of ['awake','phone','window','revealed']) assert.equal(readProgress(storageFor({[SAVE_KEY]:legacy(checkpoint)})).checkpoint,checkpoint);
});

test('Reading or migrating never writes, deletes or overwrites either save', () => {
  for (const seed of [
    {},
    {[SAVE_KEY]:legacy('complete')},
    {[SAVE_KEY]:legacy('door')},
    {[PROGRESS_KEY]:v2(2,'cctv-seen'),[SAVE_KEY]:legacy('complete')},
    {[PROGRESS_KEY]:'broken',[SAVE_KEY]:legacy('complete')},
  ]) {
    const storage = storageFor(seed), before = [...storage.data];
    readProgress(storage); readProgress(storage);
    assert.deepEqual(storage.writes,[]); assert.deepEqual([...storage.data],before);
  }
});

test('New V2 progress always takes precedence over a valid legacy save', () => {
  const storage = storageFor({[PROGRESS_KEY]:v2(2,'door048-silent'),[SAVE_KEY]:legacy('complete')});
  assert.equal(readProgress(storage).checkpoint,'door048-silent');
  assert.equal(readProgress(storage).savedAt,'2026-12-07T01:00:00.000Z');
});

test('Invalid or future V2 data does not silently fall back to older legacy progress', () => {
  for (const raw of ['', '{broken', 'null', '[]', '0', '"door"',
    v2(2,'unknown'),v2(1,'cctv-seen'),v2(2,'door'),v2('2','control-open'),v2(3,'control-open'),
    v2(2,['control-open']),v2(2,'control-open',{version:3}),v2(2,'control-open',{version:'2'}),
  ]) {
    const storage = storageFor({[PROGRESS_KEY]:raw,[SAVE_KEY]:legacy('complete')});
    assert.equal(readProgress(storage),null,raw); assert.deepEqual(storage.writes,[]);
  }
});

test('Missing or invalid legacy data and blocked reads return null safely', () => {
  for (const raw of [undefined,'','{broken','null',legacy('unknown'),legacy('complete',{version:2}),legacy('complete',{chapter:2})]) {
    const storage = storageFor(raw === undefined ? {} : {[SAVE_KEY]:raw});
    assert.equal(readProgress(storage),null);
  }
  assert.equal(readProgress({getItem() {throw Error('Blocked');}}),null);
});

test('Invalid writes preserve previous progress and return false', () => {
  const original = v2(2,'cctv-seen'), storage = storageFor({[PROGRESS_KEY]:original});
  for (const [chapter,checkpoint] of [[0,'awake'],[3,'control-open'],['2','control-open'],[2,'door'],[1,'cctv-seen'],[1,'__proto__'],[2,{}],[2,null]]) {
    assert.equal(writeProgress(storage,chapter,checkpoint),false);
  }
  assert.equal(storage.data.get(PROGRESS_KEY),original); assert.deepEqual(storage.writes,[]);
  assert.equal(writeProgress({setItem() {throw Error('Quota exceeded');}},2,'cctv-seen'),false);
});

test('Read strips untrusted extra fields and tolerates absent date metadata', () => {
  const storage = storageFor({[PROGRESS_KEY]:v2(2,'control-open',{savedAt:null,position:[0,0,-100],script:'ignored'})});
  assert.deepEqual(readProgress(storage),{version:2,chapter:2,checkpoint:'control-open',savedAt:null});
  assert.deepEqual(readProgress(storageFor({[PROGRESS_KEY]:v2(1,'complete')})),{version:2,chapter:2,checkpoint:'corridor-enter',savedAt:'2026-12-07T01:00:00.000Z'});
});
