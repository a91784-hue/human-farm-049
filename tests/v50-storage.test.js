import test from 'node:test';
import assert from 'node:assert/strict';
import {PROGRESS_KEY,readProgress,writeProgress} from '../v50/shared/progress.js';
import {PROGRESS_KEY as PREVIOUS_PROGRESS_KEY} from '../v45/shared/progress.js';
import {SETTINGS_KEY,PREVIOUS_SETTINGS_KEY,readSettings,writeSettings,normalizeSettings} from '../v50/shared/settings.js';
import {FINAL_CHECKPOINTS} from '../v50/chapter05/state.js';
const fixture=entries=>{const values=new Map(entries||[]),writes=[];return{values,writes,storage:{getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);writes.push(key);}}};};

test('V50 canonicalizes old completed farm to new stairs without modifying the prior save',()=>{
  const old=JSON.stringify({version:1,chapter:4,checkpoint:'chapter04-complete',savedAt:'2026-12-07'}),f=fixture([[PREVIOUS_PROGRESS_KEY,old]]);
  assert.equal(PROGRESS_KEY,'human-farm:v50:progress:v1');assert.deepEqual(readProgress(f.storage),{version:1,chapter:5,checkpoint:'final-stairs',savedAt:'2026-12-07'});assert.deepEqual(f.writes,[]);
  assert.equal(writeProgress(f.storage,4,'chapter04-complete'),true);assert.equal(readProgress(f.storage).chapter,5);assert.equal(f.values.get(PREVIOUS_PROGRESS_KEY),old);assert.deepEqual(f.writes,[PROGRESS_KEY]);
});

test('all final checkpoints and campaign boundaries round-trip only under V50',()=>{
  const f=fixture();
  for(const cp of FINAL_CHECKPOINTS){assert.equal(writeProgress(f.storage,5,cp),true);assert.equal(readProgress(f.storage).checkpoint,cp);}
  for(const [chapter,cp,next,point]of [[1,'complete',2,'corridor-enter'],[2,'chapter02-complete',3,'control-enter'],[3,'chapter03-complete',4,'farm-threshold'],[4,'chapter04-complete',5,'final-stairs']]){
    assert.equal(writeProgress(f.storage,chapter,cp),true);const saved=readProgress(f.storage);assert.equal(saved.chapter,next);assert.equal(saved.checkpoint,point);
  }
  const before=f.values.get(PROGRESS_KEY);assert.equal(writeProgress(f.storage,6,'complete'),false);assert.equal(writeProgress(f.storage,5,'bad'),false);assert.equal(f.values.get(PROGRESS_KEY),before);
  assert.ok(f.writes.every(key=>key===PROGRESS_KEY));
});

test('invalid newer progress never silently rewinds; blocked storage is handled',()=>{
  const f=fixture([[PREVIOUS_PROGRESS_KEY,JSON.stringify({version:1,chapter:4,checkpoint:'farm-blackout'})]]);
  for(const bad of ['{','null',JSON.stringify({version:2,chapter:5,checkpoint:'final-stairs'}),JSON.stringify({version:1,chapter:5,checkpoint:'bad'})]){f.values.set(PROGRESS_KEY,bad);assert.equal(readProgress(f.storage),null);}
  const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
  assert.equal(readProgress(blocked),null);assert.equal(writeProgress(blocked,5,'final-stairs'),false);
});

test('V50 settings inherit V45 read-only and expose an optional default-on detection assist',()=>{
  const old=JSON.stringify({volume:.32,quality:'medium',fov:54,film:false}),f=fixture([[PREVIOUS_SETTINGS_KEY,old]]);
  const settings=readSettings(f.storage);assert.equal(SETTINGS_KEY,'human-farm:v50:settings:v1');assert.equal(settings.volume,.32);assert.equal(settings.detectionAssist,true);assert.deepEqual(f.writes,[]);
  assert.equal(writeSettings(f.storage,{...settings,detectionAssist:false,endingSkipped:true,flashlightOn:true}),true);
  assert.equal(readSettings(f.storage).detectionAssist,false);assert.equal(f.values.get(PREVIOUS_SETTINGS_KEY),old);assert.deepEqual(f.writes,[SETTINGS_KEY]);
  const saved=JSON.parse(f.values.get(SETTINGS_KEY));assert.equal('endingSkipped'in saved,false);assert.equal('flashlightOn'in saved,false);
  assert.equal(normalizeSettings({detectionAssist:'false'}).detectionAssist,true);assert.equal(normalizeSettings({detectionAssist:false}).detectionAssist,false);
});
