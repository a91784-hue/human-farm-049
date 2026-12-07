import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {SETTINGS_KEY,LEGACY_SETTINGS_KEY,ORIGINAL_SETTINGS_KEY,readSettings,writeSettings} from '../v40/shared/settings.js';
register('../tools/node-import-map.mjs',import.meta.url);
const {getRenderQualityPolicy}=await import('../v40/shared/rendering.js');

test('V40 reads older settings without writes and never persists flashlight gameplay state',()=>{
  const data=new Map([[LEGACY_SETTINGS_KEY,JSON.stringify({volume:.3,quality:'low',fov:57})],[ORIGINAL_SETTINGS_KEY,JSON.stringify({volume:.1})]]),writes=[];
  const storage={getItem:k=>data.get(k)??null,setItem(k,v){data.set(k,v);writes.push(k);}};
  const prefs=readSettings(storage);assert.equal(prefs.volume,.3);assert.equal(prefs.fov,57);assert.deepEqual(writes,[]);
  writeSettings(storage,{...prefs,flashlight:true,flashlightEnabled:true});assert.deepEqual(writes,[SETTINGS_KEY]);assert.equal(SETTINGS_KEY,'human-farm:v40:settings:v1');assert.equal('flashlight' in JSON.parse(data.get(SETTINGS_KEY)),false);assert.equal('flashlightEnabled' in JSON.parse(data.get(SETTINGS_KEY)),false);assert.equal(JSON.parse(data.get(LEGACY_SETTINGS_KEY)).volume,.3);
});
test('quality policies cap resolution at1080/720/540 without supersampling or automatic changes',()=>{
  for(const [quality,width,height] of [['high',1920,1080],['medium',1280,720],['low',960,540]]){
    const p=getRenderQualityPolicy(quality,3840,2160,2);assert.equal(p.renderWidth,width);assert.equal(p.renderHeight,height);assert.equal(p.quality,quality);assert.equal(p.adaptive,false);assert.equal(p.aoDefault,false);
  }
  const small=getRenderQualityPolicy('high',800,600,2);assert.equal(small.pixelRatio,1);assert.equal(small.renderWidth,800);assert.equal(getRenderQualityPolicy('low').cachedShadows,false);assert.equal(getRenderQualityPolicy('unknown').quality,'high');
});
