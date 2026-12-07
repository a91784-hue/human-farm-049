import test from 'node:test';
import assert from 'node:assert/strict';
import {SETTINGS_KEY,LEGACY_SETTINGS_KEY,DEFAULT_SETTINGS,readSettings,writeSettings,normalizeSettings} from '../v35/shared/settings.js';
function storage(entries={}){const data=new Map(Object.entries(entries)),writes=[];return {data,writes,getItem:k=>data.get(k)??null,setItem(k,v){data.set(k,v);writes.push(k);}};}
test('legacy preferences migrate by read only and V35 values have priority',()=>{
  const s=storage({[LEGACY_SETTINGS_KEY]:JSON.stringify({volume:.2,quality:'medium',subtitles:false})});
  assert.deepEqual(readSettings(s),{...DEFAULT_SETTINGS,volume:.2,quality:'medium',subtitles:false});assert.deepEqual(s.writes,[]);
  assert.equal(writeSettings(s,{volume:.8,fov:99,quality:'low'}),true);assert.deepEqual(s.writes,[SETTINGS_KEY]);
  assert.equal(readSettings(s).volume,.8);assert.equal(readSettings(s).fov,58);assert.equal(JSON.parse(s.data.get(LEGACY_SETTINGS_KEY)).volume,.2);
});
test('malformed new settings fall back safely and public controls remain bounded',()=>{
  const s=storage({[SETTINGS_KEY]:'broken',[LEGACY_SETTINGS_KEY]:JSON.stringify({sensitivity:1.5})});assert.equal(readSettings(s).sensitivity,1.5);assert.deepEqual(s.writes,[]);
  const v=normalizeSettings({fov:3,volume:100,sensitivity:-1,brightness:3,vignette:3,grain:-2,quality:'ultra',film:'false',breathing:false,subtitles:false});
  assert.equal(v.fov,54);assert.equal(v.volume,1);assert.equal(v.sensitivity,.5);assert.equal(v.brightness,1.35);assert.equal(v.vignette,1);assert.equal(v.grain,0);assert.equal(v.quality,'high');assert.equal(v.film,true);assert.equal(v.breathing,false);assert.equal(v.subtitles,false);
});
test('unavailable storage returns defaults and failed writes return false',()=>{
  const s={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};assert.deepEqual(readSettings(s),DEFAULT_SETTINGS);assert.equal(writeSettings(s,{}),false);
});
