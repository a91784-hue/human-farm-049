import test from 'node:test';
import assert from 'node:assert/strict';
import {readProgress,writeProgress,PROGRESS_KEY} from '../v45/shared/progress.js';
import {PROGRESS_KEY as PREVIOUS_PROGRESS_KEY} from '../v40/shared/progress.js';
import {readSettings,writeSettings,SETTINGS_KEY,PREVIOUS_SETTINGS_KEY} from '../v45/shared/settings.js';

function fixture(entries=[]){const values=new Map(entries),writes=[];return{values,writes,storage:{getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);writes.push(key);}}};}

test('directing progress reads V40 checkpoints without touching them and writes only its isolated key',()=>{
  const old=JSON.stringify({version:1,chapter:4,checkpoint:'farm-blackout',savedAt:'2026-12-07'}),f=fixture([[PREVIOUS_PROGRESS_KEY,old]]);
  assert.equal(PROGRESS_KEY,'human-farm:v45:progress:v1');assert.equal(readProgress(f.storage).checkpoint,'farm-blackout');assert.deepEqual(f.writes,[]);
  assert.equal(writeProgress(f.storage,3,'chapter03-complete'),true);assert.equal(readProgress(f.storage).checkpoint,'farm-threshold');
  assert.deepEqual(f.writes,[PROGRESS_KEY]);assert.equal(f.values.get(PREVIOUS_PROGRESS_KEY),old);
  f.values.set(PROGRESS_KEY,'{');assert.equal(readProgress(f.storage),null,'invalid new save must not silently rewind to an old run');
});

test('directing settings prefer V45, fall back read-only to V40, and omit gameplay state',()=>{
  const old=JSON.stringify({volume:.38,fov:54,quality:'medium',film:false}),f=fixture([[PREVIOUS_SETTINGS_KEY,old]]);
  const settings=readSettings(f.storage);assert.equal(SETTINGS_KEY,'human-farm:v45:settings:v1');assert.equal(settings.volume,.38);assert.equal(settings.fov,54);assert.equal(settings.film,false);assert.deepEqual(f.writes,[]);
  assert.equal(writeSettings(f.storage,{...settings,fov:58,flashlightOn:true,prologueSkipped:true}),true);
  assert.equal(readSettings(f.storage).fov,58);assert.equal(f.values.get(PREVIOUS_SETTINGS_KEY),old);assert.deepEqual(f.writes,[SETTINGS_KEY]);
  const saved=JSON.parse(f.values.get(SETTINGS_KEY));assert.equal('flashlightOn' in saved,false);assert.equal('prologueSkipped' in saved,false);
});
